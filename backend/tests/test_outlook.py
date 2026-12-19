"""The Outlook mirror: reading Outlook's feed, and keeping cal's copy in step with it.

The fixture (fixtures/outlook_sample.ics) is made up, in the shape Acacia's real
feed has (HANDOFF.md, 2026-12-19): Windows zone names, a weekly series with a
cancelled date (EXDATE) and a moved occurrence (RECURRENCE-ID), an Eastern-time
call, an all-day event, and a weekly seminar that crosses the March DST change.
"""

from datetime import UTC, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy import func, select

from app import outlook
from app.models import Event, EventException, EventTag, Source, SyncStatus, Tag

FIXTURE = Path(__file__).parent / "fixtures" / "outlook_sample.ics"
CHI = ZoneInfo("America/Chicago")
DEPT = "040000008200E00074C5B7101A82E00800000000F0E1D2C3B4A5960100000000000000001000000011111111111111111111111111111111"  # noqa: E501
CALL = DEPT.replace("1111", "2222")


def chi(y, mo, d, h=0, mi=0):
    return datetime(y, mo, d, h, mi, tzinfo=CHI)


def feed(*replacements: tuple[str, str]) -> bytes:
    text = FIXTURE.read_text()
    for old, new in replacements:
        assert old in text, old
        text = text.replace(old, new)
    return text.encode()


def by_uid(parsed, uid):
    return next(e for e in parsed.events if e.uid == uid)


def mirror(db, data: bytes) -> outlook.Counts:
    counts = outlook.reconcile(db, outlook.parse(data))
    db.commit()
    return counts


def outlook_rows(db):
    return {
        e.external_uid: e for e in db.scalars(select(Event).where(Event.source == Source.outlook))
    }


# --- reading the feed (no database) -----------------------------------------


def test_windows_zone_names_become_iana_and_keep_their_wall_clock_time():
    call = by_uid(outlook.parse(feed()), CALL)
    assert call.timezone == "America/New_York"
    assert call.start == datetime(2027, 1, 12, 19, 0, tzinfo=UTC)  # 2pm Eastern


def test_all_day_events_run_from_local_midnight_to_local_midnight():
    closed = by_uid(outlook.parse(feed()), "fixture-campus-closed-0001")
    assert closed.all_day
    assert (closed.start, closed.end) == (chi(2027, 1, 18), chi(2027, 1, 19))


def test_a_series_keeps_its_rule_its_cancelled_dates_and_its_moved_occurrence():
    dept = by_uid(outlook.parse(feed()), DEPT)
    assert dept.rrule.startswith("FREQ=WEEKLY") and "UNTIL=20270331T150000Z" in dept.rrule
    assert dept.cancelled == [chi(2027, 1, 13, 9)]
    [moved] = dept.moved
    assert moved.original_start == chi(2027, 1, 20, 9)
    assert (moved.start, moved.end) == (chi(2027, 1, 20, 11), chi(2027, 1, 20, 12))
    assert moved.title == "Department meeting (moved)"


def test_an_unknown_time_zone_falls_back_to_the_feeds_own_offsets_with_a_warning():
    parsed = outlook.parse(
        feed(("TZID=Eastern Standard Time:20270112", "TZID=Nowhere Time:20270112"))
    )
    call = by_uid(parsed, CALL)
    assert call.timezone == "America/Chicago"
    assert call.start.tzinfo is not None  # still a real instant
    assert any("unknown time zone" in w for w in parsed.warnings)


@pytest.mark.parametrize("junk", [b"", b"<html>Sign in</html>", b"BEGIN:VCALENDAR\nBEGIN:VEVENT\n"])
def test_something_that_isnt_a_calendar_is_refused(junk):
    with pytest.raises(outlook.FeedError):
        outlook.parse(junk)


# --- mirroring into the database --------------------------------------------


def test_the_first_run_adds_every_event_to_acacias_calendar_as_a_plan_at_fyi(db):
    counts = mirror(db, feed())
    rows = outlook_rows(db)
    assert counts.added == 4 and len(rows) == 4
    for row in rows.values():
        assert row.calendar_id == "acacia" and row.created_by == 1
        assert (row.attendance_mode, row.salience) == ("committed", "fyi")


def test_running_again_on_the_same_feed_changes_nothing(db):
    mirror(db, feed())
    assert str(mirror(db, feed())) == "+0 ~0 -0"


