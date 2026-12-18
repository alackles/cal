# Handoff

*Rewritten at each stopping point, not appended (see CLAUDE.md). Last rewritten 2026-12-18. Older versions are in git history: `git log -p docs/HANDOFF.md`.*

## Where things stand

Phase 1, Steps 0–6 built. Acacia looked at Step 6 on 2026-12-18 ("looks really good at a current pass") and asked for additions, all now built and checked (DECISIONS.md, 2026-12-18):

- per-calendar toggles that keep important events
- the legend moved behind a "?" guide, in which the interface says "your wife"
- a list view, which is the phone default, with a Day · Week · List switch
- a 12h/24h clock per account
- the list leaves out today's events once they've ended
- a theme button at the top right (Match device → Light → Dark)

**Next is Step 7, but wait for her go-ahead.** She plans to start it in a fresh session and expects to give heavier feedback there. Read `docs/plans/2026-11-14-phase-1-backend-and-web.md` (Web app section, Step 7) and the 2026-12-17/18 DECISIONS rows before planning it.

The dev stack runs on church:

- **Postgres:** migrated and seeded with both real logins.
- **Dev API:** runs as user service `cal-dev` (uvicorn with reload), live on the tailnet as `svc:cal-dev`. It serves the web build from `app/dist` at `/`.
- **Sample events:** the made-up set is in the dev database now, so the views have something to show. Remove it with `uv run python -m app.sample_events remove` from `backend/` before real use. It only deletes its own fixed ids.

The 2026-12 sessions moved the project to `church`, the household's Arch server (`hub` account, `~/apps/cal`). Production is planned there too, as the tailnet-only Service `svc:cal`. The hub-level `~/apps/CLAUDE.md` covers the box: no sudo for `hub`, the tailscale operator rules and guard hook, and the URL registry. Read it before any tailscale or systemd work.

## What the Step 3–6 checks found

