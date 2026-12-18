"""Private tags, per-viewer calendar colors, and the display block (Step 4).

The rule under test (DESIGN.md): event facts are shared, presentation is
private. Your partner never sees your tag names, tag colors, which events
you've tagged, or your calendar colors, through any endpoint.
"""

import pytest

from app.models import Event, EventTag
from tests.test_events_api import NOV, chi, iso, new_event, occurrences

SECRET_NAME = "Acacia's Secret Bucket"
SECRET_TAG_COLOR = "#123456"
SECRET_CAL_COLOR = "#654321"


def make_tag(client, who, name="Work", color="#336699", **kw):
    r = client.post("/api/tags", json={"name": name, "color": color, **kw}, headers=who)
    assert r.status_code == 201, r.text
    return r.json()


def file_under(client, who, event_id, tag_id):
    return client.put(f"/api/events/{event_id}/tag", json={"tag_id": tag_id}, headers=who)


def mirrored(db, **kw):
    ev = Event(
        calendar_id="acacia",
        created_by=1,
        title="Committee",
        start_time=chi(2026, 11, 18, 13),
        end_time=chi(2026, 11, 18, 14),
        all_day=False,
        timezone="America/Chicago",
        attendance_mode="committed",
        salience="fyi",
        reminder_minutes=[],
        source="outlook",
        external_uid="abc@outlook",
        **kw,
    )
    db.add(ev)
    db.commit()
    return ev


def by_title(occs):
    return {o["title"]: o for o in occs}


# --- privacy ------------------------------------------------------------------


@pytest.fixture
def acacias_private_setup(client, acacia, katie):
    """Acacia tags events on all three calendars and recolors Charlie's."""
    tag = make_tag(client, acacia, name=SECRET_NAME, color=SECRET_TAG_COLOR)
    hers = new_event(client, acacia, calendar="acacia", title="Hers")
    katies = new_event(client, katie, calendar="katie", title="Katie's")
    charlies = new_event(
        client, acacia, calendar="charlie", title="Charlie's", recurrence_rule="FREQ=WEEKLY;COUNT=3"
    )
    for ev in (hers, katies, charlies):
        assert file_under(client, acacia, ev["id"], tag["id"]).status_code == 200
    r = client.put("/api/me/calendar-colors", json={"charlie": SECRET_CAL_COLOR}, headers=acacia)
    assert r.status_code == 200
    return tag, [hers, katies, charlies]


def test_your_partner_never_sees_your_tags_or_colors_through_any_endpoint(
    client, katie, acacias_private_setup
):
    tag, events = acacias_private_setup
    responses = [
        client.get("/api/events", params={"start": iso(NOV[0]), "end": iso(NOV[1])}, headers=katie),
        client.get("/api/tags", headers=katie),
        client.get("/api/me/calendar-colors", headers=katie),
        client.get("/api/calendars", headers=katie),
        client.get("/api/me", headers=katie),
        *(client.get(f"/api/events/{ev['id']}", headers=katie) for ev in events),
    ]
    for r in responses:
        assert r.status_code == 200, r.text
        text = r.text.lower()
        for secret in (SECRET_NAME.lower(), SECRET_TAG_COLOR.lower(), SECRET_CAL_COLOR.lower()):
            assert secret not in text, f"{secret!r} leaked in {r.request.url}"
    occs = responses[0].json()
    assert len(occs) == 5
    assert all(o["display"]["tag_id"] is None for o in occs)
    assert all(r.json()["tag_id"] is None for r in responses[5:])
    assert responses[1].json() == []


def test_you_still_see_your_own_tags_where_your_partner_sees_none(
    client, acacia, acacias_private_setup
):
    tag, events = acacias_private_setup
    occs = occurrences(client, acacia, *NOV)
    assert {o["display"]["tag_id"] for o in occs} == {tag["id"]}
    assert {o["display"]["color"] for o in occs} == {SECRET_TAG_COLOR}
    assert (
        client.get(f"/api/events/{events[1]['id']}", headers=acacia).json()["tag_id"] == tag["id"]
    )


