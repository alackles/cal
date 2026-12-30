# Design: what's true now

*Edited in place. Keep it under ~100 lines; when it fills up, cut what no longer constrains the code. A date in brackets points at the DECISIONS.md row with the who and why. History lives there and in git, not here.*

## What this is

A calendar for one household: Acacia, Katie, and their toddler Charlie (Charlotte; she/her). Exactly two users, forever. It replaces a fragile multi-Outlook setup. Acacia's work Outlook calendar shows up inside it as a read-only mirror.

## Core concepts (the reason the app exists)

- **Salience** (`fyi` / `important`, default `fyi`): how much the *partner* needs to notice one of your events. It changes how events *look* only in the partner's view, where FYI is faded and Important is bold with "!"; your own always show in full. Titles always show [2026-11-14]. Hiding a calendar hides only its FYI events [2026-12-18]. Charlie's events ignore it.
- **Who's taking Charlie** (`takers`, user ids; empty = undecided, the default) [2026-12-18]: Charlie's events have this instead of a salience. Yours look full, your wife's alone look faded, and undecided ones are full to both with a "?". It can differ for one occurrence. Hiding Charlie's calendar keeps the ones you're taking her to and the undecided ones. Stored only on her calendar; moving an event off it clears it.
- **Attendance mode** (`committed` / `background`): background events are options ("storytime exists"). They're drawn dashed and lighter, and don't block time or remind. One occurrence can be promoted to committed without touching the series.
- **Three calendars:** Acacia's, Katie's, and Charlie's. Charlie's is fully shared. Your partner's events are read-only to you [2026-11-14].
- **Facts are shared; presentation is private.** Event fields are the same for both users. Tags and calendar colors are per-viewer and invisible to the partner [2026-11-14].
  - Tags are buckets. Each viewer puts an event in at most one of their own tags. A tag covers the whole series, never a single occurrence.
  - Each viewer picks a color for each of the three calendars; that's the fill for untagged events.
  - Tag sets the fill color; salience and attendance keep weight, border, and dashes.
- **Recurring edits** offer This one / This and following / All. "Following" splits the series. A timing change drops per-occurrence exceptions [2026-11-15].

## Principles

- "Just works" beats "robust." The simplest mechanism that meets the need: polling before queues, last-write-wins before merging.
- No subscriptions or fees to run our own app. Open, self-maintained tooling over convenience, even at extra maintenance cost [2026-11-14]. Exception: a Claude subscription is always acceptable (`claude -p`, Claude widgets) [2026-12-19].
- On a home server, simple beats resilient: no offline mode; when church is down, the calendar is down [2026-12-19].
- Tests are sized to the stakes: recurrence, timezones, permissions, tag privacy, and Outlook round-trips get real tests; CRUD plumbing doesn't. Test names are plain-English sentences about behavior.
- The repo is public. No secrets, no real calendar data, no tailnet hostnames.

## Non-goals

- User management, invitations, sharing beyond the two of us, anything product-shaped.
- Microsoft Graph or an Azure app. The only writes to Outlook are emailed invites for events marked "Send to work calendar" [2026-12-19].
- A paid Apple Developer account [2026-11-14], and native app builds at all. Phones use the web app from the home screen; widgets come through the Claude app [2026-12-19].
- Any notification channel but Web Push [2026-12-19].
- Public internet exposure. The app lives on the tailnet only [2026-12-15].
- Importing Outlook categories as tags.
- User-defined calendars beyond the three.

## Architecture (built)

