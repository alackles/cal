"""Events API: who can do what, and the recurring-edit scopes end to end.

Fixtures (conftest.py): `client`, plus `acacia` / `katie` auth headers.
All times are America/Chicago unless noted. DST ended Sun Nov 1, 2026.
"""

from datetime import UTC, datetime
from zoneinfo import ZoneInfo

import pytest

from app.models import Event, EventException

CHI = ZoneInfo("America/Chicago")


def chi(y, mo, d, h=0, mi=0):
    return datetime(y, mo, d, h, mi, tzinfo=CHI)


def iso(dt):
    return dt.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def new_event(client, who, calendar="charlie", start=None, end=None, **kw):
    body = {
        "calendar_id": calendar,
        "title": kw.pop("title", "Pediatrician"),
        "start_time": (start or chi(2026, 11, 17, 10)).isoformat(),
        "end_time": (end or chi(2026, 11, 17, 11)).isoformat(),
        **kw,
    }
    r = client.post("/api/events", json=body, headers=who)
    assert r.status_code == 201, r.text
    return r.json()


def occurrences(client, who, start, end, **params):
    r = client.get(
        "/api/events", params={"start": iso(start), "end": iso(end), **params}, headers=who
    )
    assert r.status_code == 200, r.text
    return r.json()


def local_starts(occs):
    return [datetime.fromisoformat(o["start"]).astimezone(CHI) for o in occs]


NOV = (chi(2026, 11, 1), chi(2026, 12, 31))


@pytest.fixture
def weekly(client, acacia):
    """Storytime on Charlie's calendar, Tuesdays 10–11, 5 weeks from Nov 17."""
    return new_event(client, acacia, title="Storytime", recurrence_rule="FREQ=WEEKLY;COUNT=5")


TUE = [chi(2026, 11, d, 10) for d in (17, 24)] + [chi(2026, 12, d, 10) for d in (1, 8, 15)]


# --- auth -------------------------------------------------------------------


def test_wrong_password_is_rejected(client, db):
    r = client.post("/api/auth/login", data={"username": "katie@example.com", "password": "nope"})
    assert r.status_code == 401


def test_email_login_ignores_case(client, db):
    r = client.post(
        "/api/auth/login", data={"username": "Katie@Example.com", "password": "correct-horse"}
    )
    assert r.status_code == 200


def test_requests_without_a_valid_token_are_rejected(client, db):
    assert client.get("/api/me").status_code == 401
    assert client.get("/api/me", headers={"Authorization": "Bearer junk"}).status_code == 401


def test_me_returns_the_logged_in_user(client, katie):
    assert client.get("/api/me", headers=katie).json()["name"] == "Katie"


def test_calendars_say_which_ones_you_can_edit(client, katie):
    cals = {c["id"]: c["editable"] for c in client.get("/api/calendars", headers=katie).json()}
    assert cals == {"acacia": False, "katie": True, "charlie": True}


# --- permissions --------------------------------------------------------------


def test_you_can_add_events_to_your_own_calendar_and_charlies(client, acacia):
    new_event(client, acacia, calendar="acacia")
    new_event(client, acacia, calendar="charlie")


def test_you_cannot_add_events_to_your_partners_calendar(client, acacia):
    r = client.post(
        "/api/events",
        json={
            "calendar_id": "katie",
            "title": "x",
            "start_time": chi(2026, 11, 17, 10).isoformat(),
            "end_time": chi(2026, 11, 17, 11).isoformat(),
        },
        headers=acacia,
    )
    assert r.status_code == 403


def test_both_of_you_can_edit_and_delete_a_charlie_event_the_other_made(client, acacia, katie):
    ev = new_event(client, acacia, calendar="charlie")
    r = client.patch(f"/api/events/{ev['id']}", json={"location": "Clinic B"}, headers=katie)
    assert r.status_code == 200 and r.json()["location"] == "Clinic B"
    assert client.delete(f"/api/events/{ev['id']}", headers=katie).status_code == 204


def test_your_partner_sees_your_events_including_titles(client, acacia, katie):
    new_event(client, acacia, calendar="acacia", title="Faculty meeting")
    titles = [o["title"] for o in occurrences(client, katie, *NOV)]
    assert titles == ["Faculty meeting"]