def test_your_partners_tags_look_like_tags_that_dont_exist(client, acacia, katie):
    tag = make_tag(client, acacia)
    ev = new_event(client, katie, calendar="charlie")
    assert (
        client.patch(f"/api/tags/{tag['id']}", json={"name": "x"}, headers=katie).status_code == 404
    )
    assert client.delete(f"/api/tags/{tag['id']}", headers=katie).status_code == 404
    assert file_under(client, katie, ev["id"], tag["id"]).status_code == 404
    assert file_under(client, katie, ev["id"], 99999).status_code == 404
    assert client.get("/api/tags", headers=acacia).json() == [tag]


def test_the_database_refuses_filing_an_event_under_someone_elses_tag(client, db, acacia, katie):
    tag = make_tag(client, acacia)
    ev = new_event(client, katie, calendar="charlie")
    db.add(EventTag(user_id=2, event_id=ev["id"], tag_id=tag["id"]))
    with pytest.raises(Exception, match="foreign key"):
        db.commit()
    db.rollback()


def test_calendar_colors_are_your_own(client, acacia, katie):
    before = client.get("/api/me/calendar-colors", headers=katie).json()
    r = client.put("/api/me/calendar-colors", json={"charlie": "#111111"}, headers=acacia)
    assert r.json()["charlie"] == "#111111"
    assert client.get("/api/me/calendar-colors", headers=katie).json() == before
    ev = new_event(client, acacia, calendar="charlie")
    [mine] = occurrences(client, acacia, *NOV)
    [hers] = occurrences(client, katie, *NOV)
    assert mine["event_id"] == hers["event_id"] == ev["id"]
    assert mine["display"]["color"] == "#111111"
    assert hers["display"]["color"] == before["charlie"]


def test_calendar_colors_must_be_real_calendars_and_hex_colors(client, acacia):
    assert (
        client.put("/api/me/calendar-colors", json={"dog": "#111111"}, headers=acacia).status_code
        == 422
    )
    assert (
        client.put("/api/me/calendar-colors", json={"charlie": "red"}, headers=acacia).status_code
        == 422
    )


# --- one bucket per event -----------------------------------------------------


def test_you_can_tag_any_event_you_can_see_including_your_partners_and_outlooks(
    client, db, acacia, katie
):
    tag = make_tag(client, katie, color="#AA5500")
    hers = new_event(client, acacia, calendar="acacia", title="Acacia's")
    outlook = mirrored(db)
    assert file_under(client, katie, hers["id"], tag["id"]).status_code == 200
    assert file_under(client, katie, str(outlook.id), tag["id"]).status_code == 200
    seen = by_title(occurrences(client, katie, *NOV))
    assert seen["Acacia's"]["display"]["color"] == "#AA5500"
    assert seen["Committee"]["display"]["color"] == "#AA5500"
    assert all(o["display"]["tag_id"] is None for o in occurrences(client, acacia, *NOV))


def test_an_event_is_in_at_most_one_of_your_tags(client, db, acacia):
    work, home = make_tag(client, acacia, name="Work"), make_tag(client, acacia, name="Home")
    ev = new_event(client, acacia)
    file_under(client, acacia, ev["id"], work["id"])
    r = file_under(client, acacia, ev["id"], home["id"])
    assert r.json() == {"event_id": ev["id"], "tag_id": home["id"]}
    assert db.query(EventTag).filter_by(user_id=1).count() == 1
    [occ] = occurrences(client, acacia, *NOV)
    assert occ["display"]["tag_id"] == home["id"]


def test_untagging_returns_the_event_to_its_calendar_color(client, acacia):
    tag = make_tag(client, acacia, color="#000000")
    ev = new_event(client, acacia)
    file_under(client, acacia, ev["id"], tag["id"])
    assert file_under(client, acacia, ev["id"], None).json()["tag_id"] is None
    [occ] = occurrences(client, acacia, *NOV)
    colors = client.get("/api/me/calendar-colors", headers=acacia).json()
    assert occ["display"] == occ["display"] | {"tag_id": None, "color": colors["charlie"]}


def test_deleting_a_tag_unfiles_its_events_but_keeps_the_events(client, acacia):
    tag = make_tag(client, acacia)
    ev = new_event(client, acacia)
    file_under(client, acacia, ev["id"], tag["id"])
    assert client.delete(f"/api/tags/{tag['id']}", headers=acacia).status_code == 204
    [occ] = occurrences(client, acacia, *NOV)
    assert occ["event_id"] == ev["id"] and occ["display"]["tag_id"] is None