- `backend/`: FastAPI + SQLAlchemy 2.0 (sync) + Alembic, managed with uv.
  - `app/models.py` is the schema. Enums are VARCHAR + CHECK. `event_tags` has a composite FK so the database refuses filing an event under someone else's tag.
  - `app/recurrence.py`: pure recurrence math. Expansion runs in the event's own IANA timezone (default `America/Chicago`), so wall-clock times hold across DST.
  - `app/routes/`: everything under `/api`. Login (JWT, form post), `/me` (and `PATCH /me` for your own preferences), `/calendars`, events CRUD with all three edit scopes, tags, and per-viewer calendar colors.
  - `app/display.py`: the per-viewer `display` block on every occurrence (color, own tag, treatment, dashed, editable, source badge). It reads only the viewer's own rows.
  - `app/permissions.py`: who may edit what. Anything else that needs edit rights calls it.
  - `app/outlook.py` [2026-12-19]: the Outlook mirror. Parses the feed (`icalendar`; Windows zones mapped to IANA), reconciles `source=outlook` rows by UID (facts only; salience and attendance set on insert), rebuilds their exceptions from RECURRENCE-ID and EXDATE, and records each run in `sync_status`. A failed, non-calendar, or empty feed changes nothing. `--dry-run` parses and prints counts only.
  - `app/routes/widget.py` [2026-12-19]: `GET /api/widget/{acacia,katie}`, the weekly widget's feed. No login (the tailnet is the gate); the next 7 days, shared facts only, with `treatment` as that person sees it.
  - `app/tv.py` [2026-12-19]: today's events for Windowsill, the TV's home screen. Writes `cal.json` and pushes it onto the TV over adb when it changed (`cal-tv.timer`, every 5 minutes, production only). All three calendars, every event in full: the TV has no viewer.
  - Times are stored as UTC instants, truncated to whole seconds. All-day events run local midnight to local midnight, end exclusive.
- `backend/tests/`: pure recurrence tests, plus API tests against Postgres in a separate `<db>_test` database.
- `app/`: the Expo app (SDK 58, Expo Router, TypeScript, TanStack Query). Web only so far. The API process serves its static export at `/` (the API is under `/api`).
  - `src/app/` holds routes, guarded by sign-in state with `Stack.Protected`: login, the week view at `/` (`?week=` picks the week), and `/day/[date]`. Both share `components/CalendarGrid.tsx`; `EventBlock.tsx` turns an occurrence's `display` block into a look [2026-12-17]. Calendar toggles hide calendars per device (`lib/hidden.ts`); a "?" guide explains the treatments. A list view (`/list`, the next 7 days) is the phone default; `lib/agenda.ts` shapes it as plain data so widgets can reuse it [2026-12-18]. The month view (`/month?month=2027-01`, `components/MonthGrid.tsx`) lays out six weeks; `lib/month.ts` decides the bars, the lanes, and what a full day leaves out. No A/K/C letters there, by decision [2026-12-30].
  - Events [2026-12-18]: clicking one opens `/event/[id]?at=` (details, with Edit, Delete, and making a maybe a plan); `/event/new` and `/event/[id]/edit` share `components/EventForm.tsx`. `lib/eventForm.ts` turns the form into API calls, including which edit scope; `lib/repeat.ts` maps the repeat picker to and from RRULEs. Saving or deleting a repeating event asks This one / This and following / All.
  - Times follow each account's own clock (12h or 24h, `users.clock`), through `useFmt()` [2026-12-18]. The form's date and time pickers are the browser's own, so they follow the device's format instead.
  - Timed events are drawn in the device's zone; a notice shows when that isn't Chicago. All-day events keep their own dates anywhere (`lib/zones.ts`) [2026-12-18].
  - Outlook events [2026-12-19]: on Acacia's own, Edit opens `EventForm` in its `mirrored` mode, where only FYI / Important, Plan / Maybe, and the tag can change, for the whole series (`/events/{id}/mirrored`, `EventOut.adjustable`). `components/OutlookNotice.tsx` warns on the calendar only when the mirror is over 30 minutes behind (`GET /api/outlook/status`); Settings always shows when it last updated.
  - Settings (`/settings`, the gear top right) [2026-12-18]: calendar colors and tags, both from a fixed set of swatches (`theme/swatches.ts`); the account's 12h/24h clock; this device's theme; Log out. Tags are picked on the event form and the details view (`components/TagPicker.tsx`, with "New tag…" in place); a tag change saves on its own, before any other edit.
  - Per-device view settings, all in localStorage: hidden calendars, Week, Month or List as the opening view, and the theme (match device, light, dark) [2026-12-18]. Today's section of the list leaves out events that have ended [2026-12-18]. `src/lib/` is the API client, the login token store (localStorage), and auth. `src/theme/` has light and dark tokens; every text pair clears WCAG AA.
- **Database:** Postgres 18 on church, in the `hub` account's own cluster: one user service (`postgres.service`, its unit tracked in the hub repo) shared by hub apps. cal has its own `cal` role and database. TCP on 127.0.0.1 only, with password auth, because other accounts share the box. No Docker [2026-12-15].

