"""The Outlook mirror (Phase 2): Acacia's published .ics feed, copied read-only into cal.

    python -m app.outlook             # fetch, reconcile, record the result
    python -m app.outlook --dry-run   # fetch and parse only; print counts, write nothing

Production runs it every 5 minutes from a user timer (deploy/cal-outlook.timer).
Dev points OUTLOOK_ICS_URL at a made-up feed file; dev never holds real data.

How it works:
- Events are matched by the feed's UID (`events.external_uid`, source=outlook).
  New UIDs are added to Acacia's calendar, changed ones updated, and ones that
  left the feed deleted (their tags go with them).
- Only facts are written. Salience and attendance are set on insert and then
  belong to Acacia: re-polls never touch them (DECISIONS 2026-12-19).
- Outlook's Windows zone names ("Central Standard Time") are mapped to IANA,
  and times are kept as wall-clock times in that zone, so a 9am weekly meeting
  stays at 9am across DST, like everything else in cal.
- A moved occurrence (a VEVENT with RECURRENCE-ID) becomes an exception with
  the new time; a cancelled one (EXDATE) becomes a cancelled exception. They
  are rebuilt from the feed each time.
- Safety: a fetch that fails, a response that isn't a calendar, or a feed with
  no events changes nothing. The error is recorded in `sync_status`.

Feed shape, as seen 2026-12-19 (HANDOFF.md): no caching headers, bytes change
on every fetch, all-day events as VALUE=DATE, RRULEs end with UNTIL.

Output and the recorded error never include the feed's URL or event titles.
"""

from __future__ import annotations

import argparse
import sys
import urllib.request
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, time, timedelta
from pathlib import Path
from types import SimpleNamespace
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import icalendar
from icalendar.timezone.windows_to_olson import WINDOWS_TO_OLSON
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app import config, recurrence
from app.models import (
    AttendanceMode,
    Calendar,
    Event,
    EventException,
    Salience,
    Source,
    SyncStatus,
)

CALENDAR_ID = "acacia"  # the mirror fills Acacia's calendar
STATUS_KEY = "outlook"
TITLE_MAX = 500  # events.title / location are VARCHAR(500)


class FeedError(Exception):
    """The feed can't be used this time; nothing is changed."""


# ---------------------------------------------------------------------------
# Parsing (pure: bytes in, plain data out)
# ---------------------------------------------------------------------------


@dataclass
class Moved:
    """One occurrence the feed gives separately (RECURRENCE-ID)."""

    original_start: datetime  # UTC: which occurrence of the series
    start: datetime  # UTC
    end: datetime  # UTC
    all_day: bool
    title: str
    description: str | None
    location: str | None


@dataclass
class FeedEvent:
    uid: str
    title: str
    description: str | None
    location: str | None
    start: datetime  # UTC
    end: datetime  # UTC
    all_day: bool
    timezone: str  # IANA
    rrule: str | None  # normalized (recurrence.normalize_rrule)
    cancelled: list[datetime] = field(default_factory=list)  # UTC original starts
    moved: list[Moved] = field(default_factory=list)


@dataclass
class Parsed:
    events: list[FeedEvent]
    # UIDs that were in the feed but couldn't be read. Their rows are left alone
    # rather than deleted, so one odd event can't make a meeting vanish.
    unreadable: set[str]
    warnings: list[str]  # no titles: UIDs (shortened) and reasons only


def _zone(tzid: str | None, default: str) -> str | None:
    """IANA name for a TZID, or None if we can't tell."""
    if not tzid:
        return default
    tzid = str(tzid).strip('"')
    name = WINDOWS_TO_OLSON.get(tzid, tzid)
    try:
        ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        return None
    return name


def _instant(value: date | datetime, tzid: str | None, default: str) -> tuple[datetime, str, bool]:
    """(aware datetime in the event's zone, IANA zone name, is_all_day).

    A TZID'd time is read as wall-clock time in the mapped zone. A date is local
    midnight in the default zone (cal's all-day convention). UTC stays UTC.
    An unknown TZID falls back to the instant icalendar worked out from the
    feed's own VTIMEZONE, filed under the default zone.
    """
    if not isinstance(value, datetime):
        return datetime.combine(value, time(0), ZoneInfo(default)), default, True
    if value.tzinfo is None:  # floating time: treat as the default zone
        return value.replace(tzinfo=ZoneInfo(default)), default, False
    if tzid:
        name = _zone(tzid, default)
        if name is not None:
            return value.replace(tzinfo=None).replace(tzinfo=ZoneInfo(name)), name, False
        return value.astimezone(UTC), default, False  # caller warns
    return value.astimezone(UTC), default, False


