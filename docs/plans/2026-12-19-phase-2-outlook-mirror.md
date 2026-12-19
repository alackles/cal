# Plan: Phase 2, the Outlook mirror (read-only)

*Approved by Acacia 2026-12-19 (DECISIONS.md rows of that date). Not edited after approval; divergences go in DECISIONS.md.*

## Why

Acacia's work Outlook calendar should show up inside cal, so both of us see work and home in one place. It's read-only: Outlook stays the source of truth for work events. "Send to work calendar" (the other direction) was planned here and then moved to Phase 7 with the email setup (DECISIONS, 2026-12-19).

## What Step 0 found (done 2026-12-19)

- The published feed is fresh: a new event appeared within ~1 minute, a move and a delete within 30 seconds.
- No Last-Modified, ETag, or Cache-Control, and the bytes change on every fetch (regenerated per request). So every poll downloads the whole feed (~450 KB), and changes are found by comparing events by UID.
- Shape: Windows zone names in TZID (with VTIMEZONE blocks); all-day events as `VALUE=DATE` with `X-MICROSOFT-CDO-ALLDAYEVENT:TRUE`; RRULEs all end with UNTIL (no COUNT); moved occurrences as separate VEVENTs with RECURRENCE-ID, always alongside their master; cancelled dates as EXDATE; every event `CLASS:PUBLIC`, `STATUS:CONFIRMED`; no ORGANIZER or ATTENDEE. Busy status is in `X-MICROSOFT-CDO-BUSYSTATUS` (BUSY / TENTATIVE / FREE). It spans about a year back to about five months ahead.

## Decisions (Acacia's)

1. **Poll every 5 minutes.**
2. **Every mirrored event comes in as a Plan** (committed), and salience at the usual default (FYI). Acacia changes either in cal; her changes survive re-polls. Whole series only, no per-occurrence overrides (earlier rows).
3. **"Last updated"**: always shown in Settings; on the calendar, a small warning line only when the mirror is more than 30 minutes behind.
4. **Dev never holds real data**, so dev mirrors a made-up feed. Acacia checks the screens on dev as usual, and the real-data parts (her actual work events) on production. A Phase 2 exception to "features go live only after a check on dev".

## Steps (each ends with a check by Acacia)

**Step 1: the mirror job.**
- `backend/app/outlook.py`: fetch, parse (the `icalendar` library), and reconcile against `events` where `source=outlook`, keyed by `external_uid`. New UIDs are added to Acacia's calendar (`created_by` = Acacia); changed ones are updated; UIDs no longer in the feed are deleted (tags cascade).
- Only facts are written: title, description, location, start, end, all-day, timezone, RRULE. `salience` and `attendance_mode` are set on insert only, never overwritten.
- Windows zone names map to IANA through a CLDR table (`icalendar` ships one; check at build time). Unknown zone names fall back to the VTIMEZONE's offsets, or Chicago, and are logged.
- RECURRENCE-ID VEVENTs become `event_exceptions` overrides keyed by the original start; EXDATEs become cancelled exceptions. Exceptions on mirrored events are rebuilt from the feed each poll.
- **Safety:** a fetch that fails, isn't a VCALENDAR, or has zero events changes nothing and is recorded as an error, so a bad response can't empty the calendar.
- A one-row `sync_status` table (last attempt, last success, last error, event count). Alembic migration.
- Runs as `python -m app.outlook` from a user timer (`deploy/cal-outlook.timer`, every 5 minutes), production only. Dev runs it by hand against a made-up feed (`OUTLOOK_ICS_URL` pointing at a fixture file).
- The real link moves from the dev `.env` to production's `~/srv/cal/.env` (without printing it); dev's `.env` gets the fixture path. The throwaway poller in `~/.cache/cal-check/outlook/` follows it.
- Tests (Outlook round-trips are in the "real tests" list): made-up fixture feeds shaped like the real one. Insert, update, delete-by-absence; Windows zones; all-day; a moved occurrence; an EXDATE; salience and attendance surviving a re-poll; tags surviving a re-poll; a bad fetch changing nothing.
- **Check:** on dev, the made-up Outlook events appear with the Outlook badge, correctly timed, and a re-poll changes nothing.

**Step 2: setting salience and attendance on mirrored events, and "last updated".**
- `permissions.py`: mirrored events stay read-only, except that their calendar's owner (Acacia) may set `salience` and `attendance_mode`, for the whole series only.
- The details view and edit form: on an Outlook event, only those two controls are live; the rest shows as read-only facts, with a line saying it comes from Outlook.
- `GET /api/outlook/status` for the Settings line and the stale warning (more than 30 minutes since the last success).
- Browser checks for the read-only form, the two live controls, and the stale line.
- **Check:** on dev, Acacia sets one made-up Outlook event Important and Maybe, and it sticks after a re-poll.

**Step 3: release.**
- `deploy/release.sh`, then link and enable `cal-outlook.timer` on production. The first real poll fills her calendar with her work events.
- **Check:** on production, her real work events show, with the right times; she spot-checks a recurring one with a moved occurrence and an all-day one.

## Not in this phase

- "Send to work calendar" (Phase 7, with the email setup). When it comes, the mirror must skip cal's own invites (DECISIONS, 2026-12-19).
- Trimming Teams boilerplate from descriptions. Revisit if it's noisy.