def test_tag_names_are_unique_per_person_ignoring_case(client, acacia, katie):
    make_tag(client, acacia, name="Work")
    r = client.post("/api/tags", json={"name": " work ", "color": "#111111"}, headers=acacia)
    assert r.status_code == 409
    make_tag(client, katie, name="Work")
    other = make_tag(client, acacia, name="Home")
    assert (
        client.patch(f"/api/tags/{other['id']}", json={"name": "WORK"}, headers=acacia).status_code
        == 409
    )


def test_tags_list_in_your_order(client, acacia):
    make_tag(client, acacia, name="B", sort_order=2)
    make_tag(client, acacia, name="A", sort_order=2)
    make_tag(client, acacia, name="C", sort_order=1)
    assert [t["name"] for t in client.get("/api/tags", headers=acacia).json()] == ["C", "A", "B"]


# --- tags and recurrence ------------------------------------------------------


def test_a_tag_covers_every_occurrence_including_edited_ones(client, acacia):
    tag = make_tag(client, acacia)
    ev = new_event(client, acacia, recurrence_rule="FREQ=WEEKLY;COUNT=5")
    file_under(client, acacia, ev["id"], tag["id"])
    client.patch(
        f"/api/events/{ev['id']}/occurrences/{iso(chi(2026, 11, 24, 10))}",
        json={"scope": "this", "title": "Moved", "start_time": chi(2026, 11, 25, 10).isoformat()},
        headers=acacia,
    )
    occs = occurrences(client, acacia, *NOV)
    assert len(occs) == 5
    assert {o["display"]["tag_id"] for o in occs} == {tag["id"]}


def test_splitting_a_series_keeps_both_peoples_tags_on_both_halves(client, acacia, katie):
    a_tag, k_tag = make_tag(client, acacia), make_tag(client, katie)
    ev = new_event(client, acacia, recurrence_rule="FREQ=WEEKLY;COUNT=5")
    file_under(client, acacia, ev["id"], a_tag["id"])
    file_under(client, katie, ev["id"], k_tag["id"])
    r = client.patch(
        f"/api/events/{ev['id']}/occurrences/{iso(chi(2026, 12, 8, 10))}",
        json={"scope": "following", "title": "New room"},
        headers=katie,
    )
    assert r.status_code == 200, r.text
    assert r.json()["event"]["tag_id"] == k_tag["id"]
    for who, tag in ((acacia, a_tag), (katie, k_tag)):
        occs = occurrences(client, who, *NOV)
        assert len({o["event_id"] for o in occs}) == 2
        assert {o["display"]["tag_id"] for o in occs} == {tag["id"]}


# --- display rules ------------------------------------------------------------


def test_your_own_events_are_drawn_in_full_whatever_their_salience(client, acacia):
    new_event(client, acacia, calendar="acacia", title="FYI", salience="fyi")
    new_event(client, acacia, calendar="acacia", title="Important", salience="important")
    assert {o["display"]["treatment"] for o in occurrences(client, acacia, *NOV)} == {"full"}


def test_your_partners_events_are_drawn_by_their_salience(client, acacia, katie):
    for tier in ("fyi", "important"):
        new_event(client, acacia, calendar="acacia", title=tier, salience=tier)
    seen = by_title(occurrences(client, katie, *NOV))
    assert {t: o["display"]["treatment"] for t, o in seen.items()} == {
        "fyi": "fyi",
        "important": "important",
    }


def test_salience_aware_no_longer_exists(client, acacia):
    r = client.post(
        "/api/events",
        json={
            "calendar_id": "acacia",
            "title": "Old level",
            "start_time": chi(2026, 11, 17, 10).isoformat(),
            "end_time": chi(2026, 11, 17, 11).isoformat(),
            "salience": "aware",
        },
        headers=acacia,
    )
    assert r.status_code == 422


def test_a_new_event_is_fyi_unless_you_say_otherwise(client, acacia, katie):
    ev = new_event(client, acacia, calendar="acacia")
    assert ev["salience"] == "fyi"
    assert occurrences(client, katie, *NOV)[0]["display"]["treatment"] == "fyi"


# --- who's taking Charlie -----------------------------------------------------


def test_a_new_charlie_event_is_undecided_and_shows_as_undecided_to_both(client, acacia, katie):
    ev = new_event(client, acacia, calendar="charlie")
    assert ev["takers"] == []
    for who in (acacia, katie):
        assert occurrences(client, who, *NOV)[0]["display"]["treatment"] == "undecided"