def _prop_time(ev, name: str, default: str) -> tuple[datetime, str, bool, bool]:
    """Like _instant, plus whether the TZID was unknown."""
    prop = ev[name]
    tzid = prop.params.get("TZID")
    unknown = bool(tzid) and _zone(tzid, default) is None
    return (*_instant(prop.dt, tzid, default), unknown)


def _text(ev, name: str) -> str | None:
    value = ev.get(name)
    if value is None:
        return None
    s = str(value).strip()
    return s or None


def _utc(dt: datetime) -> datetime:
    return dt.astimezone(UTC).replace(microsecond=0)


def _short(uid: str) -> str:
    return uid[:12] + "…" if len(uid) > 12 else uid


def _end(ev, start: datetime, tz_name: str, all_day: bool) -> datetime:
    if "DTEND" in ev:
        end, _, _ = _instant(ev["DTEND"].dt, ev["DTEND"].params.get("TZID"), tz_name)
        return end
    if "DURATION" in ev:
        return start + ev.decoded("DURATION")
    if all_day:  # RFC 5545: a date-only DTSTART with no end lasts one day
        return datetime.combine(start.date() + timedelta(days=1), time(0), start.tzinfo)
    return start


def _exdates(ev, tz_name: str) -> list[datetime]:
    raw = ev.get("EXDATE")
    if raw is None:
        return []
    out = []
    for group in raw if isinstance(raw, list) else [raw]:
        tzid = group.params.get("TZID")
        for d in group.dts:
            value = d.dt
            if not isinstance(value, datetime):  # all-day series: midnight in its zone
                out.append(_utc(datetime.combine(value, time(0), ZoneInfo(tz_name))))
            else:
                out.append(_utc(_instant(value, tzid, tz_name)[0]))
    return out


def parse(data: bytes, default_tz: str = config.DEFAULT_TIMEZONE) -> Parsed:
    try:
        cal = icalendar.Calendar.from_ical(data)
    except Exception as e:  # HTML login page, truncated download, ...
        raise FeedError(f"not a calendar ({type(e).__name__})") from None
    if cal.name != "VCALENDAR":
        raise FeedError("not a calendar")

    masters: dict[str, FeedEvent] = {}
    overrides: list[tuple[str, object]] = []
    unreadable: set[str] = set()
    warnings: list[str] = []

    for ev in cal.walk("VEVENT"):
        uid = _text(ev, "UID")
        if not uid:
            warnings.append("an event with no UID was skipped")
            continue
        if "RECURRENCE-ID" in ev:
            overrides.append((uid, ev))
            continue
        try:
            start, tz_name, all_day, unknown = _prop_time(ev, "DTSTART", default_tz)
            if unknown:
                warnings.append(f"{_short(uid)}: unknown time zone, used the feed's offsets")
            end = _end(ev, start, tz_name, all_day)
            rule = None
            if "RRULE" in ev:
                rule = recurrence.normalize_rrule(ev["RRULE"].to_ical().decode(), tz_name)
            masters[uid] = FeedEvent(
                uid=uid,
                title=(_text(ev, "SUMMARY") or "(no title)")[:TITLE_MAX],
                description=_text(ev, "DESCRIPTION"),
                location=(_text(ev, "LOCATION") or "")[:TITLE_MAX] or None,
                start=_utc(start),
                end=_utc(max(end, start)),
                all_day=all_day,
                timezone=tz_name,
                rrule=rule,
                cancelled=_exdates(ev, tz_name) if rule else [],
            )
        except Exception as e:
            unreadable.add(uid)
            warnings.append(f"{_short(uid)}: unreadable ({type(e).__name__})")

    for uid, ev in overrides:
        master = masters.get(uid)
        if master is None or master.rrule is None:
            if uid not in unreadable:
                warnings.append(f"{_short(uid)}: moved occurrence without its series, skipped")
            continue
        try:
            rid = ev["RECURRENCE-ID"]
            original, _, _ = _instant(rid.dt, rid.params.get("TZID"), master.timezone)
            start, tz_name, all_day, _ = _prop_time(ev, "DTSTART", master.timezone)
            end = _end(ev, start, tz_name, all_day)
            moved = Moved(
                original_start=_utc(original),
                start=_utc(start),
                end=_utc(max(end, start)),
                all_day=all_day,
                title=(_text(ev, "SUMMARY") or master.title)[:TITLE_MAX],
                description=_text(ev, "DESCRIPTION"),
                location=(_text(ev, "LOCATION") or "")[:TITLE_MAX] or None,
            )
        except Exception as e:
            warnings.append(f"{_short(uid)}: unreadable moved occurrence ({type(e).__name__})")
            continue
        shape = SimpleNamespace(
            start_time=master.start, timezone=master.timezone, recurrence_rule=master.rrule
        )
        if not recurrence.is_occurrence(shape, moved.original_start):
            warnings.append(f"{_short(uid)}: moved occurrence isn't on the series' rule, skipped")
            continue
        master.moved.append(moved)

    return Parsed(events=list(masters.values()), unreadable=unreadable, warnings=warnings)


