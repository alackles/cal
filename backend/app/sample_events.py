"""Made-up sample events, for looking at the calendar before it holds real ones.

    python -m app.sample_events add      # this week and the next few, both users
    python -m app.sample_events remove   # takes out exactly what `add` put in

Every sample row has a fixed id (uuid5 of a key), and sample tags are named
"Sample: ...", so `remove` never touches real events or tags. Running `add`
again replaces the samples, re-anchored on the current week.

Nothing here is real calendar data (CLAUDE.md: seed data is made up).
"""

import argparse
import uuid
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app import recurrence
from app.db import SessionLocal
from app.models import Event, EventException, EventTag, Tag, User

NS = uuid.UUID("6c0a1d1e-5a3f-4c1b-9a51-ca1e5a3b1e00")
TZ = ZoneInfo("America/Chicago")
TAG_PREFIX = "Sample: "

# (key, calendar, creator, title, weekday 0=Sun, start, minutes, extras)
EVENTS = [
    (
        "class",
        "acacia",
        "Acacia",
        "Intro to Theory of Computation",
        1,
        "10:00",
        50,
        dict(salience="fyi", rule="FREQ=WEEKLY;BYDAY=MO,WE,FR;COUNT=18", location="Briggs 217"),
    ),
    (
        "office",
        "acacia",
        "Acacia",
        "Office hours",
        2,
        "14:00",
        90,
        dict(rule="FREQ=WEEKLY;COUNT=6"),
    ),
    (
        "faculty",
        "acacia",
        "Acacia",
        "Late faculty meeting",
        4,
        "16:00",
        150,
        dict(salience="important", description="Home late; dinner without me."),
    ),
    ("run", "acacia", "Acacia", "Long run", 6, "07:30", 60, {}),
    ("yoga", "katie", "Katie", "Yoga", 1, "18:00", 60, dict(rule="FREQ=WEEKLY;COUNT=6")),
    ("bookclub", "katie", "Katie", "Book club", 3, "19:00", 120, dict(salience="fyi")),
    (
        "dentist",
        "katie",
        "Katie",
        "Dentist",
        5,
        "13:00",
        60,
        dict(salience="important", description="Might be numb all afternoon."),
    ),
    ("grocery", "katie", "Katie", "Grocery run", 6, "09:00", 60, {}),
    (
        "speech",
        "charlie",
        "Katie",
        "Speech therapy",
        2,
        "09:00",
        60,
        dict(salience="important", rule="FREQ=WEEKLY;COUNT=8", location="Valley Kids Therapy"),
    ),
    (
        "storytime",
        "charlie",
        "Acacia",
        "Musical storytime",
        3,
        "10:30",
        45,
        dict(attendance_mode="background", rule="FREQ=WEEKLY;COUNT=8", location="Public library"),
    ),
    (
        "market",
        "charlie",
        "Katie",
        "Winter farmers market",
        6,
        "08:00",
        240,
        dict(attendance_mode="background", rule="FREQ=WEEKLY;COUNT=6"),
    ),
    ("pediatrician", "charlie", "Acacia", "Pediatrician (checkup)", 4, "15:00", 30, {}),
    # A crowded day, the second Wednesday: more than a month cell can hold.
    ("haircut", "katie", "Katie", "Haircut", 10, "08:30", 45, {}),
    ("advising", "acacia", "Acacia", "Advising drop-ins", 10, "11:30", 60, {}),
    ("piano", "acacia", "Acacia", "Piano tuner", 10, "13:00", 60, dict(salience="important")),
    (
        "openstudio",
        "katie",
        "Katie",
        "Open pottery studio",
        10,
        "17:00",
        120,
        dict(attendance_mode="background"),
    ),
    ("concert", "charlie", "Katie", "Winter sing-along", 10, "18:30", 60, {}),
    # Outlook events come from the made-up feed (backend/dev/outlook-sample.ics) instead.
]
# (key, calendar, creator, title, first weekday, number of days, extras)
ALL_DAY = [
    ("grandma", "charlie", "Katie", "Grandma visiting", 5, 3, {}),
    ("aunt", "katie", "Katie", "Aunt June visiting", 11, 6, dict(salience="important")),
    ("library", "katie", "Katie", "Library books due", 1, 1, dict(salience="fyi")),
]
# (user, tag name, color, event keys)
TAGS = [
    ("Acacia", "Teaching", "#5B7FA6", ["class"]),
    ("Katie", "Charlie care", "#8C6BA8", ["speech", "pediatrician"]),
]


