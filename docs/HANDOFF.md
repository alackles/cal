# Handoff

*Rewritten at each stopping point, not appended (see CLAUDE.md). Last rewritten 2026-12-17. The November narrative is in git history: `git log -p docs/HANDOFF.md`.*

## Where things stand

Phase 1, Steps 0–3 built and checked. The dev stack runs on church:

- Postgres is migrated and seeded with both real logins, and all 65 tests pass.
- The dev API runs as user service `cal-dev`, live on the tailnet as `svc:cal-dev`.
- The Docker files are gone.

The project moved this month from the machine it was started on to `church`, the household's Arch server, under the `hub` account in `~/apps/cal`. Production is now planned for church too, as a tailnet-only Tailscale Service (DECISIONS.md, 2026-12-15). The hub-level `~/apps/CLAUDE.md` covers the box: no sudo for `hub`, the tailscale operator rules and guard hook, the serve snapshot habit, and the URL registry. Read it before any tailscale or systemd work.

The 2026-12-15 session also reorganized the docs: DESIGN.md is new, this file is now rewritten each session, and DECISIONS.md and SPEC.md are no longer loaded automatically.

## Step 3 check: done by Claude (2026-12-17)

Acacia asked Claude to run the `/docs` walkthrough instead of doing it herself. She'll look once the app is "visible and usable as an actual calendar" and report the human-side issues then. How that changes the per-step checks is waiting on her answer; don't log it as a decision until she's confirmed the reading.

The check ran 43 calls against `127.0.0.1:8000`, with tokens minted from the app's own secret for users 1 and 2 (never printed). It covered auth, the HUMAN.md walkthrough, permissions, the DST crossing, all-day events, deletes, and validation. All passed, and the test events were deleted afterward. Findings:

- **Known gap, confirmed live.** A scope "this" edit with `all_day: true` on a timed occurrence is accepted. You get an "all-day" occurrence starting at 10:00. Fix it in Step 4.
- **Open judgment call.** Either user can move a Charlie event onto their own calendar, and the partner then loses edit rights to it (403). Moving the other way (own → Charlie's) shares it. Is "un-sharing" by moving intended? Ask Acacia when it's natural.
- **Minor.** An unknown `calendar_id` gets 403 "You can't add events to that calendar" rather than 404/422. An unencoded `+` in a query time gives Pydantic's opaque "unexpected extra characters". Clients will encode; not worth fixing unless it bites.
- **Not checked from here.** Church can't reach its own Service URL, so nobody has loaded `https://cal-dev.<tailnet>.ts.net/docs` from another device yet. The serve status and service-host state both look right.

## Next actions, in order

1. **Step 4:** tags, calendar colors, `display.py`, privacy tests (including a split of a series both users tagged). Fold in the all-day validation fix. The plan's Step 4 check ("Acacia tags as herself in `/docs`, then logs in as Katie") is presumably Claude's now too. Confirm with her (see above).

## Gotchas that are still live

- **Git authorship.** `GIT_AUTHOR_NAME`/`EMAIL` are set to Claude in `~/.claude/settings.json`, which is right for your commits. To commit something Acacia wrote, use `env -u GIT_AUTHOR_NAME -u GIT_AUTHOR_EMAIL git commit ...`.
- **Public repo.** Write tailnet URLs as `<tailnet>.ts.net` in anything committed here.
- **Toolchain on church.** Python 3.14 and Postgres 18.7, with all 65 tests passing. Node 26 should be fine for Expo; check at Step 5. uv. No Docker.
- **The database.**
  - The service is `systemctl --user {status,restart} postgres`, unit at `~/apps/systemd/postgres.service`, data in `~/.local/share/postgres`.
  - Superuser access: `psql -h "$XDG_RUNTIME_DIR/postgres" -d cal`. That's peer auth as `hub`, so no password needed.
  - The app connects over TCP as role `cal`, with the password from `cal/.env`. The role has CREATEDB, so the conftest can make `cal_test` itself.
  - Never print `.env`. It holds the database password and the JWT secret.
- **The conftest loads `.env`** before reading `DATABASE_URL`, the same way `app/config.py` does. Without that, it fell back to the old `cal:cal` default.
- **ruff's B008 rule** rejects `= Depends(...)` defaults. Use the `Annotated` aliases instead (`SessionDep`, `CurrentUser`).
- **Input normalization.** `normalize_rrule` must run on every client-supplied rule, and start/end times are truncated to whole seconds: dateutil drops microseconds, which would break matching occurrences by identity. `_clean()` in `routes/events.py` does both.
- **The DST trick.** The rrule's DTSTART is the event's start as an aware datetime in its own zone. dateutil then steps in wall-clock time, while comparisons against a UTC `UNTIL` are absolute.
- **A split copies tags.** "This and following" copies every viewer's `event_tags` row into the new series (an insert-from-select). This is untested. Step 4's privacy tests should split a series that both users have tagged.
- **One-occurrence edits skip all-day validation.** A scope "this" edit doesn't run `_check_event`, so an `all_day` override with non-midnight times gets through (confirmed live 2026-12-17). An `end_time` before the occurrence's start is refused, though. Small fix; do it in Step 4.
- **Test fixtures.** `tests/conftest.py` points `DATABASE_URL` at `<db>_test` before importing the app. Each test starts from a `TRUNCATE ... RESTART IDENTITY`, so Acacia is always user 1 and Katie user 2.
- **Test names are behavior sentences.** Keep writing them that way. Acacia is musing about "tests as decisions" (`~/apps/TODO.md`); mention it if test or decision structure comes up.
- **Phase 2, Outlook time zones.** Outlook's `.ics` feeds usually give Windows zone names in TZID ("Central Standard Time"), not IANA ones, so the mirror needs a mapping (CLDR's windowsZones). Moved occurrences arrive as separate VEVENTs that share the series UID and carry a RECURRENCE-ID. Those map straight onto `event_exceptions`.