def test_your_partners_events_are_read_only_to_you(client, acacia, katie):
    ev = new_event(client, acacia, calendar="acacia", recurrence_rule="FREQ=WEEKLY;COUNT=3")
    occ = f"/api/events/{ev['id']}/occurrences/{iso(chi(2026, 11, 24, 10))}"
    assert (
        client.patch(f"/api/events/{ev['id']}", json={"title": "x"}, headers=katie).status_code
        == 403
    )
    assert client.delete(f"/api/events/{ev['id']}", headers=katie).status_code == 403
    assert client.patch(occ, json={"scope": "this", "title": "x"}, headers=katie).status_code == 403
    assert client.delete(occ, params={"scope": "this"}, headers=katie).status_code == 403


def test_you_cannot_move_your_event_onto_your_partners_calendar(client, acacia):
    ev = new_event(client, acacia, calendar="charlie")
    r = client.patch(f"/api/events/{ev['id']}", json={"calendar_id": "katie"}, headers=acacia)
    assert r.status_code == 403


def test_outlook_mirrored_events_cannot_be_edited_by_anyone(client, db, acacia):
    mirrored = Event(
        calendar_id="acacia",
        created_by=1,
        title="Committee",
        start_time=chi(2026, 11, 17, 13),
        end_time=chi(2026, 11, 17, 14),
        all_day=False,
        timezone="America/Chicago",
        attendance_mode="committed",
        salience="fyi",
        reminder_minutes=[],
        source="outlook",
        external_uid="abc@outlook",
    )
    db.add(mirrored)
    db.commit()
    r = client.patch(f"/api/events/{mirrored.id}", json={"title": "x"}, headers=acacia)
    assert r.status_code == 403


# --- validation ---------------------------------------------------------------


def test_all_day_events_must_run_local_midnight_to_midnight(client, acacia):
    new_event(client, acacia, start=chi(2026, 11, 20), end=chi(2026, 11, 21), all_day=True)
    r = client.post(
        "/api/events",
        json={
            "calendar_id": "charlie",
            "title": "x",
            "all_day": True,
            "start_time": "2026-11-20T00:00:00Z",  # UTC midnight is 6pm the day before here
            "end_time": "2026-11-21T00:00:00Z",
        },
        headers=acacia,
    )
    assert r.status_code == 422


def test_bad_repeat_rules_are_rejected(client, acacia):
    r = client.post(
        "/api/events",
        json={
            "calendar_id": "charlie",
            "title": "x",
            "start_time": chi(2026, 11, 17, 10).isoformat(),
            "end_time": chi(2026, 11, 17, 11).isoformat(),
            "recurrence_rule": "FREQ=WEEKLY;COUNT=3;UNTIL=20270101",
        },
        headers=acacia,
    )
    assert r.status_code == 422


# --- listing ------------------------------------------------------------------


def test_weekly_event_across_dst_keeps_its_time_through_the_api(client, acacia):
    new_event(
        client,
        acacia,
        start=chi(2026, 10, 27, 9),
        end=chi(2026, 10, 27, 10),
        recurrence_rule="FREQ=WEEKLY;COUNT=2",
    )
    occs = occurrences(client, acacia, chi(2026, 10, 1), chi(2026, 12, 1))
    assert local_starts(occs) == [chi(2026, 10, 27, 9), chi(2026, 11, 3, 9)]


def test_listing_can_filter_by_calendar(client, acacia):
    new_event(client, acacia, calendar="acacia", title="Mine")
    new_event(client, acacia, calendar="charlie", title="Hers")
    occs = occurrences(client, acacia, *NOV, calendar="charlie")
    assert [o["title"] for o in occs] == ["Hers"]


# --- "this" -------------------------------------------------------------------


def test_editing_one_occurrence_changes_only_that_one(client, acacia, weekly):
    url = f"/api/events/{weekly['id']}/occurrences/{iso(TUE[1])}"
    r = client.patch(url, json={"scope": "this", "title": "Storytime (puppets!)"}, headers=acacia)
    assert r.status_code == 200 and r.json()["is_exception"]
    titles = [o["title"] for o in occurrences(client, acacia, *NOV)]
    assert titles == ["Storytime", "Storytime (puppets!)", "Storytime", "Storytime", "Storytime"]


