"""Events: listing occurrences in a range, and editing series/occurrences.

Paths below are relative to /api.

Edit scopes:
- PATCH /events/{id} ......................... "All" (the whole series)
- PATCH /events/{id}/occurrences/{start} ..... scope "this" or "following"
- DELETE likewise.

`{start}` is the occurrence's original_start as returned by GET /events, in
UTC with a Z (e.g. 2026-11-24T16:00:00Z). In query strings, send times with Z
too: a literal "+" in a URL decodes to a space.
"""

import uuid
from datetime import UTC, datetime, time, timedelta
from typing import Annotated, Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, HTTPException, Query, Response, status
from pydantic import AwareDatetime
from sqlalchemy import delete, insert, literal, or_, select, update
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Session

from app import recurrence
from app.auth import CurrentUser
from app.db import SessionDep
from app.display import Viewer, adjustable, display, editable, load_viewer
from app.models import Calendar, Event, EventException, EventTag, Source, User
from app.permissions import can_adjust_mirrored, can_edit_calendar, can_edit_event
from app.schemas import (
    EventCreate,
    EventOut,
    EventUpdate,
    MirroredUpdate,
    OccurrenceEdit,
    OccurrenceOut,
    SplitOut,
)

router = APIRouter(tags=["events"])

# Changing any of these moves occurrences, so per-occurrence exceptions no
# longer line up and get dropped (DECISIONS.md, 2026-11-15).
TIMING = ("start_time", "end_time", "all_day", "timezone", "recurrence_rule")
NON_NULL = (
    "calendar_id",
    "title",
    "start_time",
    "end_time",
    "all_day",
    "timezone",
    "attendance_mode",
    "salience",
    "takers",
    "reminder_minutes",
)
SERIES_ONLY = ("calendar_id", "timezone", "recurrence_rule", "reminder_minutes")
# Fields a new "following" series inherits from the one it split off.
INHERITED = (
    "calendar_id",
    "created_by",
    "title",
    "description",
    "location",
    "all_day",
    "timezone",
    "attendance_mode",
    "salience",
    "takers",
    "reminder_minutes",
)
MAX_WINDOW = timedelta(days=400)


def _bad(msg: str) -> HTTPException:
    return HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, msg)


# --- validation -------------------------------------------------------------


def _clean(session: Session, data: dict[str, Any], tz_fallback: str) -> dict[str, Any]:
    """Validate and normalize a dict of field changes (in place)."""
    for key in NON_NULL:
        if key in data and data[key] is None:
            raise _bad(f"{key} can't be null")
    if "takers" in data:
        users = set(session.scalars(select(User.id)))
        if unknown := set(data["takers"]) - users:
            raise _bad(f"takers must be users of this calendar; unknown: {sorted(unknown)}")
        data["takers"] = sorted(set(data["takers"]))
    if "timezone" in data:
        try:
            ZoneInfo(data["timezone"])
        except (ZoneInfoNotFoundError, ValueError):
            raise _bad(f"Unknown timezone {data['timezone']!r}") from None
    for key in ("start_time", "end_time"):
        if data.get(key) is not None:
            # Whole seconds: dateutil drops microseconds from DTSTART, which
            # would break matching occurrences to their original_start.
            data[key] = data[key].replace(microsecond=0).astimezone(UTC)
    if data.get("recurrence_rule"):
        try:
            data["recurrence_rule"] = recurrence.normalize_rrule(
                data["recurrence_rule"], data.get("timezone", tz_fallback)
            )
        except recurrence.RecurrenceError as e:
            raise _bad(str(e)) from None
    elif "recurrence_rule" in data:
        data["recurrence_rule"] = None  # "" means "doesn't repeat"
    return data


def _is_local_midnight(dt: datetime, tz: ZoneInfo) -> bool:
    return dt.astimezone(tz).time() == time(0)


def _check_times(start: datetime, end: datetime, all_day: bool, tz_name: str) -> None:
    if end < start:
        raise _bad("end_time is before start_time")
    if all_day:
        tz = ZoneInfo(tz_name)
        if not (_is_local_midnight(start, tz) and _is_local_midnight(end, tz)):
            raise _bad(
                "All-day events run from local midnight to local midnight "
                "(end is exclusive: a one-day event on the 5th ends at 00:00 on the 6th)"
            )
        if end == start:
            raise _bad("All-day events need at least one day")


def _check_event(ev: Event) -> None:
    _check_times(ev.start_time, ev.end_time, ev.all_day, ev.timezone)


def _is_shared(session: Session, calendar_id: str) -> bool:
    """Charlie's calendar: the one with no owner."""
    cal = session.get(Calendar, calendar_id)
    return cal is not None and cal.owner_user_id is None