def _id(key: str) -> uuid.UUID:
    return uuid.uuid5(NS, key)


def _week_start(today: date) -> date:
    return today - timedelta(days=(today.weekday() + 1) % 7)  # Sunday


def remove(session: Session) -> None:
    ids = [_id(k) for k, *_ in EVENTS + ALL_DAY]
    session.execute(delete(Event).where(Event.id.in_(ids)))
    session.execute(delete(Tag).where(Tag.name.startswith(TAG_PREFIX)))
    session.commit()


def add(session: Session, today: date) -> int:
    remove(session)
    users = {u.name: u.id for u in session.scalars(select(User))}
    week = _week_start(today)
    made: dict[str, Event] = {}

    def event(key, cal, creator, title, start, end, all_day, extras):
        x = dict(extras)
        rule = x.pop("rule", None)
        source = x.pop("source", "app")
        ev = Event(
            id=_id(key),
            calendar_id=cal,
            created_by=users[creator],
            title=title,
            start_time=start.astimezone(ZoneInfo("UTC")),
            end_time=end.astimezone(ZoneInfo("UTC")),
            all_day=all_day,
            timezone="America/Chicago",
            recurrence_rule=recurrence.normalize_rrule(rule, "America/Chicago") if rule else None,
            attendance_mode=x.pop("attendance_mode", "committed"),
            salience=x.pop("salience", "fyi"),
            reminder_minutes=[],
            source=source,
            external_uid=f"sample-{key}@cal" if source != "app" else None,
            **x,
        )
        session.add(ev)
        made[key] = ev

    for key, cal, creator, title, wd, hhmm, minutes, extras in EVENTS:
        start = datetime.combine(week + timedelta(days=wd), time.fromisoformat(hhmm), TZ)
        event(key, cal, creator, title, start, start + timedelta(minutes=minutes), False, extras)
    for key, cal, creator, title, wd, n, extras in ALL_DAY:
        start = datetime.combine(week + timedelta(days=wd), time(0), TZ)
        end = datetime.combine(week + timedelta(days=wd + n), time(0), TZ)
        event(key, cal, creator, title, start, end, True, extras)
    session.flush()

    # Next week: storytime promoted to "we're going", office hours moved a day.
    st = made["storytime"].start_time + timedelta(days=7)
    session.add(
        EventException(event_id=_id("storytime"), original_start=st, attendance_mode="committed")
    )
    oh = made["office"].start_time + timedelta(days=7)
    session.add(
        EventException(
            event_id=_id("office"),
            original_start=oh,
            start_time=oh + timedelta(days=1),
            end_time=oh + timedelta(days=1, minutes=90),
            title="Office hours (moved)",
        )
    )

    for user, name, color, keys in TAGS:
        tag = Tag(user_id=users[user], name=TAG_PREFIX + name, color=color)
        session.add(tag)
        session.flush()
        session.add_all(EventTag(user_id=users[user], event_id=_id(k), tag_id=tag.id) for k in keys)
    session.commit()
    return len(made)


def main() -> None:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("action", choices=["add", "remove"])
    args = parser.parse_args()
    with SessionLocal() as session:
        if args.action == "add":
            n = add(session, datetime.now(TZ).date())
            print(f"Added {n} sample events (and two sample tags), anchored on this week.")
        else:
            remove(session)
            print("Removed the sample events and tags.")


if __name__ == "__main__":
    main()
