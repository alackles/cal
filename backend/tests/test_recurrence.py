"""Recurrence expansion and split math. Pure functions; no database needed.

DST reference (America/Chicago): 2026 ends Sun Nov 1; 2027 starts Sun Mar 14.
CDT = UTC-5, CST = UTC-6.
"""

import uuid
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest

from app.models import Event as EventRow
from app.models import EventException
from app.recurrence import (
    RecurrenceError,
    cap_before,
    expand,
    normalize_rrule,
    plan_split,
)

CHI = ZoneInfo("America/Chicago")


def chi(y, mo, d, h=0, mi=0):
    return datetime(y, mo, d, h, mi, tzinfo=CHI)


def utc(y, mo, d, h=0, mi=0):
    return datetime(y, mo, d, h, mi, tzinfo=UTC)


def event(start, end, rule=None, **kw):
    """A transient Event row (never touches a DB). Times are Chicago-local."""
    fields = dict(
        id=uuid.uuid4(),
        calendar_id="charlie",
        created_by=1,
        title="Storytime",
        description=None,
        location=None,
        start_time=start,
        end_time=end,
        all_day=False,
        timezone="America/Chicago",
        recurrence_rule=normalize_rrule(rule, "America/Chicago") if rule else None,
        attendance_mode="committed",
        salience="fyi",
        takers=[],
    )
    fields.update(kw)
    return EventRow(**fields)


def exc(original_start, **kw):
    return EventException(original_start=original_start, **{"is_cancelled": False, **kw})


def starts_local(occs):
    return [o.start.astimezone(CHI) for o in occs]


def wide(ev, exceptions=()):
    """Expand over a generous window around the event."""
    return expand(
        ev, list(exceptions), ev.start_time - timedelta(days=1), ev.start_time + timedelta(days=800)
    )


# --- one-off events ---------------------------------------------------------


def test_single_event_appears_when_it_overlaps_window():
    ev = event(chi(2026, 11, 16, 9), chi(2026, 11, 16, 10))
    assert len(expand(ev, [], chi(2026, 11, 16), chi(2026, 11, 17))) == 1


def test_single_event_ending_exactly_at_window_start_is_excluded():
    ev = event(chi(2026, 11, 16, 9), chi(2026, 11, 16, 10))
    assert expand(ev, [], chi(2026, 11, 16, 10), chi(2026, 11, 17)) == []


def test_event_that_started_before_window_but_is_still_running_is_included():
    ev = event(chi(2026, 11, 15, 22), chi(2026, 11, 16, 2), rule="FREQ=DAILY")
    occs = expand(ev, [], chi(2026, 11, 20), chi(2026, 11, 21))
    # The Nov 19 22:00 occurrence runs into Nov 20, plus Nov 20's own.
    assert starts_local(occs) == [chi(2026, 11, 19, 22), chi(2026, 11, 20, 22)]


# --- DST ------------------------------------------------------------------


def test_weekly_event_keeps_wall_clock_time_across_fall_back():
    ev = event(chi(2026, 10, 27, 9), chi(2026, 10, 27, 10), rule="FREQ=WEEKLY;COUNT=2")
    occs = wide(ev)
    assert starts_local(occs) == [chi(2026, 10, 27, 9), chi(2026, 11, 3, 9)]
    assert [o.start for o in occs] == [utc(2026, 10, 27, 14), utc(2026, 11, 3, 15)]
    assert all(o.end - o.start == timedelta(hours=1) for o in occs)


def test_weekly_event_keeps_wall_clock_time_across_spring_forward():
    ev = event(chi(2027, 3, 9, 9), chi(2027, 3, 9, 10), rule="FREQ=WEEKLY;COUNT=2")
    assert [o.start for o in wide(ev)] == [utc(2027, 3, 9, 15), utc(2027, 3, 16, 14)]


def test_all_day_recurring_event_stays_midnight_to_midnight_across_dst():
    # Daily all-day event spanning the fall-back day (Nov 1 is 25 hours long).
    ev = event(chi(2026, 10, 31), chi(2026, 11, 1), rule="FREQ=DAILY;COUNT=3", all_day=True)
    occs = wide(ev)
    assert [(o.start.astimezone(CHI), o.end.astimezone(CHI)) for o in occs] == [
        (chi(2026, 10, 31), chi(2026, 11, 1)),
        (chi(2026, 11, 1), chi(2026, 11, 2)),
        (chi(2026, 11, 2), chi(2026, 11, 3)),
    ]
    assert occs[1].end - occs[1].start == timedelta(hours=25)


def test_multi_day_all_day_event_shows_on_each_day_it_covers():
    ev = event(chi(2026, 12, 24), chi(2026, 12, 27), all_day=True)  # Dec 24–26
    assert len(expand(ev, [], chi(2026, 12, 26), chi(2026, 12, 27))) == 1
    assert expand(ev, [], chi(2026, 12, 27), chi(2026, 12, 28)) == []