def test_a_changed_event_is_updated_in_place(db):
    mirror(db, feed())
    before = outlook_rows(db)[CALL].id
    counts = mirror(db, feed(("T140000\nDTEND;TZID=Eastern", "T150000\nDTEND;TZID=Eastern")))
    assert str(counts) == "+0 ~1 -0"
    row = outlook_rows(db)[CALL]
    assert row.id == before and row.start_time == datetime(2027, 1, 12, 20, 0, tzinfo=UTC)


def test_an_event_that_leaves_the_feed_is_deleted_with_its_tags(db):
    mirror(db, feed())
    call = outlook_rows(db)[CALL]
    tag = Tag(user_id=2, name="Work", color="#000000")
    db.add(tag)
    db.flush()
    db.add(EventTag(user_id=2, event_id=call.id, tag_id=tag.id))
    db.commit()
    gone = feed((f"UID:{CALL}", "UID:someone-else"))
    counts = mirror(db, gone)
    assert (counts.added, counts.removed) == (1, 1)
    assert CALL not in outlook_rows(db)
    assert db.scalar(select(func.count()).select_from(EventTag)) == 0


def test_salience_attendance_and_tags_set_in_cal_survive_a_re_poll(db):
    mirror(db, feed())
    dept = outlook_rows(db)[DEPT]
    dept.salience, dept.attendance_mode = "important", "background"
    tag = Tag(user_id=1, name="Teaching", color="#000000")
    db.add(tag)
    db.flush()
    db.add(EventTag(user_id=1, event_id=dept.id, tag_id=tag.id))
    db.commit()
    mirror(db, feed(("LOCATION:Main Hall 101\nX", "LOCATION:Main Hall 202\nX")))
    dept = outlook_rows(db)[DEPT]
    assert dept.location == "Main Hall 202"
    assert (dept.salience, dept.attendance_mode) == ("important", "background")
    assert db.scalar(select(EventTag.tag_id).where(EventTag.event_id == dept.id)) == tag.id


def test_a_moved_occurrence_shows_at_its_new_time_and_a_cancelled_one_not_at_all(
    client, acacia, db
):
    mirror(db, feed())
    r = client.get(
        "/api/events",
        params={
            "start": "2027-01-01T00:00:00Z",
            "end": "2027-02-01T00:00:00Z",
            "calendar": "acacia",
        },
        headers=acacia,
    )
    dept = [o for o in r.json() if o["title"].startswith("Department meeting")]
    starts = [(o["start"], o["title"]) for o in dept]
    assert starts == [
        ("2027-01-06T15:00:00Z", "Department meeting"),
        ("2027-01-20T17:00:00Z", "Department meeting (moved)"),  # 11am, not 9am
        ("2027-01-27T15:00:00Z", "Department meeting"),
    ]  # Jan 13 was cancelled
    assert all(o["display"]["source_badge"] and not o["display"]["editable"] for o in dept)


def test_a_weekly_seminar_stays_at_3pm_across_the_dst_change(client, acacia, db):
    mirror(db, feed())
    r = client.get(
        "/api/events",
        params={"start": "2027-03-01T00:00:00Z", "end": "2027-04-01T00:00:00Z"},
        headers=acacia,
    )
    seminar = [o["start"] for o in r.json() if o["title"] == "Seminar"]
    assert seminar == [
        "2027-03-04T21:00:00Z",  # 3pm CST
        "2027-03-11T21:00:00Z",
        "2027-03-18T20:00:00Z",  # 3pm CDT
        "2027-03-25T20:00:00Z",
    ]


def test_moving_the_moved_occurrence_again_updates_its_exception(db):
    mirror(db, feed())
    counts = mirror(
        db, feed(("20270120T110000", "20270120T130000"), ("20270120T120000", "20270120T140000"))
    )
    assert str(counts) == "+0 ~1 -0"
    dept = outlook_rows(db)[DEPT]
    moved = db.scalars(
        select(EventException).where(
            EventException.event_id == dept.id, EventException.is_cancelled.is_(False)
        )
    ).one()
    assert moved.start_time == chi(2027, 1, 20, 13)


# --- a whole run, and its safety --------------------------------------------


def test_a_successful_run_records_when_it_happened(db, tmp_path):
    path = tmp_path / "feed.ics"
    path.write_bytes(feed())
    outlook.sync(db, str(path))
    status = db.get(SyncStatus, "outlook")
    assert status.last_success_at == status.last_attempt_at
    assert (status.last_error, status.event_count) == (None, 4)


