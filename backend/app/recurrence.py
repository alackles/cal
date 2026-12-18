"""Recurrence: expanding series into occurrences, and the math behind edits.

Pure functions, no database. They take anything shaped like `models.Event` /
`models.EventException` (ORM rows in the app, transient instances in tests).

Conventions:
- Stored instants are UTC. An event's `timezone` names its wall clock.
- Expansion runs the RRULE from the event's start *in its own timezone*, so a
  9am weekly event stays at 9am across DST (the UTC instant shifts by an hour).
- Durations are wall-clock too: a 9–10am event is 9–10am on every occurrence,
  and an all-day event (local midnight to local midnight, exclusive end) stays
  midnight-aligned even on the 23- and 25-hour DST days.
- An occurrence's identity is (event_id, original_start), where original_start
  is the UTC instant the rule generated, before any exception moved it.
- Stored RRULEs are normalized by `normalize_rrule`: no "RRULE:" prefix,
  uppercase, and UNTIL (if any) as a UTC instant ending in Z.

Known edge, not handled: a wall-clock start that doesn't exist on a
spring-forward day (2:30am on the DST change) resolves to whatever zoneinfo
gives it (3:30am CDT). Nobody schedules toddler things at 2:30am.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime, time, timedelta
from typing import Protocol
from zoneinfo import ZoneInfo

from dateutil.rrule import rrule, rrulestr


class EventLike(Protocol):
    id: uuid.UUID
    title: str
    description: str | None
    location: str | None
    start_time: datetime
    end_time: datetime
    all_day: bool
    timezone: str
    recurrence_rule: str | None
    attendance_mode: str
    salience: str
    takers: list[int]


class ExceptionLike(Protocol):
    original_start: datetime
    is_cancelled: bool
    title: str | None
    description: str | None
    location: str | None
    start_time: datetime | None
    end_time: datetime | None
    all_day: bool | None
    attendance_mode: str | None
    salience: str | None
    takers: list[int] | None


OVERRIDE_FIELDS = (
    "title",
    "description",
    "location",
    "all_day",
    "attendance_mode",
    "salience",
    "takers",  # an empty list overrides too: "nobody, this time"
)


@dataclass
class Occurrence:
    event_id: uuid.UUID
    original_start: datetime  # UTC; identity of this occurrence within its series
    start: datetime  # UTC
    end: datetime  # UTC
    all_day: bool
    title: str
    description: str | None
    location: str | None
    attendance_mode: str
    salience: str
    takers: list[int]
    recurring: bool
    is_exception: bool = False  # True if any override applied


class RecurrenceError(ValueError):
    pass


# ---------------------------------------------------------------------------
# RRULE strings
# ---------------------------------------------------------------------------


def _parts(rule: str) -> dict[str, str]:
    out: dict[str, str] = {}
    for chunk in rule.split(";"):
        if not chunk.strip():
            continue
        key, sep, value = chunk.partition("=")
        if not sep:
            raise RecurrenceError(f"Malformed RRULE part: {chunk!r}")
        out[key.strip().upper()] = value.strip().upper()
    return out


def _join(parts: dict[str, str]) -> str:
    # FREQ first reads better; order is otherwise irrelevant to the RFC.
    keys = ["FREQ"] + [k for k in parts if k != "FREQ"]
    return ";".join(f"{k}={parts[k]}" for k in keys)


def _fmt_utc(dt: datetime) -> str:
    return dt.astimezone(UTC).strftime("%Y%m%dT%H%M%SZ")


def normalize_rrule(rule: str, tz_name: str) -> str:
    """Validate a client-supplied RRULE and put it in stored form.

    A bare-date UNTIL ("20270101") means "through the end of that local day".
    A local datetime UNTIL (no Z) is read in the event's timezone.
    """
    rule = rule.strip()
    if rule.upper().startswith("RRULE:"):
        rule = rule[len("RRULE:") :]
    parts = _parts(rule)
    if "FREQ" not in parts:
        raise RecurrenceError("RRULE needs a FREQ")
    if "DTSTART" in parts:
        raise RecurrenceError("RRULE must not contain DTSTART; the event's start is the DTSTART")
    if "COUNT" in parts and "UNTIL" in parts:
        raise RecurrenceError("RRULE can have COUNT or UNTIL, not both")
    if "UNTIL" in parts and not parts["UNTIL"].endswith("Z"):
        tz = ZoneInfo(tz_name)
        raw = parts["UNTIL"]
        try:
            if "T" in raw:
                local = datetime.strptime(raw, "%Y%m%dT%H%M%S").replace(tzinfo=tz)
            else:
                day = datetime.strptime(raw, "%Y%m%d").date()
                local = datetime.combine(day, time(23, 59, 59), tzinfo=tz)
        except ValueError as e:
            raise RecurrenceError(f"Bad UNTIL value: {raw!r}") from e
        parts["UNTIL"] = _fmt_utc(local)
    normalized = _join(parts)
    # Make sure dateutil agrees it's a rule.
    try:
        rrulestr(normalized, dtstart=datetime(2000, 1, 1, tzinfo=ZoneInfo(tz_name)))
    except (ValueError, TypeError) as e:
        raise RecurrenceError(f"Invalid RRULE: {e}") from e
    return normalized


def _local(dt: datetime, tz: ZoneInfo) -> datetime:
    if dt.tzinfo is None:
        raise RecurrenceError("Naive datetime; expected timezone-aware")
    return dt.astimezone(tz)


def _rule(event: EventLike) -> rrule:
    tz = ZoneInfo(event.timezone)
    return rrulestr(event.recurrence_rule, dtstart=_local(event.start_time, tz))


def _wall_duration(event: EventLike) -> timedelta:
    """Duration measured on the event's wall clock (naive local subtraction)."""
    tz = ZoneInfo(event.timezone)
    start = _local(event.start_time, tz).replace(tzinfo=None)
    end = _local(event.end_time, tz).replace(tzinfo=None)
    return end - start


