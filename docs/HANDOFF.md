# Handoff

*Rewritten at each stopping point, not appended (see CLAUDE.md). Last rewritten 2026-12-15. The November narrative is in git history: `git log -p docs/HANDOFF.md`.*

## Where things stand

Phase 1, Steps 0–3 built. The Step 3 check (Acacia walks the events API in `/docs`) **never happened**. It gets redone here once the database is up.

The project moved this month from the machine it was started on to `church`, the household's Arch server, under the `hub` account in `~/apps/cal`. Production is now planned for church too, as a tailnet-only Tailscale Service (DECISIONS.md, 2026-12-15). The hub-level `~/apps/CLAUDE.md` covers the box: no sudo for `hub`, the tailscale operator rules and guard hook, the serve snapshot habit, and the URL registry. Read it before any tailscale or systemd work.

The 2026-12-15 session also reorganized the docs: DESIGN.md is new, this file is now rewritten each session, and DECISIONS.md and SPEC.md are no longer loaded automatically.

## Next actions, in order

1. **Postgres.** Acacia is installing the `postgresql` package (`sudo pacman -S postgresql`); check with `which initdb`. Then, all as `hub`:
   - `initdb` a cluster under `hub`'s home, using scram-sha-256 auth. Other accounts on church can reach 127.0.0.1, so no `trust` lines.
   - Listen on 127.0.0.1:5432 only. Set `unix_socket_directories` to a directory `hub` owns, because `/run/postgresql` belongs to the `postgres` user.
   - Run it from a `systemctl --user` unit (linger is on).
   - Create the role and the `cal` database, and put `DATABASE_URL` and a real `JWT_SECRET` in `cal/.env`.
   - Get `uv run pytest` fully green from `backend/`. The conftest makes `cal_test` itself.
   - Retire `docker-compose.yml` and `backend/Dockerfile`, and replace the README/CLAUDE run instructions with the native ones.
   - Don't show passwords in chat or commit them.
2. **Dev API as a user service, served as `svc:cal-dev`.**
   - Run uvicorn on 127.0.0.1:8000 from a `systemctl --user` unit, with `alembic upgrade head` before start.
   - Define the Service through the Tailscale API (`~/.env` has the key; see the hub CLAUDE.md for how to pass it safely).
   - Snapshot `tailscale serve status --json`, then run `tailscale serve --service=svc:cal-dev --https=443 http://127.0.0.1:8000`.
   - Add a row to the hub registry.
3. **Seeding is Acacia's job.** `uv run python -m app.seed` prompts for both logins' emails and passwords, so she runs it herself over SSH. The old dev database stayed on the other machine; nothing in it needs migrating (made-up data).
4. **The Step 3 walkthrough**, at the `svc:cal-dev` URL. The instructions are in HUMAN.md; update the URL there once the service exists.
5. **Step 4:** tags, calendar colors, `display.py`, privacy tests. Fold in the fix for the one-occurrence validation gap (gotchas below).

## Gotchas that are still live

- **Git authorship.** `GIT_AUTHOR_NAME`/`EMAIL` are set to Claude in `~/.claude/settings.json`, which is right for your commits. To commit something Acacia wrote, use `env -u GIT_AUTHOR_NAME -u GIT_AUTHOR_EMAIL git commit ...`.
- **Public repo.** Write tailnet URLs as `<tailnet>.ts.net` in anything committed here.
- **Toolchain on church.** Python 3.14 (fine: all 34 recurrence tests pass and ruff is clean), Node 26 (should be fine for Expo; check at Step 5), uv, no Docker.
- **Fallback database.** If Postgres is ever unavailable, the `pgserver` pip package bundles Postgres binaries and runs from a scratch directory. Good enough for tests.
- **ruff's B008 rule** rejects `= Depends(...)` defaults. Use the `Annotated` aliases instead (`SessionDep`, `CurrentUser`).
- **Input normalization.** `normalize_rrule` must run on every client-supplied rule, and start/end times are truncated to whole seconds: dateutil drops microseconds, which would break matching occurrences by identity. `_clean()` in `routes/events.py` does both.
- **The DST trick.** The rrule's DTSTART is the event's start as an aware datetime in its own zone. dateutil then steps in wall-clock time, while comparisons against a UTC `UNTIL` are absolute.
- **A split copies tags.** "This and following" copies every viewer's `event_tags` row into the new series (an insert-from-select). This is untested. Step 4's privacy tests should split a series that both users have tagged.
- **One-occurrence edits skip all-day validation.** A scope "this" edit doesn't run `_check_event`. An `all_day` override with non-midnight times gets through, and so does an `end_time` override without a `start_time` override. Small fix; do it in Step 4.
- **Test fixtures.** `tests/conftest.py` points `DATABASE_URL` at `<db>_test` before importing the app. Each test starts from a `TRUNCATE ... RESTART IDENTITY`, so Acacia is always user 1 and Katie user 2.
- **Test names are behavior sentences.** Keep writing them that way. Acacia is musing about "tests as decisions" (`~/apps/TODO.md`); mention it if test or decision structure comes up.
- **Phase 2, Outlook time zones.** Outlook's `.ics` feeds usually give Windows zone names in TZID ("Central Standard Time"), not IANA ones, so the mirror needs a mapping (CLDR's windowsZones). Moved occurrences arrive as separate VEVENTs that share the series UID and carry a RECURRENCE-ID. Those map straight onto `event_exceptions`.