@pytest.mark.parametrize(
    "takers, acacia_sees, katie_sees",
    [
        ([1], "full", "fyi"),
        ([2], "fyi", "full"),
        ([1, 2], "full", "full"),
        ([], "undecided", "undecided"),
    ],
    ids=["acacia-taking-her", "katie-taking-her", "both", "nobody-yet"],
)
def test_charlies_events_look_full_to_whoever_is_taking_her_and_faded_to_the_other(
    client, acacia, katie, takers, acacia_sees, katie_sees
):
    new_event(client, katie, calendar="charlie", takers=takers, salience="important")
    assert occurrences(client, acacia, *NOV)[0]["display"]["treatment"] == acacia_sees
    assert occurrences(client, katie, *NOV)[0]["display"]["treatment"] == katie_sees


def test_takers_must_be_people_in_the_household(client, acacia):
    r = client.post(
        "/api/events",
        json={
            "calendar_id": "charlie",
            "title": "Swim",
            "start_time": chi(2026, 11, 17, 10).isoformat(),
            "end_time": chi(2026, 11, 17, 11).isoformat(),
            "takers": [1, 99],
        },
        headers=acacia,
    )
    assert r.status_code == 422


def test_takers_are_stored_without_repeats_in_id_order(client, acacia):
    assert new_event(client, acacia, calendar="charlie", takers=[2, 1, 2])["takers"] == [1, 2]


def test_who_is_taking_charlie_can_differ_for_one_occurrence(client, acacia, katie):
    """Alternating weeks of swim lessons."""
    ev = new_event(client, acacia, takers=[1], recurrence_rule="FREQ=WEEKLY;COUNT=3")
    r = client.patch(
        f"/api/events/{ev['id']}/occurrences/{iso(chi(2026, 11, 24, 10))}",
        json={"scope": "this", "takers": [2]},
        headers=acacia,
    )
    assert r.status_code == 200, r.text
    occs = occurrences(client, acacia, *NOV)
    assert [o["takers"] for o in occs] == [[1], [2], [1]]
    assert [o["display"]["treatment"] for o in occs] == ["full", "fyi", "full"]
    assert [o["display"]["treatment"] for o in occurrences(client, katie, *NOV)] == [
        "fyi",
        "full",
        "fyi",
    ]


def test_one_occurrence_can_be_set_back_to_nobody_taking_her(client, acacia):
    ev = new_event(client, acacia, takers=[1, 2], recurrence_rule="FREQ=WEEKLY;COUNT=2")
    client.patch(
        f"/api/events/{ev['id']}/occurrences/{iso(chi(2026, 11, 24, 10))}",
        json={"scope": "this", "takers": []},
        headers=acacia,
    )
    assert [o["display"]["treatment"] for o in occurrences(client, acacia, *NOV)] == [
        "full",
        "undecided",
    ]


def test_this_and_following_carries_who_is_taking_her_into_the_new_series(client, acacia):
    ev = new_event(client, acacia, takers=[2], recurrence_rule="FREQ=WEEKLY;COUNT=3")
    r = client.patch(
        f"/api/events/{ev['id']}/occurrences/{iso(chi(2026, 11, 24, 10))}",
        json={"scope": "following", "title": "Swim (new pool)"},
        headers=acacia,
    )
    assert r.status_code == 200, r.text
    assert [o["takers"] for o in occurrences(client, acacia, *NOV)] == [[2], [2], [2]]


def test_who_is_taking_her_is_dropped_when_an_event_leaves_charlies_calendar(client, acacia):
    ev = new_event(client, acacia, takers=[1], recurrence_rule="FREQ=WEEKLY;COUNT=2")
    client.patch(
        f"/api/events/{ev['id']}/occurrences/{iso(chi(2026, 11, 24, 10))}",
        json={"scope": "this", "takers": [2]},
        headers=acacia,
    )
    moved = client.patch(f"/api/events/{ev['id']}", json={"calendar_id": "acacia"}, headers=acacia)
    assert moved.json()["takers"] == []
    back = client.patch(f"/api/events/{ev['id']}", json={"calendar_id": "charlie"}, headers=acacia)
    assert back.json()["takers"] == []
    assert [o["takers"] for o in occurrences(client, acacia, *NOV)] == [[], []]