def _drop_takers_off_charlie(session: Session, ev: Event) -> None:
    """Who's taking Charlie only means something on her calendar. Elsewhere it's
    stored empty, along with any per-occurrence overrides, so moving an event
    back onto her calendar starts from undecided rather than stale names."""
    if _is_shared(session, ev.calendar_id):
        return
    ev.takers = []
    if ev.id is not None:
        session.execute(
            update(EventException).where(EventException.event_id == ev.id).values(takers=None)
        )


# --- loading ----------------------------------------------------------------


def _get(session: Session, event_id: uuid.UUID) -> Event:
    ev = session.get(Event, event_id)
    if ev is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such event")
    return ev


def _get_editable(session: Session, user: User, event_id: uuid.UUID) -> Event:
    ev = _get(session, event_id)
    if not can_edit_event(session, user, ev):
        why = (
            "mirrored from outside the app"
            if ev.source != Source.app
            else "on your partner's calendar"
        )
        raise HTTPException(status.HTTP_403_FORBIDDEN, f"This event is read-only ({why})")
    return ev


def _exceptions(session: Session, event_id: uuid.UUID) -> list[EventException]:
    return list(session.scalars(select(EventException).where(EventException.event_id == event_id)))


def _occurrence_or_404(ev: Event, original_start: datetime) -> datetime:
    if not ev.recurrence_rule:
        raise _bad("Not a recurring event; edit it with PATCH /api/events/{id}")
    at = original_start.astimezone(UTC)
    if not recurrence.is_occurrence(ev, at):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No occurrence at that time")
    return at


def _find_occurrence(session: Session, ev: Event, at: datetime) -> recurrence.Occurrence | None:
    """The occurrence whose original start is `at`, at its effective time
    (an exception may have moved it anywhere), or None if there isn't one."""
    exceptions = _exceptions(session, ev.id) if ev.recurrence_rule else []
    moved = next((e for e in exceptions if e.original_start == at), None)
    lo = min(at, (moved and moved.start_time) or at) - timedelta(days=2)
    hi = (
        max(at, (moved and moved.end_time) or at)
        + timedelta(days=2)
        + (ev.end_time - ev.start_time)
    )
    for occ in recurrence.expand(ev, exceptions, lo, hi):
        if occ.original_start == at:
            return occ
    return None


def _occurrence_out(ev: Event, occ: recurrence.Occurrence, viewer: Viewer) -> OccurrenceOut:
    return OccurrenceOut(
        event_id=ev.id,
        original_start=occ.original_start,
        start=occ.start,
        end=occ.end,
        calendar_id=ev.calendar_id,
        created_by=ev.created_by,
        title=occ.title,
        description=occ.description,
        location=occ.location,
        all_day=occ.all_day,
        timezone=ev.timezone,
        recurrence_rule=ev.recurrence_rule,
        recurring=occ.recurring,
        is_exception=occ.is_exception,
        attendance_mode=occ.attendance_mode,
        salience=occ.salience,
        takers=occ.takers,
        reminder_minutes=ev.reminder_minutes,
        source=ev.source,
        display=display(
            viewer,
            ev,
            salience=occ.salience,
            attendance_mode=occ.attendance_mode,
            takers=occ.takers,
        ),
    )


def _event_out(session: Session, user: User, ev: Event) -> EventOut:
    """A series as stored, plus the requesting user's own tag and edit rights."""
    viewer = load_viewer(session, user, [ev.id])
    return EventOut.model_validate(ev).model_copy(
        update={
            "tag_id": viewer.filed.get(ev.id),
            "editable": editable(viewer, ev),
            "adjustable": adjustable(viewer, ev),
        }
    )


# --- shared edit logic ------------------------------------------------------


def _update_series(session: Session, user: User, ev: Event, data: dict[str, Any]) -> Event:
    """Apply an "All" edit. Caller commits."""
    if "calendar_id" in data and data["calendar_id"] != ev.calendar_id:
        if not can_edit_calendar(session, user, data["calendar_id"] or ""):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Can't move it to that calendar")
    _clean(session, data, ev.timezone)
    timing_changed = any(k in data and data[k] != getattr(ev, k) for k in TIMING)
    for key, value in data.items():
        setattr(ev, key, value)
    _check_event(ev)
    _drop_takers_off_charlie(session, ev)
    if timing_changed:
        session.execute(delete(EventException).where(EventException.event_id == ev.id))
    return ev


# --- routes -----------------------------------------------------------------


