"""The TV's "today" list (app/tv.py): labels, ordering, and which day an entry falls on."""

import uuid
from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo

from app.recurrence import Occurrence
from app.tv import clock, entries

CHI = ZoneInfo("America/Chicago")
DAY = date(2026, 12, 19)


def occ(title, start, end, all_day=False, mode="committed", cal="acacia"):
    s, e = (datetime(*t, tzinfo=CHI).astimezone(UTC) for t in (start, end))
    return cal, Occurrence(
        uuid.uuid4(), s, s, e, all_day, title, None, None, mode, "fyi", [], False
    )


def test_times_read_like_a_wall_clock():
    assert clock(datetime(2026, 12, 19, 14, 0)) == "2pm"
    assert clock(datetime(2026, 12, 19, 9, 30)) == "9:30am"
    assert clock(datetime(2026, 12, 19, 12, 5)) == "12:05pm"
    assert clock(datetime(2026, 12, 19, 0, 0)) == "12am"


def test_all_day_events_come_first_then_by_start():
    got = entries(
        [
            occ("Late", (2026, 12, 19, 18), (2026, 12, 19, 19)),
            occ("Early", (2026, 12, 19, 9), (2026, 12, 19, 10)),
            occ("Holiday", (2026, 12, 19), (2026, 12, 20), all_day=True),
        ],
        DAY,
        1,
        CHI,
    )
    assert [(e["title"], e["time"]) for e in got] == [
        ("Holiday", "all day"),
        ("Early", "9am"),
        ("Late", "6pm"),
    ]


def test_a_multi_day_event_is_listed_under_each_day_it_touches():
    got = entries([occ("Trip", (2026, 12, 19), (2026, 12, 21), all_day=True)], DAY, 2, CHI)
    assert [e["day"] for e in got] == ["2026-12-19", "2026-12-20"]


def test_a_timed_event_carried_over_from_yesterday_has_no_start_label():
    got = entries([occ("Late night", (2026, 12, 18, 22), (2026, 12, 19, 1))], DAY, 1, CHI)
    assert got[0]["time"] == ""


def test_events_outside_the_days_are_left_out_and_maybes_are_marked():
    got = entries(
        [
            occ("Yesterday", (2026, 12, 18, 9), (2026, 12, 18, 10)),
            occ("Storytime", (2026, 12, 19, 10), (2026, 12, 19, 11), mode="background"),
        ],
        DAY,
        1,
        CHI,
    )
    assert [(e["title"], e["maybe"]) for e in got] == [("Storytime", True)]


def test_each_entry_says_whose_calendar_it_is_on():
    got = entries(
        [
            occ("Swim", (2026, 12, 19, 9), (2026, 12, 19, 10), cal="charlie"),
            occ("Haircut", (2026, 12, 19, 11), (2026, 12, 19, 12), cal="katie"),
        ],
        DAY,
        1,
        CHI,
    )
    assert [(e["title"], e["who"]) for e in got] == [("Swim", "charlie"), ("Haircut", "katie")]