def test_takers_are_ignored_on_your_own_calendar(client, acacia):
    assert new_event(client, acacia, calendar="acacia", takers=[2])["takers"] == []


def test_one_occurrence_can_matter_more_to_your_partner_than_the_rest(client, acacia, katie):
    ev = new_event(
        client, acacia, calendar="acacia", salience="fyi", recurrence_rule="FREQ=WEEKLY;COUNT=3"
    )
    client.patch(
        f"/api/events/{ev['id']}/occurrences/{iso(chi(2026, 11, 24, 10))}",
        json={"scope": "this", "salience": "important"},
        headers=acacia,
    )
    seen = [o["display"]["treatment"] for o in occurrences(client, katie, *NOV)]
    assert seen == ["fyi", "important", "fyi"]


def test_background_events_are_dashed_until_one_is_promoted(client, acacia):
    ev = new_event(
        client, acacia, attendance_mode="background", recurrence_rule="FREQ=WEEKLY;COUNT=3"
    )
    client.patch(
        f"/api/events/{ev['id']}/occurrences/{iso(chi(2026, 11, 24, 10))}",
        json={"scope": "this", "attendance_mode": "committed"},
        headers=acacia,
    )
    assert [o["display"]["dashed"] for o in occurrences(client, acacia, *NOV)] == [
        True,
        False,
        True,
    ]


def test_editable_says_exactly_what_you_may_edit(client, db, acacia, katie):
    new_event(client, acacia, calendar="acacia", title="Acacia's")
    new_event(client, katie, calendar="katie", title="Katie's")
    new_event(client, acacia, calendar="charlie", title="Charlie's")
    outlook = mirrored(db)
    seen = by_title(occurrences(client, katie, *NOV))
    assert {t: o["display"]["editable"] for t, o in seen.items()} == {
        "Acacia's": False,
        "Katie's": True,
        "Charlie's": True,
        "Committee": False,
    }
    for title, occ in seen.items():
        got = client.get(f"/api/events/{occ['event_id']}", headers=katie).json()
        assert got["editable"] == occ["display"]["editable"], title
    assert client.get(f"/api/events/{outlook.id}", headers=acacia).json()["editable"] is False


def test_only_outlook_events_carry_a_source_badge(client, db, acacia):
    new_event(client, acacia, calendar="acacia", title="Made here")
    mirrored(db)
    seen = by_title(occurrences(client, acacia, *NOV))
    assert seen["Made here"]["display"]["source_badge"] is False
    assert seen["Committee"]["display"]["source_badge"] is True


# --- one-occurrence edits are validated as a whole ----------------------------


def test_one_occurrence_cannot_become_all_day_at_ten_am(client, acacia):
    ev = new_event(client, acacia, recurrence_rule="FREQ=WEEKLY;COUNT=3")
    r = client.patch(
        f"/api/events/{ev['id']}/occurrences/{iso(chi(2026, 11, 24, 10))}",
        json={"scope": "this", "all_day": True},
        headers=acacia,
    )
    assert r.status_code == 422
    assert all(
        not o["all_day"] and not o["is_exception"] for o in occurrences(client, acacia, *NOV)
    )


def test_one_occurrence_can_become_all_day_with_midnight_times(client, acacia):
    ev = new_event(client, acacia, recurrence_rule="FREQ=WEEKLY;COUNT=3")
    r = client.patch(
        f"/api/events/{ev['id']}/occurrences/{iso(chi(2026, 11, 24, 10))}",
        json={
            "scope": "this",
            "all_day": True,
            "start_time": chi(2026, 11, 24).isoformat(),
            "end_time": chi(2026, 11, 25).isoformat(),
        },
        headers=acacia,
    )
    assert r.status_code == 200, r.text
    assert r.json()["all_day"] is True


def test_editing_a_deleted_occurrence_is_a_404(client, acacia):
    ev = new_event(client, acacia, recurrence_rule="FREQ=WEEKLY;COUNT=3")
    path = f"/api/events/{ev['id']}/occurrences/{iso(chi(2026, 11, 24, 10))}"
    assert client.delete(path, params={"scope": "this"}, headers=acacia).status_code == 204
    r = client.patch(path, json={"scope": "this", "title": "back?"}, headers=acacia)
    assert r.status_code == 404
