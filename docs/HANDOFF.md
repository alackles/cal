# Handoff

*Rewritten at each stopping point, not appended (see CLAUDE.md). Last rewritten 2026-12-19, updated 2026-12-30 (month view on dev). Older versions are in git history: `git log -p docs/HANDOFF.md`.*

## Where things stand

**Phases 1–3 are done** (DECISIONS.md: 2026-12-18 for Phase 1; 2026-12-19 for Phases 2 and 3, each with its drift note). Production (`svc:cal`) holds the household's real events and mirrors Acacia's work Outlook calendar every 5 minutes; she can set FYI/Important and Plan/Maybe on her Outlook events under Edit. Katie's iPhone has the weekly widget. **The month view is built and on dev (2026-12-30), waiting for her check; it isn't released.** After it comes Phase 4, the Household calendar, which starts with a plan and mockups for her approval (DESIGN.md, Roadmap). The rules for her reports:

- **Bugs** (it does something other than what was agreed): fix them, check them, and release them straight away (`deploy/release.sh`); tell her.
- **New features** go to dev first (`npm run export` in the working copy) and live only after she has checked them there. Exception: anything that needs real data (like Phase 2's mirror) is checked on production, its screens on dev first.
- **Changes to agreed behavior:** bring them to her as a question; they get a DECISIONS row.
- **Keep the running list of her reports below**, so it survives between sessions.
- **Never write test events to the `cal` database** (production). Dev's `cal_dev` holds only made-up events (`python -m app.sample_events add|remove`, plus the made-up Outlook feed); checks use `cal_dev_test` through a throwaway server.
- Work meetings come from the Outlook mirror; don't enter them by hand.

What runs on church:

- **Production:** user service `cal` (uvicorn, no reload) on 127.0.0.1:8010, from its own clone at `~/srv/cal` (its own `.env`, mode 600, its own login key). `deploy/release.sh [commit]` ships what's pushed to GitHub; `~/srv/cal-releases.log` lists what went live. First release: `a0a881f`; latest: see the log. Rolling back code = releasing an older commit; a migration is undone from the `cal-pre-release-*` copy the script makes.
- **Dev:** user service `cal-dev` (uvicorn with reload) on 127.0.0.1:8000, `svc:cal-dev`, from the working copy, on the `cal_dev` database (made-up events, plus both users' rows copied from production so the passwords match). It serves `app/dist`, so `npm run export` reaches dev at once. It shows the "Dev: made-up data" strip.
- **Backups:** `cal-backup.timer`, about 3:30 AM. A plain dump in `~/.local/share/cal-backups` (14 days), and an encrypted one (gpg AES-256, passphrase in `~/.config/cal/backup-passphrase`, mode 600, never print it) committed and pushed from the clone in `~/.local/share/cal-backups-offsite` to the private repo `alackles/cal-backups`. A decrypt round trip was checked: byte-identical. For a manual copy: `pg_dump -h "$XDG_RUNTIME_DIR/postgres" -Fc -f <file> cal`.
- **Outlook mirror (production only):** `cal-outlook.timer`, every 5 minutes, runs `cal-outlook.service` (`python -m app.outlook`) from `~/srv/cal`, with the real feed link in `~/srv/cal/.env` (it's in no other `.env`). The units are linked from `~/srv/cal/deploy/`, so a release updates them; run `systemctl --user daemon-reload` if a release changes one. Logs, counts only: `journalctl --user -u cal-outlook`. Status: `GET /api/outlook/status`. Dev mirrors the made-up `backend/dev/outlook-sample.ics`, by hand only (`cd backend && uv run python -m app.outlook`), so dev shows the stale warning; that's expected.
- **The weekly widget's feed:** `GET /api/widget/{acacia,katie}` (`app/routes/widget.py`), no login. Katie's iPhone widget (a Claude app artifact, built by a Claude app chat from `docs/widget/brief-iphone.md`) reads `/api/widget/katie` over Tailscale about every 30 minutes. Its code lives in the Claude app, not here: to change the widget, edit the brief and have a Claude app chat change the artifact (the builder's guide says to open the widget under Artifacts in the Claude app and start the change from its page). Changing the feed's fields would break it; add fields, don't rename them. Acacia's Android widget (`brief-android.md`) reads `/api/widget/acacia`. `docs/widget/make.py`: `sample <person>` rebuilds a sample from dev; `paste` writes the paste-ready briefs (real host, sample inline) to `~/apps/www/paste/` (gitignored, served at `https://hub.<tailnet>.ts.net/paste/`). Rerun `paste` after editing a brief.
- **Today on the TV (production only):** `cal-tv.timer`, every 5 minutes, runs `cal-tv.service` (`python -m app.tv`) from `~/srv/cal`: today's and tomorrow's events from all three calendars into `~/apps/tv/home-screen/web/cal.json`, pushed onto the TV over adb only when the file changed. The page (Windowsill's `ui.js`, `loadCal`/`drawCal`) does the rest. `--print` shows the file and pushes nothing. Which calendars: `CALENDARS` in `app/tv.py`. Logs, counts only: `journalctl --user -u cal-tv`. If the TV is off the network it logs a line and tries again next run.

## Feedback log

*Her reports, newest last: what she saw, what was done, and whether it was a bug fix or a decision.*

- **2026-12-18, first look on her phone (Firefox, Android).**
  - *Liked:* simple and easy to figure out; Plan / Maybe; Charlie as a calendar choice on the form.
  - *Form layout:* "start & end should probably each be on a single line on a phone; in general, less 'endless scroll & buttons' feel and more 'filling out a standardized form' feel." **Done** (her request; DECISIONS row): grouped rows with the label on the left, a fixed header with Cancel / Save (the bottom buttons are gone), All day as a switch, and start and end each on one line down to 360px wide.
  - *Repeat as a dropdown:* **Done.** The browser's own `<select>` (`components/FormFields.tsx`), and the repeat's end is a second one: "Stops: Never / On / After".
  - *Salience, and who's taking Charlie (Charlotte, she/her):* she wants a binary FYI (faded) / Important, and on Charlie's events, which parent is taking her. **Built 2026-12-18** per `docs/plans/2026-12-18-salience-and-taking-charlie.md`; waiting on her check (HUMAN.md says what to try). One divergence: the plan's hide rule would have hidden your own Important events, so it was built as "own and wife's: Important stays; Charlie's: yours and undecided stay", with her agreement (DECISIONS row).
  - *Pronouns:* Claude wrote "him" for Charlie. Charlie is Charlotte, **she/her**. Fixed in the docs and a test, and noted in CLAUDE.md, DESIGN.md, and memory.
  - *Location autocomplete from a map search:* **later**, "not immediately needed". Ideas: first suggest places already used in your own events (free, private, and most family places repeat); then a free OpenStreetMap geocoder such as Photon. Nominatim's usage policy forbids search-as-you-type. No paid APIs (DESIGN.md, Principles).

- **2026-12-18, after the salience / taking-Charlie build.** "This looks great! Adding events feels generally very smooth." She added a Charlie event and a few recurring events of her own, so the dev database had real events (production took that database over at Step 9).
  - *Time selector:* "currently one you type into; I usually prefer the wheel selector version." **Decided: leave it** (DECISIONS row); our own wheel was offered and declined for now.
  - *Settings:* no settings button on the calendar, "no way to log out, change your colors, etc. … it would be good to have at this point." That's Step 8's settings screen. (On phones, Log out currently sits inside the "?" guide, where she didn't find it.) **Step 7 declared done; Step 8 next.**
  - *A "family", "town", or "general" calendar* for events not assigned to one of us: family visiting, holidays, and possibly a hook into `town/`. "Distinct than just 'a third person' … it's like a meta layer." **Deferred to Phase 2** (DECISIONS row); see "Later" below.

- **2026-12-18, Step 8 check.** "Step 8 looks good to me from here": events add and show properly on both calendars. She has "a few things I'd like to change", "fiddly UI changes" to look at once we're in the plumbing for the shared "general" calendar (Phase 2). Not listed yet; ask for them when that work starts. **Step 8 done; Step 9 go-ahead given.**

- **2026-12-19, Phase 2.** The Outlook freshness test (adds within ~1 minute, moves and deletes within 30 seconds). She reopened the November "no busy blocks" decision: **"Send to work calendar"**, an opt-in emailed invite on any event, now Phase 7 with email on church (a domain she owns on a plain mail host, shared with a future Claude mailbox; `~/apps/TODO.md`). Step 1 check: "It looks great." Step 2: *"Can we fold the plan/maybe and fyi/important under editing the event like all the other settings?"* **Done** (DECISIONS row): Edit opens the form in its mirrored mode. Production check: "It looks great." **Phase 2 done.**

- **2026-12-19, today on the TV.** "Can we try pushing it onto Windowsill in the slot where the calendar is supposed to go? It can feed from own calendar for now, and just show the current days events." She added a test event to today. **Built and released** (`58138b2`, DECISIONS row); `cal-tv.timer` linked and enabled, and a push from the service checked on the TV. Auto mode blocked the release until Acacia approved it in chat, which was enough. Then: "Yes, both their events should also show!" Katie's and Charlie's calendars joined (DECISIONS row).

- **2026-12-19, Phase 3, the weekly widget.** Plan approved (iPhone first; a Claude app chat builds it from Claude's brief; rows open their event and the title opens the calendar; the TV's A/K/C colors). Titles stay visible when locked: "leave it off." Step 1 check: "Everything looks good." Built in the Claude app from the brief: "It works, and Katie really likes it!" **Phase 3 done (iPhone).** Katie asked for a month view (Later, below).

- **2026-12-30.** Her fiddly UI changes from the Step 8 check: "The UI changes are done, I like how it looks." Both widgets: "currently happy with how the widget looks so cross off any of these open items", which closes the Phase 3 follow-ups (maybes stay, marked; nothing more to do about titles on a locked phone) and Acacia's Android widget (DECISIONS row). The month view is what she wants to build now.

## Next actions, in order

1. **Respond to her reports** (rules above).
2. **The month view** (Katie's request; Acacia wants it now, 2026-12-30, ahead of Phase 4). Built and on dev, per `docs/plans/2026-12-30-month-view.md`. Waiting for her check on her phone and computer (HUMAN.md says what to try), ideally Katie's too. Then fixes, push, and `deploy/release.sh`. The keyboard-shortcut fix ships with it.
3. **Phase 4: the Household calendar** (DESIGN, Roadmap). Plan and mockups first.
4. **Phase 7: email on church, and "Send to work calendar"** (DECISIONS, 2026-12-19). Its design is settled: a switch on every event, anyone can flip it on any event, real titles, emailed invites with updates and cancellations, built on a domain Acacia owns on a plain IMAP/SMTP host. It starts with a round-trip test of whether Exchange keeps cal's UID in the published feed, so the mirror can skip cal's own invites. Nothing to do until then.
5. **The other phases** are in DESIGN's Roadmap.

## Later (raised by Acacia, not scheduled)

- **The Household calendar (Phase 4)**: named, no salience, and committing to a town event marks it visually (2026-12-19). The rest of this entry is the earlier sketch. For events that belong to none of us: family visiting, holidays, maybe town events. "Distinct than just 'a third person' … like a meta layer." Ideas Claude floated, none decided: draw it as a backdrop (tinted days, a band, holiday names on day headers) rather than blocks; timed things default to maybes; `town/`'s picks arrive as suggestions you add, via the same ICS reading as the Outlook mirror; holidays from a local list (e.g. the Python `holidays` package), not a feed; a name like "Around" or "Household". Open: its name, whether it has salience, and what committing to a town event does. Mockups were offered for when it comes up. It undoes a DESIGN non-goal, so it needs its own decision.

- **A month view** (Katie's request, relayed by Acacia 2026-12-19, with a screenshot of a phone calendar app's month grid): six week rows, Sunday first, each day a cell holding small colored chips with truncated titles, today circled, months picked from a strip along the top. Not a dependency of the widget, but once it exists the widget's "open the calendar" link could land there. **Built 2026-12-30** (Next actions, 2); delete this entry once it's released.
- **Location autocomplete** for "Where". Start with places already used in your own events; after that, a free OpenStreetMap search such as Photon. Not Nominatim (its usage policy forbids search-as-you-type), and nothing paid.
- **Form time pickers show AM/PM on her phone** even though she uses 24h. That's Firefox following the phone's language, not its clock setting. Agreed behavior (follow the device), so left alone; if it bothers her, a typed time field or our own picker would fix it.

## Known rough edges (not fixed; raise them if Acacia does)

- Narrow overlap columns truncate titles in the week view. The day view has room.
- In the week view, multi-day all-day events are drawn as one chip per day, not as a spanning bar (the month view has bars; `lib/month.ts`'s `layoutWeek` could do the week's too).
- The now-line is drawn over event blocks.
- The ↻ glyph renders oddly in church's headless Chromium (missing fonts); fine on real devices.
- The details view is plain on a wide screen (a single column with empty space around it).
- No drag-to-create or drag-to-move (skipped by decision, 2026-12-18).
- Opening the edit form straight from a URL (nothing under it) and saving "This and following" logs one harmless 404: the closing screen refetches the occurrence that moved to the new series. The normal path doesn't (`settings.js` allows it, with a comment).
- The gear (⚙︎) is a font glyph; it looks small in church's headless Chromium. Check it on a real phone.
- Takers are user ids, and the wording assumes exactly two users (`lib/household.ts`). Fine by the working agreement.
- A form opened from an occurrence that an edit moved: choosing "All" shifts the series by how far *this* occurrence moved, not by its original slot. Rare; left alone.

## How to check the web app (recipe)

- `cd app && npm run typecheck && npm run export`. The dev API serves the new build at once. To check a build without putting it on dev, export with `--output-dir ~/.cache/cal-check/dist` and start `serve.py` with `WEB_DIST` set to it.
- **The browser checks live in `~/.cache/cal-check`** (outside the repo). They never touch the real database:
  - `seed.py` empties `cal_dev_test`, adds both users (Acacia on 24h), and writes `tokens.json` (mode 600; never print it).
  - `serve.py` runs a throwaway API on 127.0.0.1:8001 against `cal_dev_test`. Start it in the background, from `backend/` with `PYTHONPATH=.`.
  - `create.js` (21), `edit.js` (28), `tz.js` (16), `charlie.js` (32), `settings.js` (35), `outlook.js` (34), `month.js` (31). `reseed.sh` runs the seed. Reseed before each (all but `create.js` assume a fresh database). `outlook.js` also needs `mirror.py sync` after the seed, and runs `mirror.py` itself, so start node with `PYTHONPATH` set to `backend/`. `shot-charlie.js` and `shot-settings.js` seed a little data and write screenshots to `shots/`.
  - Stop the server before running pytest, which truncates `cal_dev_test` too.
- Dev screenshots (port 8000, made-up data): `shot-outlook*.js`, with tokens minted into `tokens-dev.json` (mode 600; never print it). For production's API, mint a token from `~/srv/cal/.env`'s secret for read-only checks and delete it afterwards.
- `~/.cache/cal-check/outlook/`: `fresh.py` (the freshness poller; `shape` prints the feed's structure), `props.py` (which properties the feed uses), and `verify.py` (production's stored series against the raw feed text, independently of `icalendar`: 247 of 247 matched at release). All read production's `.env`, print counts only, and never print titles or the link.
- Playwright: `playwright-core` is installed in that folder, with `/usr/bin/chromium`. `lib.js` pins the clock (`2026-12-18 10:00` Chicago by default) and the time zone per page.
- RN-web text inputs stop keydown from bubbling. Page-level keys that must work while typing need a capture-phase listener (see `EventForm`).

## Gotchas that are still live

- **Git authorship.** `GIT_AUTHOR_NAME`/`EMAIL` are set to Claude in `~/.claude/settings.json`, which is right for your commits. To commit something Acacia wrote, use `env -u GIT_AUTHOR_NAME -u GIT_AUTHOR_EMAIL git commit ...`.
- **Public repo.** Write tailnet URLs as `<tailnet>.ts.net` in anything committed here. Real calendar data never goes in the repo; it lives only in the database and its backups.
- **Frontend style.** Prettier isn't a dependency. The code is single quotes, 120 columns, and `bracketSameLine`.
- **Accessibility props on web.** react-native-web reads `aria-*` props (`aria-checked`, etc.) and ignores `accessibilityState`. `focusable={false}` doesn't remove a Pressable from the tab order there; use `tabIndex={-1}`.
- **React Native 0.88 refs.** Use `useRef<ComponentRef<typeof X>>(null)`.
- **Pressable hover styles** need the callback typed `({ pressed, hovered }: { pressed: boolean; hovered?: boolean })` to typecheck.
- **Two clones.** Edit only `~/apps/cal`. `~/srv/cal` is production, detached at a released commit; never edit it, only `release.sh` changes it.
- **The database.**
  - Service: `systemctl --user {status,restart} postgres`.
  - Superuser access: `psql -h "$XDG_RUNTIME_DIR/postgres" -d cal` (peer auth as `hub`).
  - The app connects as role `cal` with the password from `cal/.env`. Never print `.env`.
- **The conftest loads `.env`** before reading `DATABASE_URL`, then points the app at `<db>_test`. Each test truncates, so Acacia is always user 1 and Katie user 2.
- **ruff's B008 rule** rejects `= Depends(...)` defaults. Use the `Annotated` aliases (`SessionDep`, `CurrentUser`).
- **Input normalization.** `normalize_rrule` must run on every client-supplied rule, and start/end times are truncated to whole seconds. `_clean()` in `routes/events.py` does both.
- **The DST trick.** The rrule's DTSTART is an aware datetime in the event's own zone, so dateutil steps in wall-clock time. The frontend's `minutesInto` likewise corrects for the offset change on transition days.
- **Test names are behavior sentences.** Acacia is musing about "tests as decisions" (`~/apps/TODO.md`); mention it if test or decision structure comes up.
- **The Outlook feed** (seen 2026-12-19): no Last-Modified, ETag, or Cache-Control, and the bytes change on every fetch, so the mirror diffs by UID. Windows zone names (mapped through `icalendar`'s table); all-day events as `VALUE=DATE`; RRULEs end with UNTIL; moved occurrences as RECURRENCE-ID VEVENTs; cancelled dates as EXDATE. Only PUBLIC events come through, so private Outlook events never reach cal. It spans about a year back to about five months ahead. It's real work data: never commit it, and never print titles in chat.
- **Mirrored events** (`source=outlook`): the mirror owns their facts and their exceptions (rebuilt every run), so never add per-occurrence overrides to them; salience and attendance are Acacia's, set through `PATCH /events/{id}/mirrored` (`can_adjust_mirrored`). `can_edit_event` is false for them, and Edit opens `EventForm` in its `mirrored` mode (`EventOut.adjustable`).
- **`.ics` files are gitignored** (real calendar data); only `backend/tests/fixtures/*.ics` and `backend/dev/*.ics` are allowed, and they must be made up.