# ---------------------------------------------------------------------------
# Reconciling (the database side)
# ---------------------------------------------------------------------------


@dataclass
class Counts:
    added: int = 0
    updated: int = 0
    removed: int = 0

    def __str__(self) -> str:
        return f"+{self.added} ~{self.updated} -{self.removed}"


FACTS = ("title", "description", "location", "start_time", "end_time", "all_day", "timezone",
         "recurrence_rule")  # fmt: skip


def _facts(fe: FeedEvent) -> dict:
    return dict(
        title=fe.title,
        description=fe.description,
        location=fe.location,
        start_time=fe.start,
        end_time=fe.end,
        all_day=fe.all_day,
        timezone=fe.timezone,
        recurrence_rule=fe.rrule,
    )


def _wanted_exceptions(fe: FeedEvent) -> set[tuple]:
    """The exception rows this feed event should have, as comparable tuples:
    (original_start, is_cancelled, title, description, location, start, end, all_day).
    Overrides are null where the occurrence matches the series."""
    out: set[tuple] = set()
    if not fe.rrule:
        return out
    master = SimpleNamespace(**_facts(fe), id=None, attendance_mode=None, salience=None, takers=[])
    for original in fe.cancelled:
        out.add((original, True, None, None, None, None, None, None))
    for m in fe.moved:
        base = recurrence.expand(
            master, [], m.original_start, m.original_start + timedelta(seconds=1)
        )
        b_start, b_end = (base[0].start, base[0].end) if base else (None, None)
        out.add(
            (
                m.original_start,
                False,
                m.title if m.title != fe.title else None,
                m.description if m.description != fe.description else None,
                m.location if m.location != fe.location else None,
                m.start if m.start != b_start else None,
                m.end if m.end != b_end else None,
                m.all_day if m.all_day != fe.all_day else None,
            )
        )
    return out


def _have_exceptions(rows: list[EventException]) -> set[tuple]:
    return {
        (
            r.original_start.astimezone(UTC),
            r.is_cancelled,
            r.title,
            r.description,
            r.location,
            r.start_time.astimezone(UTC) if r.start_time else None,
            r.end_time.astimezone(UTC) if r.end_time else None,
            r.all_day,
        )
        for r in rows
    }