# --- rule endings -----------------------------------------------------------


def test_count_stops_after_that_many_occurrences():
    ev = event(chi(2026, 11, 16, 9), chi(2026, 11, 16, 10), rule="FREQ=DAILY;COUNT=5")
    assert len(wide(ev)) == 5


def test_until_includes_an_occurrence_exactly_at_until():
    ev = event(
        chi(2026, 11, 16, 9), chi(2026, 11, 16, 10), rule="FREQ=DAILY;UNTIL=20261118T150000Z"
    )
    assert len(wide(ev)) == 3  # 16, 17, 18 (18th 9am CST == 15:00Z)


def test_until_as_bare_date_means_through_that_local_day():
    ev = event(chi(2026, 11, 16, 21), chi(2026, 11, 16, 22), rule="FREQ=DAILY;UNTIL=20261118")
    # 9pm CST on the 18th is 03:00Z on the 19th: still "the 18th" locally.
    assert starts_local(wide(ev))[-1] == chi(2026, 11, 18, 21)


def test_monthly_on_the_31st_skips_months_without_one():
    # RFC 5545 behavior, worth knowing before relying on "monthly by date".
    ev = event(chi(2027, 1, 31, 9), chi(2027, 1, 31, 10), rule="FREQ=MONTHLY;COUNT=3")
    assert [d.month for d in starts_local(wide(ev))] == [1, 3, 5]


def test_weekly_on_chosen_days():
    ev = event(chi(2026, 11, 17, 10), chi(2026, 11, 17, 11), rule="FREQ=WEEKLY;BYDAY=TU,TH;COUNT=4")
    assert [d.day for d in starts_local(wide(ev))] == [17, 19, 24, 26]


# --- exceptions -------------------------------------------------------------

WEEKLY = dict(start=chi(2026, 11, 17, 10), end=chi(2026, 11, 17, 11), rule="FREQ=WEEKLY;COUNT=4")
NOV_24 = chi(2026, 11, 24, 10).astimezone(UTC)


def test_cancelled_occurrence_is_skipped():
    ev = event(**WEEKLY)
    occs = wide(ev, [exc(NOV_24, is_cancelled=True)])
    assert [d.day for d in starts_local(occs)] == [17, 1, 8]


def test_moved_occurrence_appears_at_new_time_and_keeps_its_identity():
    ev = event(**WEEKLY)
    moved = exc(NOV_24, start_time=chi(2026, 11, 25, 14), end_time=chi(2026, 11, 25, 15))
    occs = wide(ev, [moved])
    assert starts_local(occs)[1] == chi(2026, 11, 25, 14)
    assert occs[1].original_start == NOV_24
    assert occs[1].is_exception


def test_occurrence_moved_into_the_window_from_outside_appears():
    ev = event(**WEEKLY)
    moved = exc(NOV_24, start_time=chi(2026, 11, 30, 9), end_time=chi(2026, 11, 30, 10))
    occs = expand(ev, [moved], chi(2026, 11, 30), chi(2026, 12, 1))
    assert starts_local(occs) == [chi(2026, 11, 30, 9)]


def test_occurrence_moved_out_of_the_window_disappears_from_it():
    ev = event(**WEEKLY)
    moved = exc(NOV_24, start_time=chi(2026, 11, 30, 9), end_time=chi(2026, 11, 30, 10))
    assert expand(ev, [moved], chi(2026, 11, 24), chi(2026, 11, 25)) == []


def test_moving_only_the_start_keeps_the_duration():
    ev = event(**WEEKLY)
    occs = wide(ev, [exc(NOV_24, start_time=chi(2026, 11, 24, 13))])
    assert occs[1].end - occs[1].start == timedelta(hours=1)


def test_promoting_one_background_occurrence_leaves_the_rest_background():
    ev = event(**WEEKLY, attendance_mode="background")
    occs = wide(ev, [exc(NOV_24, attendance_mode="committed")])
    assert [o.attendance_mode for o in occs] == [
        "background",
        "committed",
        "background",
        "background",
    ]


def test_title_override_applies_to_one_occurrence_only():
    ev = event(**WEEKLY)
    occs = wide(ev, [exc(NOV_24, title="Storytime (bring snacks)")])
    assert [o.title for o in occs].count("Storytime (bring snacks)") == 1


def test_exception_for_a_time_the_rule_never_generates_is_ignored():
    ev = event(**WEEKLY)
    stray = exc(chi(2026, 11, 25, 10).astimezone(UTC), title="ghost")
    assert "ghost" not in [o.title for o in wide(ev, [stray])]


# --- normalizing client RRULEs ---------------------------------------------


