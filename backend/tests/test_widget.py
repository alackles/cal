"""The weekly widget's feed (Phase 3): the next 7 days, shared facts only, no login."""

from datetime import UTC, datetime, timedelta

from app.routes.widget import week
from tests.test_events_api import chi, new_event
from tests.test_tags_and_display import file_under, make_tag

TUE_MORNING = chi(2026, 11, 17, 8)  # "now" for these tests: Tuesday, before anything starts


def titles(feed):
    return [(e["day"], e["title"]) for e in feed["events"]]


def test_it_needs_no_login_and_only_knows_the_two_of_us(client, db):
    assert client.get("/api/widget/katie").status_code == 200
    assert client.get("/api/widget/acacia").status_code == 200
    assert client.get("/api/widget/charlie").status_code == 404
    assert client.get("/api/widget/someone").status_code == 404


def test_it_covers_today_and_the_next_six_days_with_repeats_expanded(client, db, acacia):
    new_event(client, acacia, title="Storytime", recurrence_rule="FREQ=DAILY;COUNT=10")
    feed = week(db, "katie", TUE_MORNING)
    days = [d for d, _ in titles(feed)]
    assert days[0] == "2026-11-17" and days[-1] == "2026-11-23" and len(days) == 7
    assert feed["today"] == "2026-11-17"


def test_a_multi_day_event_shows_under_each_day_and_all_day_comes_first(client, db, acacia):
    new_event(
        client,
        acacia,
        calendar="acacia",
        title="Conference",
        start=chi(2026, 11, 17, 9),
        end=chi(2026, 11, 18, 17),
    )
    new_event(
        client,
        acacia,
        calendar="acacia",
        title="Holiday",
        all_day=True,
        start=chi(2026, 11, 18),
        end=chi(2026, 11, 19),
    )
    assert titles(week(db, "katie", TUE_MORNING)) == [
        ("2026-11-17", "Conference"),
        ("2026-11-18", "Holiday"),
        ("2026-11-18", "Conference"),
    ]


def test_your_wifes_fyi_is_faded_and_your_own_is_full(client, db, acacia, katie):
    new_event(client, acacia, calendar="acacia", title="Acacia's FYI")
    new_event(client, acacia, calendar="acacia", title="Acacia's Important", salience="important")
    new_event(client, katie, calendar="katie", title="Katie's FYI")
    for person, expect in [
        (
            "katie",
            {"Acacia's FYI": "fyi", "Acacia's Important": "important", "Katie's FYI": "full"},
        ),
        ("acacia", {"Acacia's FYI": "full", "Acacia's Important": "full", "Katie's FYI": "fyi"}),
    ]:
        feed = week(db, person, TUE_MORNING)
        assert {e["title"]: e["treatment"] for e in feed["events"]} == expect


def test_charlies_events_say_who_is_taking_her(client, db, acacia):
    new_event(client, acacia, title="Pediatrician", takers=[1])
    new_event(client, acacia, title="Swim", takers=[])
    by = {e["title"]: e for e in week(db, "katie", TUE_MORNING)["events"]}
    assert by["Pediatrician"]["taking"] == ["acacia"]
    assert by["Pediatrician"]["treatment"] == "fyi"  # Acacia alone is taking her
    assert by["Swim"]["taking"] == [] and by["Swim"]["treatment"] == "undecided"


def test_maybes_are_marked_and_each_entry_links_to_its_occurrence(client, db, acacia):
    ev = new_event(client, acacia, title="Storytime", attendance_mode="background")
    (entry,) = week(db, "katie", TUE_MORNING)["events"]
    assert entry["maybe"] is True
    assert entry["path"] == f"/event/{ev['id']}?at=2026-11-17T16%3A00%3A00Z"
    assert entry["start"] == int(chi(2026, 11, 17, 10).timestamp() * 1000)


def test_no_tags_colors_or_descriptions_ever_leave(client, db, acacia):
    tag = make_tag(client, acacia, name="Secret Bucket", color="#123456")
    soon = datetime.now(UTC).replace(microsecond=0) + timedelta(hours=1)
    ev = new_event(
        client,
        acacia,
        calendar="acacia",
        title="Hers",
        description="private notes",
        start=soon,
        end=soon + timedelta(hours=1),
    )
    file_under(client, acacia, ev["id"], tag["id"])
    client.put("/api/me/calendar-colors", json={"acacia": "#654321"}, headers=acacia)
    text = client.get("/api/widget/acacia").text + client.get("/api/widget/katie").text
    assert text.count("Hers") == 2  # it is in both feeds, so the checks below mean something
    for secret in ("Secret Bucket", "#123456", "#654321", "private notes", "tag", "color"):
        assert secret not in text
