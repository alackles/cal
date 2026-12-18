# Handoff

*Rewritten at each stopping point, not appended (see CLAUDE.md). Last rewritten 2026-12-18 (after building two-level salience and who's taking Charlie). Older versions are in git history: `git log -p docs/HANDOFF.md`.*

## Where things stand

Phase 1, Steps 0–7 built, plus two-level salience and who's taking Charlie (built 2026-12-18, waiting on Acacia's check). **Step 7 is in its feedback stretch:** Acacia is entering the household's real calendar at `svc:cal-dev`, signing in as Katie to enter Katie's events, and bringing issues to Claude as she hits them. The rules for this stretch (DECISIONS.md, 2026-12-18):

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
  - *Salience, and who's taking Charlie (Charlotte, she/her):* she wants a binary FYI (faded) / Important, and on Charlie's events, which parent is taking her. **Built 2026-12-18** per `docs/plans/2026-12-18-salience-and-taking-charlie.md`; waiting on her check (HUMAN.md says what to try). One divergence: the plan's hide rule would have hidden your own Important events, so it was built as "own and wife's: Important stays; Charlie's: yours and undecided stay", with her agreement (DECISIONS row).
  - *Pronouns:* Claude wrote "him" for Charlie. Charlie is Charlotte, **she/her**. Fixed in the docs and a test, and noted in CLAUDE.md, DESIGN.md, and memory.
  - *Location autocomplete from a map search:* **later**, "not immediately needed". Ideas: first suggest places already used in your own events (free, private, and most family places repeat); then a free OpenStreetMap geocoder such as Photon. Nominatim's usage policy forbids search-as-you-type. No paid APIs (DESIGN.md, Principles).