@router.get("/events", response_model=list[OccurrenceOut])
def list_events(
    user: CurrentUser,
    session: SessionDep,
    start: AwareDatetime,
    end: AwareDatetime,
    calendar: Annotated[list[str] | None, Query(description="Repeat to filter by several")] = None,
) -> list[OccurrenceOut]:
    """Every occurrence overlapping [start, end), recurring series expanded."""
    if end <= start:
        raise _bad("end must be after start")
    if end - start > MAX_WINDOW:
        raise _bad("Window too large (max 400 days)")

    stmt = select(Event).where(
        Event.start_time < end,
        # Recurring series may have occurrences long after their first one.
        or_(Event.recurrence_rule.is_not(None), Event.end_time >= start),
    )
    if calendar:
        stmt = stmt.where(Event.calendar_id.in_(calendar))
    events = list(session.scalars(stmt))

    recurring_ids = [e.id for e in events if e.recurrence_rule]
    by_event: dict[uuid.UUID, list[EventException]] = {}
    if recurring_ids:
        for exc in session.scalars(
            select(EventException).where(EventException.event_id.in_(recurring_ids))
        ):
            by_event.setdefault(exc.event_id, []).append(exc)

    viewer = load_viewer(session, user, [e.id for e in events])
    out = [
        _occurrence_out(ev, occ, viewer)
        for ev in events
        for occ in recurrence.expand(ev, by_event.get(ev.id, []), start, end)
    ]
    out.sort(key=lambda o: (o.start, o.end, o.title))
    return out


@router.get("/events/{event_id}", response_model=EventOut)
def get_event(event_id: uuid.UUID, user: CurrentUser, session: SessionDep) -> EventOut:
    return _event_out(session, user, _get(session, event_id))


@router.post("/events", response_model=EventOut, status_code=status.HTTP_201_CREATED)
def create_event(body: EventCreate, user: CurrentUser, session: SessionDep) -> EventOut:
    if not can_edit_calendar(session, user, body.calendar_id):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You can't add events to that calendar")
    data = _clean(session, body.model_dump(), body.timezone)
    ev = Event(**data, created_by=user.id, source=Source.app)
    _check_event(ev)
    _drop_takers_off_charlie(session, ev)
    session.add(ev)
    session.commit()
    return _event_out(session, user, ev)


@router.patch("/events/{event_id}", response_model=EventOut)
def update_event(
    event_id: uuid.UUID, body: EventUpdate, user: CurrentUser, session: SessionDep
) -> EventOut:
    """Edit the whole series ("All"). Changing timing drops per-occurrence edits."""
    ev = _get_editable(session, user, event_id)
    _update_series(session, user, ev, body.model_dump(exclude_unset=True))
    session.commit()
    return _event_out(session, user, ev)


@router.patch("/events/{event_id}/mirrored", response_model=EventOut)
def update_mirrored(
    event_id: uuid.UUID, body: MirroredUpdate, user: CurrentUser, session: SessionDep
) -> EventOut:
    """Set salience and attendance on a mirrored (Outlook) event, for the whole series.

    Its facts stay read-only (they come from Outlook), and these two survive
    re-polls. Only the owner of its calendar may (DECISIONS.md, 2026-12-19).
    """
    ev = _get(session, event_id)
    if ev.source == Source.app:
        raise _bad("Not a mirrored event; edit it with PATCH /events/{id}")
    if not can_adjust_mirrored(session, user, ev):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only its calendar's owner can change this")
    for key, value in body.model_dump(exclude_none=True).items():
        setattr(ev, key, value)
    session.commit()
    return _event_out(session, user, ev)


@router.delete("/events/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_event(event_id: uuid.UUID, user: CurrentUser, session: SessionDep) -> Response:
    """Delete the event, or the whole series."""
    session.delete(_get_editable(session, user, event_id))
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/events/{event_id}/occurrences/{original_start}", response_model=OccurrenceOut)
def get_occurrence(
    event_id: uuid.UUID, original_start: datetime, user: CurrentUser, session: SessionDep
) -> OccurrenceOut:
    """One occurrence, as GET /events would list it. For a one-off event,
    original_start is its start. 404 if it doesn't exist or was deleted."""
    ev = _get(session, event_id)
    occ = _find_occurrence(session, ev, original_start.astimezone(UTC))
    if occ is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No occurrence at that time")
    return _occurrence_out(ev, occ, load_viewer(session, user, [ev.id]))


@router.patch(
    "/events/{event_id}/occurrences/{original_start}",
    response_model=OccurrenceOut | SplitOut,
)
def update_occurrence(
    event_id: uuid.UUID,
    original_start: datetime,
    body: OccurrenceEdit,
    user: CurrentUser,
    session: SessionDep,
) -> OccurrenceOut | SplitOut:
    """scope "this": change one occurrence. Returns that occurrence.

    scope "following": split the series at this occurrence; the edit applies
    to the new second half. Returns the new series (or, if this was the first
    occurrence, the edited original series).
    """
    ev = _get_editable(session, user, event_id)
    at = _occurrence_or_404(ev, original_start)
    data = body.model_dump(exclude_unset=True)
    scope = data.pop("scope")
    if scope == "this":
        return _edit_this(session, user, ev, at, data)
    return _edit_following(session, user, ev, at, data)


def _edit_this(session: Session, user: User, ev: Event, at: datetime, data: dict) -> OccurrenceOut:
    if bad := [k for k in SERIES_ONLY if k in data]:
        raise _bad(f"Can't change {', '.join(bad)} for one occurrence; use scope 'following'")
    _clean(session, data, ev.timezone)
    if not _is_shared(session, ev.calendar_id):
        data.pop("takers", None)
    exc = session.scalar(
        select(EventException).where(
            EventException.event_id == ev.id, EventException.original_start == at
        )
    )
    if exc is None:
        exc = EventException(event_id=ev.id, original_start=at, is_cancelled=False)
        session.add(exc)
    elif exc.is_cancelled:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "That occurrence was deleted")
    for key, value in data.items():
        setattr(exc, key, value)
    session.flush()

    # Validate the occurrence's effective state, not field by field (an
    # all_day override on a 10:00 occurrence is invalid even though each field
    # is fine on its own). Raising here leaves the flush uncommitted, and the
    # request's session rolls it back.
    occ = _find_occurrence(session, ev, at)
    if occ is None:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, "Edited occurrence vanished")
    _check_times(occ.start, occ.end, occ.all_day, ev.timezone)
    session.commit()
    return _occurrence_out(ev, occ, load_viewer(session, user, [ev.id]))