def _end_for(local_start: datetime, wall_duration: timedelta) -> datetime:
    """Add a wall-clock duration to an aware local start, return UTC."""
    tz = local_start.tzinfo
    naive_end = local_start.replace(tzinfo=None) + wall_duration
    return naive_end.replace(tzinfo=tz).astimezone(UTC)


def is_occurrence(event: EventLike, original_start: datetime) -> bool:
    """Does the series generate an occurrence at exactly this instant?"""
    if not event.recurrence_rule:
        return original_start == event.start_time
    return original_start in _rule(event)


# ---------------------------------------------------------------------------
# Expansion
# ---------------------------------------------------------------------------


def _overlaps(start: datetime, end: datetime, window_start: datetime, window_end: datetime) -> bool:
    # Half-open intervals. A zero-length event counts if its instant is in the window.
    if start == end:
        return window_start <= start < window_end
    return start < window_end and end > window_start


def _base(event: EventLike, original_start: datetime, start: datetime, end: datetime) -> Occurrence:
    return Occurrence(
        event_id=event.id,
        original_start=original_start,
        start=start,
        end=end,
        all_day=event.all_day,
        title=event.title,
        description=event.description,
        location=event.location,
        attendance_mode=event.attendance_mode,
        salience=event.salience,
        takers=list(event.takers or []),
        recurring=bool(event.recurrence_rule),
    )


def _apply(occ: Occurrence, exc: ExceptionLike) -> Occurrence:
    changed = False
    for name in OVERRIDE_FIELDS:
        value = getattr(exc, name)
        if value is not None:
            setattr(occ, name, value)
            changed = True
    if exc.start_time is not None or exc.end_time is not None:
        duration = occ.end - occ.start
        occ.start = (exc.start_time or occ.start).astimezone(UTC)
        occ.end = (exc.end_time or occ.start + duration).astimezone(UTC)
        changed = True
    occ.is_exception = changed
    return occ


