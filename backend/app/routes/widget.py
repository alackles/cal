"""The weekly widget's feed (Phase 3): the next 7 days, shared facts only, no login.

The tailnet is the gate (DECISIONS.md, 2026-12-19): a Claude widget can't carry a
login token, and other accounts on church reading it is fine. So it returns only
what both of us already see: no tags, no per-viewer colors, no descriptions. The
path names whose phone it's for, and that changes only `treatment` (your wife's
FYI events come back as `fyi`, to be drawn faded).
"""

import uuid
from datetime import UTC, datetime, time, timedelta
from urllib.parse import quote
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import or_, select

from app import config, recurrence
from app.db import SessionDep
from app.display import Viewer, treatment
from app.models import Calendar, Event, EventException

router = APIRouter(tags=["widget"])

DAYS = 7
PEOPLE = ("acacia", "katie")  # each one's calendar id is also their name in the path


def _iso(dt: datetime) -> str:
    return dt.astimezone(UTC).isoformat().replace("+00:00", "Z")


def week(session, person: str, now: datetime) -> dict:
    tz = ZoneInfo(config.DEFAULT_TIMEZONE)
    today = now.astimezone(tz).date()
    lo = datetime.combine(today, time(), tz).astimezone(UTC)
    hi = datetime.combine(today + timedelta(days=DAYS), time(), tz).astimezone(UTC)

    owners = {c.id: c.owner_user_id for c in session.scalars(select(Calendar))}
    viewer = Viewer(user_id=owners[person], owners=owners, colors={}, tag_colors={}, filed={})
    name_of = {uid: cal for cal, uid in owners.items() if uid is not None}  # user id -> name

    events = list(
        session.scalars(
            select(Event).where(
                Event.start_time < hi,
                or_(Event.recurrence_rule.is_not(None), Event.end_time >= lo),
            )
        )
    )
    by_event: dict[uuid.UUID, list[EventException]] = {}
    recurring = [e.id for e in events if e.recurrence_rule]
    if recurring:
        for exc in session.scalars(
            select(EventException).where(EventException.event_id.in_(recurring))
        ):
            by_event.setdefault(exc.event_id, []).append(exc)

    out = []
    for ev in events:
        for occ in recurrence.expand(ev, by_event.get(ev.id, []), lo, hi):
            entry = {
                "calendar": ev.calendar_id,
                "title": " ".join(occ.title.split()),
                "location": occ.location or None,
                "all_day": occ.all_day,
                "start": int(occ.start.timestamp() * 1000),
                "end": int(occ.end.timestamp() * 1000),
                "maybe": occ.attendance_mode == "background",
                "treatment": treatment(viewer, ev.calendar_id, occ.salience, occ.takers),
                "taking": [name_of[t] for t in occ.takers if t in name_of]
                if ev.calendar_id == "charlie"
                else [],
                "path": f"/event/{ev.id}?at={quote(_iso(occ.original_start))}",
            }
            # Once under each local day it overlaps, like the TV's entries.
            for n in range(DAYS):
                day = today + timedelta(days=n)
                d_lo = datetime.combine(day, time(), tz).astimezone(UTC)
                d_hi = datetime.combine(day + timedelta(days=1), time(), tz).astimezone(UTC)
                if occ.start < d_hi and occ.end > d_lo:
                    out.append({"day": day.isoformat(), **entry})
    out.sort(key=lambda e: (e["day"], not e["all_day"], e["start"], e["end"], e["title"]))
    return {
        "person": person,
        "today": today.isoformat(),
        "days": DAYS,
        "timezone": config.DEFAULT_TIMEZONE,
        "generated": _iso(now),
        "calendar_path": "/",
        "events": out,
    }


@router.get("/widget/{person}")
def widget(person: str, session: SessionDep, response: Response) -> dict:
    """The next 7 days as `person` would see them. No login: the tailnet is the gate."""
    if person not in PEOPLE:
        raise HTTPException(404, "Not Found")
    response.headers["Cache-Control"] = "no-store"
    return week(session, person, datetime.now(UTC))