def _edit_following(session: Session, user: User, ev: Event, at: datetime, data: dict) -> SplitOut:
    if "calendar_id" in data and data["calendar_id"] != ev.calendar_id:
        if not can_edit_calendar(session, user, data["calendar_id"] or ""):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Can't move it to that calendar")
    _clean(session, data, data.get("timezone") or ev.timezone)
    exceptions = _exceptions(session, ev.id)

    first = recurrence.plan_split(ev, exceptions, at, timing_changed=False)
    if first is None:  # first occurrence: "this and following" == "All"
        _update_series(session, user, ev, data)
        session.commit()
        return SplitOut(event=_event_out(session, user, ev), split_from=None)

    rule_changed = "recurrence_rule" in data and data["recurrence_rule"] != ev.recurrence_rule
    timing_changed = (
        rule_changed
        or data.get("start_time", first.new_start) != first.new_start
        or data.get("end_time", first.new_end) != first.new_end
        or data.get("all_day", ev.all_day) != ev.all_day
        or data.get("timezone", ev.timezone) != ev.timezone
    )
    plan = recurrence.plan_split(ev, exceptions, at, timing_changed=timing_changed)

    new = Event(**{k: getattr(ev, k) for k in INHERITED}, source=Source.app)
    new.start_time, new.end_time = plan.new_start, plan.new_end
    # An unchanged rule continues with the remainder (e.g. COUNT minus the
    # occurrences already used); a changed rule applies as sent.
    new.recurrence_rule = data.pop("recurrence_rule") if rule_changed else plan.new_rule
    data.pop("recurrence_rule", None)
    for key, value in data.items():
        setattr(new, key, value)
    _check_event(new)

    ev.recurrence_rule = plan.old_rule
    session.add(new)
    session.flush()
    for exc in plan.move:
        exc.event_id = new.id
    for exc in plan.drop:
        session.delete(exc)
    session.flush()
    _drop_takers_off_charlie(session, new)
    # Private tags follow the series into its second half, for every viewer.
    session.execute(
        insert(EventTag).from_select(
            ["user_id", "event_id", "tag_id"],
            select(EventTag.user_id, literal(new.id, UUID(as_uuid=True)), EventTag.tag_id).where(
                EventTag.event_id == ev.id
            ),
        )
    )
    session.commit()
    return SplitOut(event=_event_out(session, user, new), split_from=ev.id)


@router.delete(
    "/events/{event_id}/occurrences/{original_start}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_occurrence(
    event_id: uuid.UUID,
    original_start: datetime,
    scope: Annotated[str, Query(pattern="^(this|following)$")],
    user: CurrentUser,
    session: SessionDep,
) -> Response:
    """scope "this": cancel one occurrence. "following": end the series before it."""
    ev = _get_editable(session, user, event_id)
    at = _occurrence_or_404(ev, original_start)
    if scope == "this":
        exc = session.scalar(
            select(EventException).where(
                EventException.event_id == ev.id, EventException.original_start == at
            )
        )
        if exc is None:
            session.add(EventException(event_id=ev.id, original_start=at, is_cancelled=True))
        else:
            exc.is_cancelled = True
    else:
        capped = recurrence.cap_before(ev, at)
        if capped is None:
            session.delete(ev)
        else:
            ev.recurrence_rule = capped
            session.execute(
                delete(EventException).where(
                    EventException.event_id == ev.id, EventException.original_start >= at
                )
            )
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