def expand(
    event: EventLike,
    exceptions: list[ExceptionLike],
    window_start: datetime,
    window_end: datetime,
) -> list[Occurrence]:
    """Occurrences of `event` overlapping [window_start, window_end), sorted by start.

    Exceptions are applied: cancelled occurrences vanish, overrides merge in,
    and moved occurrences show at their new time (even if that moves them into
    or out of the window). Exceptions that don't match a real occurrence of the
    current rule are ignored.
    """
    if not event.recurrence_rule:
        start, end = event.start_time.astimezone(UTC), event.end_time.astimezone(UTC)
        if _overlaps(start, end, window_start, window_end):
            return [_base(event, start, start, end)]
        return []

    rule = _rule(event)
    duration = _wall_duration(event)
    by_original = {e.original_start.astimezone(UTC): e for e in exceptions}
    tz = ZoneInfo(event.timezone)

    out: list[Occurrence] = []

    # 1. Rule occurrences whose *original* timing touches the window. Widen the
    #    lower bound by the duration (plus an hour of DST slack) so events that
    #    started before the window but are still running are included.
    lower = (window_start - duration - timedelta(hours=1)).astimezone(tz)
    upper = window_end.astimezone(tz)
    for local_start in rule.between(lower, upper, inc=True):
        original = local_start.astimezone(UTC)
        if original in by_original:
            continue  # handled in step 2, wherever it ended up
        end = _end_for(local_start, duration)
        if _overlaps(original, end, window_start, window_end):
            out.append(_base(event, original, original, end))

    # 2. Every exception for a real occurrence, at its effective time.
    for original, exc in by_original.items():
        if exc.is_cancelled or original not in rule:
            continue
        local_start = original.astimezone(tz)
        occ = _apply(_base(event, original, original, _end_for(local_start, duration)), exc)
        if _overlaps(occ.start, occ.end, window_start, window_end):
            out.append(occ)

    out.sort(key=lambda o: (o.start, o.original_start))
    return out


# ---------------------------------------------------------------------------
# "This and following" split
# ---------------------------------------------------------------------------


@dataclass
class SplitPlan:
    """What to do to split a series at occurrence `at`.

    The caller (the API layer) applies it: set the old event's rule to
    `old_rule`; create a new event starting at `new_start`/`new_end` with
    `new_rule` and the edited fields; re-point `move` exceptions at the new
    event; delete `drop` exceptions; copy every viewer's event_tags row.
    """

    old_rule: str
    new_rule: str
    new_start: datetime  # UTC, the occurrence's original timing
    new_end: datetime  # UTC
    move: list[ExceptionLike] = field(default_factory=list)
    drop: list[ExceptionLike] = field(default_factory=list)


def count_before(event: EventLike, at: datetime) -> int:
    """How many occurrences the series generates strictly before `at`."""
    n = 0
    for occ in _rule(event):
        if occ >= at:
            break
        n += 1
    return n


def plan_split(
    event: EventLike,
    exceptions: list[ExceptionLike],
    at: datetime,
    timing_changed: bool,
) -> SplitPlan | None:
    """Plan a "this and following" edit at occurrence `at` (its original start).

    Returns None when `at` is the first occurrence: there's nothing before it
    to keep, so the caller should treat the edit as "All".

    `timing_changed` = the edit changes start/end/all-day/rule/timezone. Then
    exceptions at or after `at` are dropped (their original starts no longer
    line up with the new series), matching what Outlook does. Otherwise they
    move to the new series unchanged.
    """
    if not event.recurrence_rule:
        raise RecurrenceError("Not a recurring event")
    at = at.astimezone(UTC)
    if not is_occurrence(event, at):
        raise RecurrenceError(f"{at.isoformat()} is not an occurrence of this event")

    before = count_before(event, at)
    if before == 0:
        return None

    parts = _parts(event.recurrence_rule)
    old_parts, new_parts = dict(parts), dict(parts)
    if "COUNT" in parts:
        total = int(parts["COUNT"])
        old_parts["COUNT"] = str(before)
        new_parts["COUNT"] = str(total - before)
    else:
        old_parts.pop("UNTIL", None)
        old_parts["UNTIL"] = _fmt_utc(at - timedelta(seconds=1))

    tz = ZoneInfo(event.timezone)
    later = [e for e in exceptions if e.original_start.astimezone(UTC) >= at]
    return SplitPlan(
        old_rule=_join(old_parts),
        new_rule=_join(new_parts),
        new_start=at,
        new_end=_end_for(at.astimezone(tz), _wall_duration(event)),
        move=[] if timing_changed else later,
        drop=later if timing_changed else [],
    )


def cap_before(event: EventLike, at: datetime) -> str | None:
    """Rule for "delete this and following" at `at`. None = nothing left (delete it all)."""
    plan = plan_split(event, [], at, timing_changed=False)
    return plan.old_rule if plan else None