def test_editing_the_same_occurrence_twice_keeps_both_changes(client, acacia, weekly):
    url = f"/api/events/{weekly['id']}/occurrences/{iso(TUE[1])}"
    client.patch(url, json={"scope": "this", "title": "Puppets"}, headers=acacia)
    r = client.patch(url, json={"scope": "this", "location": "Library annex"}, headers=acacia)
    assert (r.json()["title"], r.json()["location"]) == ("Puppets", "Library annex")


def test_promoting_one_background_occurrence_via_the_api(client, acacia):
    ev = new_event(
        client, acacia, recurrence_rule="FREQ=WEEKLY;COUNT=3", attendance_mode="background"
    )
    url = f"/api/events/{ev['id']}/occurrences/{iso(TUE[1])}"
    client.patch(url, json={"scope": "this", "attendance_mode": "committed"}, headers=acacia)
    modes = [o["attendance_mode"] for o in occurrences(client, acacia, *NOV)]
    assert modes == ["background", "committed", "background"]


def test_series_settings_cant_be_changed_for_one_occurrence(client, acacia, weekly):
    url = f"/api/events/{weekly['id']}/occurrences/{iso(TUE[1])}"
    r = client.patch(url, json={"scope": "this", "recurrence_rule": "FREQ=DAILY"}, headers=acacia)
    assert r.status_code == 422


def test_editing_a_time_the_series_never_hits_is_a_404(client, acacia, weekly):
    url = f"/api/events/{weekly['id']}/occurrences/{iso(chi(2026, 11, 18, 10))}"
    assert (
        client.patch(url, json={"scope": "this", "title": "x"}, headers=acacia).status_code == 404
    )


def test_deleting_one_occurrence_hides_only_that_one(client, acacia, weekly):
    url = f"/api/events/{weekly['id']}/occurrences/{iso(TUE[1])}"
    assert client.delete(url, params={"scope": "this"}, headers=acacia).status_code == 204
    assert local_starts(occurrences(client, acacia, *NOV)) == [TUE[0]] + TUE[2:]


# --- "following" ----------------------------------------------------------------


def test_edit_following_splits_the_series_and_both_halves_show(client, acacia, weekly):
    url = f"/api/events/{weekly['id']}/occurrences/{iso(TUE[2])}"
    r = client.patch(
        url, json={"scope": "following", "title": "Storytime (new room)"}, headers=acacia
    )
    assert r.status_code == 200 and r.json()["split_from"] == weekly["id"]
    occs = occurrences(client, acacia, *NOV)
    assert local_starts(occs) == TUE  # same five Tuesdays, nothing lost or doubled
    assert [o["title"] for o in occs] == ["Storytime"] * 2 + ["Storytime (new room)"] * 3


def test_edit_following_can_change_the_time_from_then_on(client, acacia, weekly):
    url = f"/api/events/{weekly['id']}/occurrences/{iso(TUE[2])}"
    client.patch(
        url,
        json={
            "scope": "following",
            "start_time": chi(2026, 12, 1, 15).isoformat(),
            "end_time": chi(2026, 12, 1, 16).isoformat(),
        },
        headers=acacia,
    )
    hours = [d.hour for d in local_starts(occurrences(client, acacia, *NOV))]
    assert hours == [10, 10, 15, 15, 15]


def test_edit_following_at_the_first_occurrence_edits_the_whole_series(client, acacia, weekly):
    url = f"/api/events/{weekly['id']}/occurrences/{iso(TUE[0])}"
    r = client.patch(url, json={"scope": "following", "title": "Music time"}, headers=acacia)
    assert r.json()["split_from"] is None and r.json()["event"]["id"] == weekly["id"]
    assert {o["title"] for o in occurrences(client, acacia, *NOV)} == {"Music time"}


def test_edit_following_carries_later_one_off_changes_when_timing_is_unchanged(
    client, acacia, weekly
):
    base = f"/api/events/{weekly['id']}/occurrences/"
    client.delete(base + iso(TUE[4]), params={"scope": "this"}, headers=acacia)
    client.patch(base + iso(TUE[2]), json={"scope": "following", "title": "New"}, headers=acacia)
    assert local_starts(occurrences(client, acacia, *NOV)) == TUE[:4]  # Dec 15 still cancelled