- **Step 3** (Claude, at Acacia's request). 43 live API calls, all passing. The all-day override gap was fixed in Step 4.
  - Moving an event onto Charlie's calendar shares it, which Acacia likes. Moving one off it un-shares it; she wasn't asked about that direction, so it stays as is.
  - Two oddities aren't worth fixing yet: an unknown `calendar_id` returns 403, and an unencoded `+` gives an opaque 422.
- **Step 4.** 88 tests, then 91 after Step 5. Mutation checks showed the privacy tests really fail when filtering is removed. A live run confirmed Katie's responses never contain Acacia's tags.
- **Step 5.** Headless Chromium covered login, a wrong password, reload persistence, a bad token, logout, and dark mode.
- **Step 6 follow-up (upcoming-only and theme).** `upcoming.js` pins the browser clock (`ctx.clock.install`, `timezoneId: 'America/Chicago'`). At 13:30 the ended class is gone, the in-progress dentist and the all-day event stay, and other days are complete. At 23:00 today says "Nothing more today" once Charlie's all-day event is hidden. The theme cycles, survives a reload, and drives the page's `color-scheme`. The "match device" icon is drawn with views, because ◐ rendered badly.
- **Step 6 follow-up (list view and clock).** `list.js` ran 24 headless checks: a phone opens on the list and a computer on the week, the choice is remembered, ‹ › and t work, hiding applies to the list, the d/w/l keys work, Acacia sees 24h and Katie 12h in both the list and the grid, and on phones Log out is in the guide. Three backend tests cover `PATCH /api/me` (94 total). Every new text pair clears AA (lowest 5.3:1).
- **Step 6 follow-up (toggles and guide).** `toggles.js` ran 21 headless checks as both users, including dark mode and a phone: hiding keeps important events, the choice survives a reload, the guide opens with `?` and the button and closes with Esc and "Got it", and the arrow keys are inert while it's open. No console errors.
- **Step 6.** Screenshots of both users, light and dark, the day view, and a 390px phone, with no console errors.
  - Fixed along the way: CalendarScreen was dropping the day view's "Week" link, the first hour label was half clipped, and the phone top bar wrapped badly.
  - Meta text contrast on tinted fills was below AA. It's now an ink/muted blend, worst case 4.9:1.
  - The DST math in `lib/dates.ts` (`minutesInto`) was checked under `TZ=America/Chicago` on both transition days.

## Next actions, in order

1. **Wait for Acacia's go-ahead on Step 7.**
2. **Step 7:** the event form and edit flows: create, edit, delete, the recurring-edit prompt (This / Following / All), and promoting a background occurrence. Once an event screen exists, clicking a block should open it rather than the day view (Step 6 convention 3).
3. **Step 8:** the tag manager, calendar colors, the tag picker, and the 12h/24h switch (the API is already there: `PATCH /api/me`). A settings screen is also the natural home for Log out on phones, which is in the "?" guide for now.
4. **Step 9:** deploy as `svc:cal`, as amended on 2026-12-15. It needs a nightly backup, and Acacia hasn't picked the destination yet (HUMAN.md). The production database is seeded fresh, so set Acacia's clock to 24h there too, unless Step 8's settings screen is done and she can do it herself.

## Known rough edges (not fixed; raise them if Acacia does)

- Narrow overlap columns truncate titles in the week view (for example, three events at once on a Saturday). The day view has room.
- Multi-day all-day events are drawn as one chip per day, not as a spanning bar.
- The now-line is drawn over event blocks, as most calendars do.
- The ↻ glyph renders oddly in church's headless Chromium (missing fonts). It looks fine on Acacia's machine.

## How to check the web app (recipe)

- The scripts from these checks lived in the session scratchpad, which doesn't survive. Rewrite them as needed; the patterns are below.

- `cd app && npm run typecheck && npm run export`. The dev API serves the new build at once; no restart needed.
- **Screenshots:** church has Chromium at `/usr/bin/chromium` but no Playwright. Run `npm i playwright-core` in a scratch folder (not the repo), then `chromium.launch({ executablePath: '/usr/bin/chromium' })`.
- **Signing in as either user** without their passwords: mint tokens with `backend/.venv/bin/python -c 'from app.auth import create_token; ...'`, pass them through env vars, and set `localStorage['cal.token']` in an init script. Never print the tokens.
- **Throwaway logins** (for flows that need a real password, like the login form): run a second uvicorn on another port against `cal_test`, with users seeded there.

## Gotchas that are still live

- **Git authorship.** `GIT_AUTHOR_NAME`/`EMAIL` are set to Claude in `~/.claude/settings.json`, which is right for your commits. To commit something Acacia wrote, use `env -u GIT_AUTHOR_NAME -u GIT_AUTHOR_EMAIL git commit ...`.
- **Public repo.** Write tailnet URLs as `<tailnet>.ts.net` in anything committed here.
- **Frontend style.** Prettier isn't a dependency. The code is single quotes, 120 columns, and `bracketSameLine`. A bare `npx prettier` reformats to its own defaults, so pass those flags, or don't run it.
- **Accessibility props on web.** react-native-web reads `aria-*` props (`aria-checked`, etc.) and ignores `accessibilityState`. Use the `aria-*` form.
- **React Native 0.88 refs.** Use `useRef<ComponentRef<typeof X>>(null)`; the old `useRef<X>` element types don't typecheck.
- **The database.**
  - Service: `systemctl --user {status,restart} postgres`.
  - Superuser access: `psql -h "$XDG_RUNTIME_DIR/postgres" -d cal` (peer auth as `hub`).
  - The app connects as role `cal` (CREATEDB) with the password from `cal/.env`. Never print `.env`.
- **The conftest loads `.env`** before reading `DATABASE_URL`, then points the app at `<db>_test`. Each test truncates, so Acacia is always user 1 and Katie user 2.
- **ruff's B008 rule** rejects `= Depends(...)` defaults. Use the `Annotated` aliases (`SessionDep`, `CurrentUser`).
- **Input normalization.** `normalize_rrule` must run on every client-supplied rule, and start/end times are truncated to whole seconds. `_clean()` in `routes/events.py` does both.
- **The DST trick.** The rrule's DTSTART is an aware datetime in the event's own zone, so dateutil steps in wall-clock time. The frontend's `minutesInto` likewise corrects for the offset change on transition days.
- **Test names are behavior sentences.** Acacia is musing about "tests as decisions" (`~/apps/TODO.md`); mention it if test or decision structure comes up.
- **Phase 2, Outlook time zones.** Outlook's `.ics` feeds usually give Windows zone names in TZID, so the mirror needs a mapping (CLDR windowsZones). Moved occurrences arrive as separate VEVENTs with a RECURRENCE-ID; those map onto `event_exceptions`.