def test_rrule_prefix_is_stripped_and_case_normalized():
    assert (
        normalize_rrule("RRULE:freq=weekly;byday=tu", "America/Chicago") == "FREQ=WEEKLY;BYDAY=TU"
    )


@pytest.mark.parametrize(
    "bad",
    [
        "BYDAY=TU",
        "FREQ=WEEKLY;COUNT=3;UNTIL=20270101",
        "FREQ=WEEKLY;DTSTART=20260101",
        "FREQ=SOMETIMES",
    ],
)
def test_invalid_rrules_are_rejected(bad):
    with pytest.raises(RecurrenceError):
        normalize_rrule(bad, "America/Chicago")


# --- "this and following" splits -------------------------------------------

DAILY_10 = dict(start=chi(2026, 10, 28, 9), end=chi(2026, 10, 28, 10), rule="FREQ=DAILY;COUNT=10")
NOV_2 = chi(2026, 11, 2, 9).astimezone(UTC)  # 6th occurrence, after fall-back


def _apply_split(ev, plan):
    old = event(ev.start_time, ev.end_time, recurrence_rule=plan.old_rule, title=ev.title)
    new = event(plan.new_start, plan.new_end, recurrence_rule=plan.new_rule, title=ev.title)
    return old, new


def test_split_with_count_divides_the_count_between_old_and_new_series():
    ev = event(**DAILY_10)
    plan = plan_split(ev, [], NOV_2, timing_changed=False)
    assert "COUNT=5" in plan.old_rule and "COUNT=5" in plan.new_rule


def test_split_old_and_new_series_together_reproduce_the_original():
    for rule in ["FREQ=DAILY;COUNT=10", "FREQ=DAILY;UNTIL=20261106", "FREQ=DAILY"]:
        ev = event(DAILY_10["start"], DAILY_10["end"], rule=rule)
        old, new = _apply_split(ev, plan_split(ev, [], NOV_2, timing_changed=False))
        window = (chi(2026, 10, 1), chi(2026, 11, 20))
        original = [(o.start, o.end) for o in expand(ev, [], *window)]
        combined = [(o.start, o.end) for o in expand(old, [], *window) + expand(new, [], *window)]
        assert combined == original, rule


def test_split_caps_old_series_just_before_the_split_occurrence():
    ev = event(DAILY_10["start"], DAILY_10["end"], rule="FREQ=DAILY")
    old, _ = _apply_split(ev, plan_split(ev, [], NOV_2, timing_changed=False))
    assert starts_local(wide(old))[-1] == chi(2026, 11, 1, 9)


def test_split_new_series_starts_at_the_split_occurrence_with_same_wall_clock_length():
    plan = plan_split(event(**DAILY_10), [], NOV_2, timing_changed=False)
    assert plan.new_start == NOV_2
    assert plan.new_end - plan.new_start == timedelta(hours=1)


def test_split_at_the_first_occurrence_means_edit_all():
    ev = event(**DAILY_10)
    assert plan_split(ev, [], ev.start_time, timing_changed=False) is None


def test_split_at_a_time_that_is_not_an_occurrence_is_an_error():
    with pytest.raises(RecurrenceError):
        plan_split(event(**DAILY_10), [], NOV_2 + timedelta(minutes=30), timing_changed=False)


def test_split_without_timing_change_moves_later_exceptions_to_new_series():
    early = exc(chi(2026, 10, 30, 9).astimezone(UTC), is_cancelled=True)
    at = exc(NOV_2, title="moved along")
    late = exc(chi(2026, 11, 4, 9).astimezone(UTC), attendance_mode="background")
    plan = plan_split(event(**DAILY_10), [early, at, late], NOV_2, timing_changed=False)
    assert plan.move == [at, late] and plan.drop == []


def test_split_with_timing_change_drops_later_exceptions_and_keeps_earlier_ones():
    early = exc(chi(2026, 10, 30, 9).astimezone(UTC), is_cancelled=True)
    late = exc(chi(2026, 11, 4, 9).astimezone(UTC), is_cancelled=True)
    plan = plan_split(event(**DAILY_10), [early, late], NOV_2, timing_changed=True)
    assert plan.drop == [late] and plan.move == []  # `early` stays on the old series


def test_delete_this_and_following_caps_the_series():
    ev = event(**DAILY_10)
    assert "COUNT=5" in cap_before(ev, NOV_2)
    assert cap_before(ev, ev.start_time) is None  # from the first one = delete it all


def test_an_empty_takers_override_means_nobody_this_time_not_same_as_the_series():
    ev = event(chi(2026, 11, 17, 10), chi(2026, 11, 17, 11), "FREQ=WEEKLY;COUNT=2", takers=[1])
    occs = expand(ev, [exc(chi(2026, 11, 24, 10), takers=[])], chi(2026, 11, 1), chi(2026, 12, 1))
    assert [o.takers for o in occs] == [[1], []]