@pytest.mark.parametrize(
    "content", [None, b"<html>Sign in</html>", b"BEGIN:VCALENDAR\nVERSION:2.0\nEND:VCALENDAR\n"]
)
def test_a_failed_fetch_or_an_empty_feed_changes_nothing_and_records_the_error(
    db, tmp_path, content
):
    path = tmp_path / "feed.ics"
    path.write_bytes(feed())
    outlook.sync(db, str(path))
    if content is None:
        path.unlink()  # the fetch itself fails
    else:
        path.write_bytes(content)
    with pytest.raises(outlook.FeedError):
        outlook.sync(db, str(path))
    assert len(outlook_rows(db)) == 4
    status = db.get(SyncStatus, "outlook")
    assert status.last_error and status.last_attempt_at > status.last_success_at


def test_the_feed_url_never_appears_in_a_recorded_error(db, tmp_path):
    secret = str(tmp_path / "secret-token" / "calendar.ics")  # FileNotFoundError quotes it
    with pytest.raises(outlook.FeedError) as e:
        outlook.sync(db, secret)
    assert "secret-token" not in str(e.value)
    assert "secret-token" not in db.get(SyncStatus, "outlook").last_error


# --- Step 2: setting how a mirrored event shows, and the status line ---------


def test_acacia_can_set_salience_and_attendance_on_her_outlook_event_and_it_survives_a_re_poll(
    client, acacia, db
):
    mirror(db, feed())
    dept = outlook_rows(db)[DEPT]
    r = client.patch(
        f"/api/events/{dept.id}/mirrored",
        json={"salience": "important", "attendance_mode": "background"},
        headers=acacia,
    )
    assert r.status_code == 200, r.text
    assert (r.json()["salience"], r.json()["attendance_mode"]) == ("important", "background")
    mirror(db, feed(("SUMMARY:Department meeting\n", "SUMMARY:Department meeting, renamed\n")))
    r = client.get(f"/api/events/{dept.id}", headers=acacia).json()
    assert r["title"] == "Department meeting, renamed"
    assert (r["salience"], r["attendance_mode"]) == ("important", "background")


def test_only_acacia_may_adjust_her_outlook_events(client, acacia, katie, db):
    mirror(db, feed())
    dept = outlook_rows(db)[DEPT]
    r = client.patch(
        f"/api/events/{dept.id}/mirrored", json={"salience": "important"}, headers=katie
    )
    assert r.status_code == 403
    assert client.get(f"/api/events/{dept.id}", headers=acacia).json()["adjustable"] is True
    assert client.get(f"/api/events/{dept.id}", headers=katie).json()["adjustable"] is False


def test_an_outlook_events_facts_stay_read_only(client, acacia, db):
    mirror(db, feed())
    dept = outlook_rows(db)[DEPT]
    r = client.patch(f"/api/events/{dept.id}/mirrored", json={"title": "Nope"}, headers=acacia)
    assert r.status_code == 422
    r = client.patch(f"/api/events/{dept.id}", json={"salience": "important"}, headers=acacia)
    assert r.status_code == 403
    assert client.get(f"/api/events/{dept.id}", headers=acacia).json()["adjustable"] is True


def test_the_mirrored_endpoint_refuses_cals_own_events(client, acacia):
    body = {
        "calendar_id": "acacia",
        "title": "Dentist",
        "start_time": chi(2027, 1, 5, 9).isoformat(),
        "end_time": chi(2027, 1, 5, 10).isoformat(),
    }
    ev = client.post("/api/events", json=body, headers=acacia).json()
    assert ev["adjustable"] is False
    r = client.patch(
        f"/api/events/{ev['id']}/mirrored", json={"salience": "important"}, headers=acacia
    )
    assert r.status_code == 422  # the app's "bad request" (routes/events.py, _bad)


def test_the_status_is_empty_before_the_mirror_has_ever_run(client, katie):
    assert client.get("/api/outlook/status", headers=katie).json() == {
        "last_attempt_at": None,
        "last_success_at": None,
        "last_error": None,
        "event_count": None,
        "stale": False,
    }


def test_the_status_is_stale_once_the_last_success_is_over_30_minutes_old(
    client, katie, db, tmp_path
):
    path = tmp_path / "feed.ics"
    path.write_bytes(feed())
    outlook.sync(db, str(path))
    status = client.get("/api/outlook/status", headers=katie).json()
    assert (status["stale"], status["event_count"]) == (False, 4)
    row = db.get(SyncStatus, "outlook")
    row.last_success_at = datetime.now(UTC) - timedelta(minutes=31)
    db.commit()
    assert client.get("/api/outlook/status", headers=katie).json()["stale"] is True
