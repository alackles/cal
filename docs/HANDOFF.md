# Handoff

*Rewritten at each stopping point, not appended (see CLAUDE.md). Last rewritten 2026-12-18. Older versions are in git history: `git log -p docs/HANDOFF.md`.*

## Where things stand

Phase 1, Steps 0–7 built. **Step 7 is in its feedback stretch:** Acacia is entering the household's real calendar at `svc:cal-dev`, signing in as Katie to enter Katie's events, and bringing issues to Claude as she hits them. The rules for this stretch (DECISIONS.md, 2026-12-18):

- **Bugs** (it does something other than what was agreed): fix them straight away and tell her.
- **Changes to agreed behavior:** bring them to her as a question; they get a DECISIONS row.
- **Keep the running list of her reports below**, so it survives between sessions.
- **The dev database now holds real data.** Never write test events to it. The sample events were removed on 2026-12-18; don't add them back.
- At Step 9, production takes over this database, and dev gets a new empty one.
- Work meetings stay out: Phase 2's Outlook mirror would duplicate them.

The dev stack runs on church:

- **Postgres:** the `cal` database, now holding real events. Backed up nightly at about 3:30 AM to `~/.local/share/cal-backups` (14 days) by `cal-backup.timer` (`deploy/`). A test restore matched on 2026-12-18. Restore with `pg_restore -h "$XDG_RUNTIME_DIR/postgres" -d <empty db> <file>`.
- **Dev API:** user service `cal-dev` (uvicorn with reload), live on the tailnet as `svc:cal-dev`. It serves `app/dist` at `/`. Acacia is using it, so a rebuild (`npm run export`) reaches her on her next reload.

## Step 7 feedback log

*Her reports, newest last: what she saw, what was done, and whether it was a bug fix or a decision.*

- **2026-12-18, first look on her phone (Firefox, Android).**
  - *Liked:* simple and easy to figure out; Plan / Maybe; Charlie as a calendar choice on the form.
  - *Form layout:* "start & end should probably each be on a single line on a phone; in general, less 'endless scroll & buttons' feel and more 'filling out a standardized form' feel." **Done** (her request; DECISIONS row): grouped rows with the label on the left, a fixed header with Cancel / Save (the bottom buttons are gone), All day as a switch, and start and end each on one line down to 360px wide.
  - *Repeat as a dropdown:* **Done.** The browser's own `<select>` (`components/FormFields.tsx`), and the repeat's end is a second one: "Stops: Never / On / After".
  - *Salience:* she wants a binary FYI (faded) / Important (not faded). She thinks "Aware" only made sense for Charlie's calendar, where the real question is **which parent (or both) is taking Charlie**. **Open; a design conversation is in progress, nothing built yet.** Claude proposed that on Charlie's events the assignment replaces salience: whoever's taking him sees it full, the other sees it faded. It asked her what "Important" should look like, the default, per-occurrence assignment, an "unclaimed" state, and how to migrate existing `aware` rows.
  - *Location autocomplete from a map search:* **later**, "not immediately needed". Ideas: first suggest places already used in your own events (free, private, and most family places repeat); then a free OpenStreetMap geocoder such as Photon. Nominatim's usage policy forbids search-as-you-type. No paid APIs (DESIGN.md, Principles).

## What Step 7 built

- **Backend:** `GET /api/events/{id}/occurrences/{start}` returns one occurrence wherever an edit moved it, or 404. The lookup (`_find_occurrence`) is shared with the "this" edit path. 97 tests.
- **Screens:**
  - `event/[id]/index.tsx`: details, with Edit, Delete, and Make this one a plan / Back to maybe.
  - `event/[id]/edit.tsx`: the edit form, plus the scope prompt.
  - `event/new.tsx`: the new-event form.
  - The calendar opens these from a block or list row, an empty half hour, the all-day row, + New, or `n`.
- **Logic is in plain modules:**
  - `lib/eventForm.ts`: form state, validation, `editRequest` (which endpoint and body each scope needs, including the "All" shift), and `changes` (only changed fields are sent, so an untouched rule never drops exceptions).
  - `lib/repeat.ts`: the picker ↔ RRULE.
  - `lib/zones.ts`: the device zone, Chicago midnights, and `anchorAllDay`, applied in `queries.ts` to every occurrence fetched.
- **Checks** (all passing on the final build):
  - `create.js`, 21 checks: defaults, validation, repeat storage, clicking a slot or the all-day row, keys.
  - `edit.js`, 28 checks: every scope for edit and delete, disabled scopes, promote and back, Katie read-only and her 12h clock, deep links.
  - `tz.js`, 13 checks: the Pacific notice, all-day dates in Pacific, a phone in dark mode.
  - No console errors.

## Next actions, in order

