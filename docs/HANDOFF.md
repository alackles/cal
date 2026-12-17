# Handoff

*Rewritten at each stopping point, not appended (see CLAUDE.md). Last rewritten 2026-12-17. The November narrative is in git history: `git log -p docs/HANDOFF.md`.*

## Where things stand

Phase 1, Steps 0–3 built. The Step 3 check (Acacia walks the events API in `/docs`) **never happened**. It gets redone here once the dev API is on the tailnet.

The database is up on church (2026-12-17): migrated and seeded, with all 65 tests passing. The Docker files are gone. The dev API runs as a user service; publishing it on the tailnet waits on one sudo line from Acacia.

The project moved this month from the machine it was started on to `church`, the household's Arch server, under the `hub` account in `~/apps/cal`. Production is now planned for church too, as a tailnet-only Tailscale Service (DECISIONS.md, 2026-12-15). The hub-level `~/apps/CLAUDE.md` covers the box: no sudo for `hub`, the tailscale operator rules and guard hook, the serve snapshot habit, and the URL registry. Read it before any tailscale or systemd work.

The 2026-12-15 session also reorganized the docs: DESIGN.md is new, this file is now rewritten each session, and DECISIONS.md and SPEC.md are no longer loaded automatically.

## Next actions, in order

1. **Dev API: running, waiting on one sudo line.**
   - The user service `cal-dev` (unit `deploy/cal-dev.service`, linked) runs uvicorn on 127.0.0.1:8000 with `--reload --reload-dir app`. `alembic upgrade head` runs before each start. `/health` and `/docs` answer locally.
   - `svc:cal-dev` was defined through the API on 2026-12-17 (`tcp:443`, `tag:hub-app`, so it should be auto-approved). The serve snapshot is in `~/apps/.tailscale/serve-status-2026-12-17-1453.json`.
   - Acacia still needs to run `sudo tailscale serve --service=svc:cal-dev --https=443 http://127.0.0.1:8000`. Check with `tailscale serve status`, then update the hub registry note. Church can't fetch its own Service URL, so she tests it from another device.
   - Seeding is done (2 users, 3 calendars, 6 color rows).
2. **The Step 3 walkthrough**, at `https://cal-dev.<tailnet>.ts.net/docs`. The instructions are in HUMAN.md.
3. **Step 4:** tags, calendar colors, `display.py`, privacy tests. Fold in the fix for the one-occurrence validation gap (gotchas below).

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
- **One-occurrence edits skip all-day validation.** A scope "this" edit doesn't run `_check_event`. An `all_day` override with non-midnight times gets through, and so does an `end_time` override without a `start_time` override. Small fix; do it in Step 4.
- **Test fixtures.** `tests/conftest.py` points `DATABASE_URL` at `<db>_test` before importing the app. Each test starts from a `TRUNCATE ... RESTART IDENTITY`, so Acacia is always user 1 and Katie user 2.
- **Test names are behavior sentences.** Keep writing them that way. Acacia is musing about "tests as decisions" (`~/apps/TODO.md`); mention it if test or decision structure comes up.
- **Phase 2, Outlook time zones.** Outlook's `.ics` feeds usually give Windows zone names in TZID ("Central Standard Time"), not IANA ones, so the mirror needs a mapping (CLDR's windowsZones). Moved occurrences arrive as separate VEVENTs that share the series UID and carry a RECURRENCE-ID. Those map straight onto `event_exceptions`.