def test_edit_following_drops_later_one_off_changes_when_timing_changes(client, acacia, weekly):
    base = f"/api/events/{weekly['id']}/occurrences/"
    client.delete(base + iso(TUE[0]), params={"scope": "this"}, headers=acacia)  # before split
    client.delete(base + iso(TUE[4]), params={"scope": "this"}, headers=acacia)  # after split
    client.patch(
        base + iso(TUE[2]),
        json={
            "scope": "following",
            "start_time": chi(2026, 12, 1, 15).isoformat(),
            "end_time": chi(2026, 12, 1, 16).isoformat(),
        },
        headers=acacia,
    )
    starts = local_starts(occurrences(client, acacia, *NOV))
    # Nov 17 stays cancelled; Dec 15's cancellation was dropped with the retime.
    assert starts == [TUE[1], chi(2026, 12, 1, 15), chi(2026, 12, 8, 15), chi(2026, 12, 15, 15)]


def test_delete_following_ends_the_series_before_that_occurrence(client, acacia, weekly):
    url = f"/api/events/{weekly['id']}/occurrences/{iso(TUE[2])}"
    assert client.delete(url, params={"scope": "following"}, headers=acacia).status_code == 204
    assert local_starts(occurrences(client, acacia, *NOV)) == TUE[:2]


def test_delete_following_from_the_first_occurrence_deletes_the_series(client, acacia, weekly):
    url = f"/api/events/{weekly['id']}/occurrences/{iso(TUE[0])}"
    client.delete(url, params={"scope": "following"}, headers=acacia)
    assert client.get(f"/api/events/{weekly['id']}", headers=acacia).status_code == 404


# --- "all" ----------------------------------------------------------------------


def test_edit_all_without_timing_change_keeps_one_off_changes(client, db, acacia, weekly):
    base = f"/api/events/{weekly['id']}/occurrences/"
    client.delete(base + iso(TUE[1]), params={"scope": "this"}, headers=acacia)
    client.patch(f"/api/events/{weekly['id']}", json={"title": "Music"}, headers=acacia)
    assert len(occurrences(client, acacia, *NOV)) == 4


def test_edit_all_with_timing_change_drops_one_off_changes(client, db, acacia, weekly):
    base = f"/api/events/{weekly['id']}/occurrences/"
    client.delete(base + iso(TUE[1]), params={"scope": "this"}, headers=acacia)
    client.patch(
        f"/api/events/{weekly['id']}",
        json={
            "start_time": chi(2026, 11, 17, 9).isoformat(),
            "end_time": chi(2026, 11, 17, 10).isoformat(),
        },
        headers=acacia,
    )
    assert len(occurrences(client, acacia, *NOV)) == 5
    assert db.query(EventException).count() == 0


# --- one occurrence, for the event screen -------------------------------------


def test_one_occurrence_can_be_fetched_where_an_edit_moved_it(client, acacia, katie, weekly):
    url = f"/api/events/{weekly['id']}/occurrences/{iso(TUE[1])}"
    moved = {
        "scope": "this",
        "start_time": chi(2026, 11, 27, 9).isoformat(),
        "end_time": chi(2026, 11, 27, 10).isoformat(),
    }
    assert client.patch(url, json=moved, headers=acacia).status_code == 200
    r = client.get(url, headers=katie)
    assert r.status_code == 200, r.text
    occ = r.json()
    assert datetime.fromisoformat(occ["start"]).astimezone(CHI) == chi(2026, 11, 27, 9)
    assert occ["original_start"].startswith("2026-11-24T16:00:00")
    assert occ["display"]["editable"] is True  # Charlie's calendar


def test_a_one_off_event_is_its_own_single_occurrence(client, acacia):
    ev = new_event(client, acacia, calendar="acacia")
    r = client.get(
        f"/api/events/{ev['id']}/occurrences/{iso(chi(2026, 11, 17, 10))}", headers=acacia
    )
    assert r.status_code == 200 and r.json()["recurring"] is False


def test_a_deleted_or_nonexistent_occurrence_is_a_404(client, acacia, weekly):
    url = f"/api/events/{weekly['id']}/occurrences/{iso(TUE[2])}"
    client.delete(url, params={"scope": "this"}, headers=acacia)
    assert client.get(url, headers=acacia).status_code == 404
    off = f"/api/events/{weekly['id']}/occurrences/{iso(chi(2026, 11, 18, 10))}"
    assert client.get(off, headers=acacia).status_code == 404