1. **Respond to Acacia's Step 7 reports** as above. Log each one in the feedback list.
2. **When she says Step 7 is done**, record the check in HUMAN.md and DECISIONS.md, then Step 8 once she gives the go-ahead.
3. **Step 8:** the tag manager, calendar colors, the tag picker (on the form and the details view), and the 12h/24h switch (`PATCH /api/me` exists). A settings screen is also the natural home for Log out on phones, which is in the "?" guide for now.
4. **Step 9:** deploy as `svc:cal`. Production **takes over the dev database** (don't seed it fresh). Development gets a new empty database, and `cal-backup` should then dump the production one. Off-box backups still need Acacia's choice of destination (HUMAN.md).

## Known rough edges (not fixed; raise them if Acacia does)

- Narrow overlap columns truncate titles in the week view. The day view has room.
- Multi-day all-day events are drawn as one chip per day, not as a spanning bar.
- The now-line is drawn over event blocks.
- The ↻ glyph renders oddly in church's headless Chromium (missing fonts); fine on real devices.
- The details view is plain on a wide screen (a single column with empty space around it).
- No drag-to-create or drag-to-move (skipped by decision, 2026-12-18).
- A form opened from an occurrence that an edit moved: choosing "All" shifts the series by how far *this* occurrence moved, not by its original slot. Rare; left alone.

## How to check the web app (recipe)

- `cd app && npm run typecheck && npm run export`. The dev API serves the new build at once.
- **The browser checks live in `~/.cache/cal-check`** (outside the repo). They never touch the real database:
  - `seed.py` empties `cal_test`, adds both users (Acacia on 24h), and writes `tokens.json` (mode 600; never print it).
  - `serve.py` runs a throwaway API on 127.0.0.1:8001 against `cal_test`. Start it in the background, from `backend/` with `PYTHONPATH=.`.
  - `create.js`, `edit.js`, `tz.js`. Reseed before each (`edit.js` and `tz.js` assume a fresh database).
  - Stop the server before running pytest, which truncates `cal_test` too.
- Playwright: `playwright-core` is installed in that folder, with `/usr/bin/chromium`. `lib.js` pins the clock (`2026-12-18 10:00` Chicago by default) and the time zone per page.
- RN-web text inputs stop keydown from bubbling. Page-level keys that must work while typing need a capture-phase listener (see `EventForm`).

## Gotchas that are still live

- **Git authorship.** `GIT_AUTHOR_NAME`/`EMAIL` are set to Claude in `~/.claude/settings.json`, which is right for your commits. To commit something Acacia wrote, use `env -u GIT_AUTHOR_NAME -u GIT_AUTHOR_EMAIL git commit ...`.
- **Public repo.** Write tailnet URLs as `<tailnet>.ts.net` in anything committed here. Real calendar data never goes in the repo; it lives only in the database and its backups.
- **Frontend style.** Prettier isn't a dependency. The code is single quotes, 120 columns, and `bracketSameLine`.
- **Accessibility props on web.** react-native-web reads `aria-*` props (`aria-checked`, etc.) and ignores `accessibilityState`. `focusable={false}` doesn't remove a Pressable from the tab order there; use `tabIndex={-1}`.
- **React Native 0.88 refs.** Use `useRef<ComponentRef<typeof X>>(null)`.
- **Pressable hover styles** need the callback typed `({ pressed, hovered }: { pressed: boolean; hovered?: boolean })` to typecheck.
- **The database.**
  - Service: `systemctl --user {status,restart} postgres`.
  - Superuser access: `psql -h "$XDG_RUNTIME_DIR/postgres" -d cal` (peer auth as `hub`).
  - The app connects as role `cal` with the password from `cal/.env`. Never print `.env`.
- **The conftest loads `.env`** before reading `DATABASE_URL`, then points the app at `<db>_test`. Each test truncates, so Acacia is always user 1 and Katie user 2.
- **ruff's B008 rule** rejects `= Depends(...)` defaults. Use the `Annotated` aliases (`SessionDep`, `CurrentUser`).
- **Input normalization.** `normalize_rrule` must run on every client-supplied rule, and start/end times are truncated to whole seconds. `_clean()` in `routes/events.py` does both.
- **The DST trick.** The rrule's DTSTART is an aware datetime in the event's own zone, so dateutil steps in wall-clock time. The frontend's `minutesInto` likewise corrects for the offset change on transition days.
- **Test names are behavior sentences.** Acacia is musing about "tests as decisions" (`~/apps/TODO.md`); mention it if test or decision structure comes up.
- **Phase 2, Outlook time zones.** Outlook's `.ics` feeds usually give Windows zone names in TZID, so the mirror needs a mapping (CLDR windowsZones). Moved occurrences arrive as separate VEVENTs with a RECURRENCE-ID; those map onto `event_exceptions`.
