# Handoff

*Rewritten at each stopping point, not appended (see CLAUDE.md). Last rewritten 2026-12-18 (after building Step 8: settings and tags). Older versions are in git history: `git log -p docs/HANDOFF.md`.*

## Where things stand

Phase 1, **Steps 0–8 built.** Step 7 was checked by Acacia on 2026-12-18 (DECISIONS.md). **Step 8 (settings and tags) is built and waiting on her check**; HUMAN.md says what to try. She's using the app for real, so the feedback rules from Step 7 still hold (DECISIONS.md, 2026-12-18):

- **Bugs** (it does something other than what was agreed): fix them straight away and tell her.
- **Changes to agreed behavior:** bring them to her as a question; they get a DECISIONS row.
- **Keep the running list of her reports below**, so it survives between sessions.
- **The dev database holds real data.** Never write test events to it, and don't add the sample events back.
- At Step 9, production takes over this database, and dev gets a new empty one.
- Work meetings stay out: Phase 2's Outlook mirror would duplicate them.

The dev stack runs on church:

- **Postgres:** the `cal` database, holding real events. Backed up nightly at about 3:30 AM to `~/.local/share/cal-backups` (14 days) by `cal-backup.timer` (`deploy/`). Restore with `pg_restore -h "$XDG_RUNTIME_DIR/postgres" -d <empty db> <file>`. `deploy/backup.sh` needs `PGHOST` from its unit; for a manual copy run `pg_dump -h "$XDG_RUNTIME_DIR/postgres" -Fc -f <file> cal` (as before the salience migration).
- **Dev API:** user service `cal-dev` (uvicorn with reload), live on the tailnet as `svc:cal-dev`. It serves `app/dist` at `/`, so a rebuild (`npm run export`) reaches her on her next reload.

## Feedback log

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

- **2026-12-18, Step 8 check.** "Step 8 looks good to me from here": events add and show properly on both calendars. She has "a few things I'd like to change", "fiddly UI changes" to look at once we're in the plumbing for the shared "general" calendar (Phase 2). Not listed yet; ask for them when that work starts. **Step 8 done; Step 9 go-ahead given.**

## What Step 8 built

- No backend changes: tags, colors, and `PATCH /api/me` were all there from Steps 4 and 7.
- `app/settings.tsx`: calendar colors (tap a calendar to open its swatches), your tags (tap to edit, "+ New tag"), clock (saves to the account and updates `auth.me` via `setMe`), theme (per device), and Log out.
- `theme/swatches.ts`: the 12 swatches, with their contrast check noted. `components/SwatchPicker.tsx`, `TagDialog.tsx` (new / rename / recolor / delete with a confirm), and `TagPicker.tsx` (a dropdown ending in "New tag…").
- `FormState.tag_id` is kept out of `changes()`. `new.tsx` creates the event and then files it. `edit.tsx` files first and edits second, and a tag-only change asks no scope. The details view has a "Your tag" row that saves at once.
- Header: `SettingsButton` (gear) replaced `ThemeButton` (deleted). Log out left the header and the guide. Under 640px the "?" sits beside the gear and + New is "+" (CalendarScreen, TopBar).
- `useKeys` ignores keys while any `aria-modal` dialog is open. `useEventMutation` and the new `useLookMutation` (for tags and colors) also accept a function, to run a few requests in order.
- **Checks:** `settings.js`, 35 checks, including Katie never seeing Acacia's tags through any screen. The 97 older ones still pass.

## Next actions, in order

1. **Wait for Acacia's Step 8 check** (HUMAN.md, "Try this"). Log what she says in the feedback list.
2. **Keep responding to her reports** (rules at the top). Log each in the feedback list.
3. **When she says Step 8 is done,** record it in HUMAN.md and DECISIONS.md, then Step 9 once she gives the go-ahead.
4. **Step 9:** deploy as `svc:cal`. Production **takes over the dev database** (don't seed it fresh). Development gets a new empty database, and `cal-backup` should then dump the production one. Off-box backups still need Acacia's choice of destination. Then the Phase 1 verification list in the plan, and the phase-boundary drift note (CLAUDE.md).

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
- At 360px the view switch (Day · Week · List) wraps onto its own row under ‹ Today ›, costing a row of height. At 390px it fits.
- Opening the edit form straight from a URL (nothing under it) and saving "This and following" logs one harmless 404: the closing screen refetches the occurrence that moved to the new series. The normal path doesn't (`settings.js` allows it, with a comment).
- The gear (⚙︎) is a font glyph; it looks small in church's headless Chromium. Check it on a real phone.
- Takers are user ids, and the wording assumes exactly two users (`lib/household.ts`). Fine by the working agreement.
- A form opened from an occurrence that an edit moved: choosing "All" shifts the series by how far *this* occurrence moved, not by its original slot. Rare; left alone.

## How to check the web app (recipe)

- `cd app && npm run typecheck && npm run export`. The dev API serves the new build at once.
- **The browser checks live in `~/.cache/cal-check`** (outside the repo). They never touch the real database:
  - `seed.py` empties `cal_test`, adds both users (Acacia on 24h), and writes `tokens.json` (mode 600; never print it).
  - `serve.py` runs a throwaway API on 127.0.0.1:8001 against `cal_test`. Start it in the background, from `backend/` with `PYTHONPATH=.`.
  - `create.js` (21), `edit.js` (28), `tz.js` (16), `charlie.js` (32), `settings.js` (35). Reseed before each (all but `create.js` assume a fresh database). `shot-charlie.js` and `shot-settings.js` seed a little data and write screenshots to `shots/`.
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