## Architecture (running, and planned)

- **Hosting:** everything runs on `church`, the household's Arch server, as user-level services of the `hub` account. Production is the Tailscale Service `svc:cal`; dev is `svc:cal-dev`. Both are tailnet-only, with TLS from Tailscale. No VPS, domain, or reverse proxy [2026-12-15].
- **Production** [2026-12-18]: user service `cal` (127.0.0.1:8010, `svc:cal`), run from its own clone at `~/srv/cal`, so only pushed code goes live. `deploy/release.sh` ships a commit: install, build, copy the database, migrate, restart, health check. It keeps the `cal` database, which holds the real events; dev uses `cal_dev`, with made-up events only, and shows a "Dev: made-up data" strip. Bug fixes go live once fixed and checked; new features after Acacia checks them on dev.
- **Backups** [2026-12-18]: nightly at about 3:30 AM (`deploy/backup.sh`, `cal-backup.timer`). A plain copy stays on church for 14 days; an encrypted one (gpg, AES-256) goes to the private repo `alackles/cal-backups`. The passphrase is on church and in Acacia's password manager. A stopgap until whole-machine backups.
- **Outlook mirror** (Phase 2, live 2026-12-19): poll Acacia's published `.ics` link (a secret, in `.env`). Events are stored with `source=outlook` and the feed's UID in `external_uid`, so tags survive re-polls. The facts are read-only; Acacia sets their salience and attendance, which survive re-polls, for a whole series only [2026-12-19]. Polled every 5 minutes by a production-only timer; everything arrives as a Plan; dev mirrors a made-up feed [2026-12-19, plan].
- **Send to work calendar (Phase 7):** a switch on every event, for both of us, on any event (no edit rights needed, like tags). On, cal emails Acacia's work address an invite with the real title; edits send updates, off or delete sends a cancellation. The mirror must recognize these and not pull them back in [2026-12-19]. Needs email on church: a domain we own on a plain IMAP/SMTP mail host [2026-12-19].
- **Clients:** the Expo codebase, built for the web only. Phones run it from the home screen [2026-12-19].

## Roadmap

Replaces SPEC.md's build order [2026-12-19]; the widget moved up the same day. Each phase starts with a plan for Acacia's approval.

- **2. Outlook mirror.** Done 2026-12-19 (`docs/plans/2026-12-19-phase-2-outlook-mirror.md`).
- **3. A weekly widget through the Claude app** (the next 7 days). Done 2026-12-19 for Katie's iPhone (`docs/plans/2026-12-19-phase-3-weekly-widget.md`; brief in `docs/widget/`); Acacia's Android widget, on the same feed, followed. It fetches on the phone, from a login-free, read-only endpoint that returns shared facts only, no tags or private colors [2026-12-19]. Your wife's FYI events show, faded as in the web app. One widget per phone: the iPhone and Android builders make separate widgets, with different code, and both fetch on the phone.
- **4. The Household calendar** (family visiting, holidays, maybe `town/`'s picks), a shared meta layer with its own plan and mockups. No salience. Committing to a town event marks it visually; the mockups decide how [2026-12-19]. It undoes the "three calendars" non-goal, so it needs its own decision.
- **5. Home-screen web app:** manifest and icon, plus the phone fixes (44pt touch targets).
- **6. Notifications over Web Push:** a push-only service worker, an interface for `reminder_minutes`, alerts for your wife's Important events. Charlie reminders go to both of us [2026-12-19].
- **7. Email on church, and "Send to work calendar"** [2026-12-19]: a domain we own on a plain mail host, then the switch. Includes a round-trip test of whether Exchange keeps cal's UID in the published feed.
- **8. Transitions,** if they ever bother us.
- **Someday:** natural-language quick-add (`claude -p`). (The TV's "today" pane is built [2026-12-19].)

## Where things stand

Phases 1–3 are done (2026-12-18, 2026-12-19, 2026-12-19): production runs as `svc:cal`, holds the real events, mirrors Acacia's work Outlook every 5 minutes, and feeds a weekly widget on Katie's iPhone. The drift notes against SPEC.md are in DECISIONS.md. Phase 4 (the Household calendar) is next. See HANDOFF.md for the next action.