def reconcile(session: Session, parsed: Parsed) -> Counts:
    """Make the outlook rows match the feed. Doesn't commit."""
    owner = session.get(Calendar, CALENDAR_ID).owner_user_id
    existing = {
        e.external_uid: e
        for e in session.scalars(select(Event).where(Event.source == Source.outlook))
    }
    exc_rows: dict = {}
    if existing:
        ids = [e.id for e in existing.values()]
        for x in session.scalars(select(EventException).where(EventException.event_id.in_(ids))):
            exc_rows.setdefault(x.event_id, []).append(x)

    counts = Counts()
    for fe in parsed.events:
        facts = _facts(fe)
        row = existing.get(fe.uid)
        changed = False
        if row is None:
            row = Event(
                calendar_id=CALENDAR_ID,
                created_by=owner,
                source=Source.outlook,
                external_uid=fe.uid,
                salience=Salience.fyi,
                attendance_mode=AttendanceMode.committed,
                reminder_minutes=[],
                **facts,
            )
            session.add(row)
            session.flush()
            counts.added += 1
        else:
            for name in FACTS:
                current = getattr(row, name)
                if isinstance(current, datetime):
                    current = current.astimezone(UTC)
                if current != facts[name]:
                    setattr(row, name, facts[name])
                    changed = True

        wanted = _wanted_exceptions(fe)
        if wanted != _have_exceptions(exc_rows.get(row.id, [])):
            session.execute(delete(EventException).where(EventException.event_id == row.id))
            for orig, cancelled, title, desc, loc, start, end, all_day in wanted:
                session.add(
                    EventException(
                        event_id=row.id,
                        original_start=orig,
                        is_cancelled=cancelled,
                        title=title,
                        description=desc,
                        location=loc,
                        start_time=start,
                        end_time=end,
                        all_day=all_day,
                    )
                )
            changed = True
        if changed and fe.uid in existing:
            counts.updated += 1

    keep = {fe.uid for fe in parsed.events} | parsed.unreadable
    for uid, row in existing.items():
        if uid not in keep:
            session.delete(row)
            counts.removed += 1
    session.flush()
    return counts


# ---------------------------------------------------------------------------
# Running it
# ---------------------------------------------------------------------------


def fetch(url: str) -> bytes:
    """The feed's bytes. A plain path or file:// URL reads a local file (dev, tests)."""
    if not url:
        raise FeedError("OUTLOOK_ICS_URL is not set")
    try:
        if "://" not in url:
            return Path(url).read_bytes()
        req = urllib.request.Request(url, headers={"User-Agent": "cal-outlook-mirror"})
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.read()
    except Exception as e:
        # Some exceptions quote the URL; it's a secret, so never pass it on.
        msg = str(e).replace(url, "<url>")
        raise FeedError(f"fetch failed: {type(e).__name__}: {msg}"[:300]) from None


def sync(session: Session, url: str) -> tuple[Counts, Parsed]:
    """One full run: fetch, parse, reconcile, record. Commits. Raises FeedError."""
    now = datetime.now(UTC)
    status = session.get(SyncStatus, STATUS_KEY) or SyncStatus(source=STATUS_KEY)
    status.last_attempt_at = now
    try:
        parsed = parse(fetch(url))
        if not parsed.events and not parsed.unreadable:
            raise FeedError("the feed has no events")
        counts = reconcile(session, parsed)
    except Exception as e:
        session.rollback()
        status = session.get(SyncStatus, STATUS_KEY) or SyncStatus(source=STATUS_KEY)
        status.last_attempt_at = now
        msg = str(e) if isinstance(e, FeedError) else f"{type(e).__name__}: {e}"
        status.last_error = (msg.replace(url, "<url>") if url else msg)[:500]
        session.add(status)
        session.commit()
        raise FeedError(status.last_error) from None
    status.last_success_at = now
    status.last_error = None
    status.event_count = len(parsed.events)
    session.add(status)
    session.commit()
    return counts, parsed


def main() -> None:
    ap = argparse.ArgumentParser(description="Mirror the Outlook feed into cal.")
    ap.add_argument("--dry-run", action="store_true", help="parse only; write nothing")
    args = ap.parse_args()
    url = config.OUTLOOK_ICS_URL

    if args.dry_run:
        try:
            parsed = parse(fetch(url))
        except FeedError as e:
            sys.exit(f"outlook: {e}")
        evs = parsed.events
        zones = sorted({e.timezone for e in evs})
        print(
            f"outlook (dry run): {len(evs)} events, {sum(bool(e.rrule) for e in evs)} recurring, "
            f"{sum(e.all_day for e in evs)} all-day, {sum(len(e.moved) for e in evs)} moved, "
            f"{sum(len(e.cancelled) for e in evs)} cancelled; zones {zones}"
        )
        for w in parsed.warnings:
            print("  warning:", w)
        return

    from app.db import SessionLocal

    with SessionLocal() as session:
        try:
            counts, parsed = sync(session, url)
        except FeedError as e:
            sys.exit(f"outlook: {e}")
    print(f"outlook: {len(parsed.events)} events in the feed; {counts}")
    for w in parsed.warnings:
        print("  warning:", w)


if __name__ == "__main__":
    main()