- **2026-12-18, after the salience / taking-Charlie build.** "This looks great! Adding events feels generally very smooth." She added a Charlie event and a few recurring events of her own, so **the dev database now has real events**.
  - *Time selector:* "currently one you type into; I usually prefer the wheel selector version." **Decided: leave it** (DECISIONS row); our own wheel was offered and declined for now.
  - *Settings:* no settings button on the calendar, "no way to log out, change your colors, etc. … it would be good to have at this point." That's Step 8's settings screen. (On phones, Log out currently sits inside the "?" guide, where she didn't find it.) **Step 7 declared done; Step 8 next.**
  - *A "family", "town", or "general" calendar* for events not assigned to one of us: family visiting, holidays, and possibly a hook into `town/`. "Distinct than just 'a third person' … it's like a meta layer." **Deferred to Phase 2** (DECISIONS row); see "Later" below.

## What Step 7 built

- **Backend:** `GET /api/events/{id}/occurrences/{start}` returns one occurrence wherever an edit moved it, or 404. The lookup (`_find_occurrence`) is shared with the "this" edit path. 97 tests.
- **Form layout** (after her first try): grouped rows with the label on the left, a fixed Cancel/Save header, and dropdowns (`components/FormFields.tsx`: the browser's own date, time, and select controls). Start and end each fit one line down to 360px.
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
  - `tz.js`, 16 checks: the Pacific notice, all-day dates in Pacific, a phone in dark mode, and start and end on one line at 390px and 360px.
  - No console errors.

## What the salience and taking-Charlie change built

- **Backend:** migration `b3d1f0a7c2e4` (applied to dev; a pre-migration dump is `~/.local/share/cal-backups/cal-2026-12-18-pre-salience.dump`). `Salience` is `fyi | important`. `events.takers int[]` (empty = undecided) and nullable `event_exceptions.takers` (an override; `[]` means "nobody, this time"). `display.treatment` adds `undecided` and takes Charlie's looks from takers. `routes/events.py` validates takers against the users table and clears them off Charlie's calendar (`_drop_takers_off_charlie`). 112 tests.
- **Frontend:** `lib/household.ts` (your wife from the calendars list; the "who's taking her" wording). The form swaps "For your wife: FYI / Important" for "Taking Charlie: Me / <wife>" checkboxes on Charlie's calendar, and sends only the setting the calendar shows. `Undecided` (the "?" badge) lives in `EventBlock.tsx` and is reused by the list and the guide. `lib/hidden.ts` has the new hide rule.
- **Checks:** a new `charlie.js` (32 checks), and the 65 older ones still pass.

## Next actions, in order

1. **Wait for Acacia's check of the salience change** (HUMAN.md, "Try this"). Log what she says in the feedback list.
2. **Keep responding to her Step 7 reports** (rules at the top). Log each in the feedback list.
3. **When she says Step 7 is done,** record the check in HUMAN.md and DECISIONS.md, then Step 8 once she gives the go-ahead.
4. **Step 8:** the tag manager, calendar colors, the tag picker (on the form and the details view), and the 12h/24h switch (`PATCH /api/me` exists). A settings screen is also the natural home for Log out on phones.
5. **Step 9:** deploy as `svc:cal`. Production **takes over the dev database** (don't seed it fresh). Development gets a new empty database, and `cal-backup` should then dump the production one. Off-box backups still need Acacia's choice of destination.

## Later (raised by Acacia, not scheduled)

- **A shared "meta layer" calendar (Phase 2).** For events that belong to none of us: family visiting, holidays, maybe town events. "Distinct than just 'a third person' … like a meta layer." Ideas Claude floated, none decided: draw it as a backdrop (tinted days, a band, holiday names on day headers) rather than blocks; timed things default to maybes; `town/`'s picks arrive as suggestions you add, via the same ICS reading as the Outlook mirror; holidays from a local list (e.g. the Python `holidays` package), not a feed; a name like "Around" or "Household". Open: its name, whether it has salience, and what committing to a town event does. Mockups were offered for when it comes up. It undoes a DESIGN non-goal, so it needs its own decision.

- **Location autocomplete** for "Where". Start with places already used in your own events; after that, a free OpenStreetMap search such as Photon. Not Nominatim (its usage policy forbids search-as-you-type), and nothing paid.
- **Form time pickers show AM/PM on her phone** even though she uses 24h. That's Firefox following the phone's language, not its clock setting. Agreed behavior (follow the device), so left alone; if it bothers her, a typed time field or our own picker would fix it.

## Known rough edges (not fixed; raise them if Acacia does)

- Narrow overlap columns truncate titles in the week view. The day view has room.
- Multi-day all-day events are drawn as one chip per day, not as a spanning bar.
- The now-line is drawn over event blocks.
- The ↻ glyph renders oddly in church's headless Chromium (missing fonts); fine on real devices.
- The details view is plain on a wide screen (a single column with empty space around it).
- No drag-to-create or drag-to-move (skipped by decision, 2026-12-18).
- On a 390px phone, the toggle row (Me, Katie, Charlie, + New, ?) overflows and clips the "?" button. Older than the salience change; noticed in its screenshots.
- Takers are user ids, and the wording assumes exactly two users (`lib/household.ts`). Fine by the working agreement.
- A form opened from an occurrence that an edit moved: choosing "All" shifts the series by how far *this* occurrence moved, not by its original slot. Rare; left alone.

## How to check the web app (recipe)

- `cd app && npm run typecheck && npm run export`. The dev API serves the new build at once.
- **The browser checks live in `~/.cache/cal-check`** (outside the repo). They never touch the real database:
  - `seed.py` empties `cal_test`, adds both users (Acacia on 24h), and writes `tokens.json` (mode 600; never print it).
  - `serve.py` runs a throwaway API on 127.0.0.1:8001 against `cal_test`. Start it in the background, from `backend/` with `PYTHONPATH=.`.
  - `create.js` (21), `edit.js` (28), `tz.js` (16), `charlie.js` (32). Reseed before each (all but `create.js` assume a fresh database). `shot-charlie.js` seeds a week of Charlie events and writes screenshots to `shots/`.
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
