# Human Context Window

Running to-do list and handoff notes for the human side of the project. Move items to done when they're checked off or stated as done.

## Status

Phases 1–3 done (2026-12-18, 2026-12-19, 2026-12-19). The roadmap is in DESIGN.md; Phase 4, the Household calendar, is next. Building one step at a time, with a check from you after each.

## Next time

The real calendar is at `https://cal.<tailnet>.ts.net`. The other address (`cal-dev`) is for trying things: it has made-up events (including a made-up Outlook calendar) and a yellow "Dev: made-up data" strip. Your passwords are the same on both.

- **Your work Outlook calendar** is copied in every 5 minutes. Change work events in Outlook. In cal, Edit only sets whether Katie sees one as FYI or Important, and whether it's a plan or a maybe. Settings → Outlook says when it last updated; the calendar warns you if it falls more than 30 minutes behind. Private Outlook events don't come through.
- Don't enter work meetings by hand; they'd show twice.
- Bug fixes go live as soon as Claude has fixed and checked them. New features show up on dev first, and go live after you've checked them there.
- Every night at about 3:30 AM the calendar is copied: one plain copy on church (kept two weeks), and one encrypted copy in the private repo `alackles/cal-backups`.

What's next:

- **Now:** a month view (Katie's request), on dev for you to check.
- **4.** The shared Household calendar.
- **5.** The web app on the home screen.
- **6.** Notifications (Web Push).
- **7.** Email on church (a domain you own, on a plain mail host), and "Send to work calendar".
- **8.** Transitions, if they bother us.

## To do

- **Check the month view on dev** (`https://cal-dev.<tailnet>.ts.net/month`), on your phone and your computer. Hand it to Katie too, if you can. Things to try:
  - January 6 is crowded on purpose, and Aunt June visits January 7–12.
  - On your phone, tap any day. On a computer, click an event, a date, and an empty spot.
  - Phones: the Day / Week / Month / List buttons now have their own row in every view. Is that too much height?
  - Can you tell whose events are whose without the letters?

## Done

- Approved the month view's plan (2026-12-30): color instead of A/K/C letters, one bar for multi-day events, and arrows rather than a month strip.
- Happy with how the widgets look, and the fiddly UI changes are done (2026-12-30). Next up: the month view.
- **Phase 3 done** (2026-12-19). Built the widget in the Claude app from Claude's brief: "It works, and Katie really likes it!"
- Phase 3, Step 1 check (2026-12-19): "Everything looks good." Released; the widget's feed is live. Titles stay visible on a locked phone.
- Approved the Phase 3 plan (2026-12-19): iPhone first, a Claude app chat builds the widget from Claude's brief, rows open their event and the title opens the calendar, the TV's A/K/C colors.
- **Phase 2 done** (2026-12-19). Checked your real work events on production: "It looks great."
- Phase 2, Step 3: released (2026-12-19). The mirror runs on production every 5 minutes.
- Phase 2, Step 2 check (2026-12-19): asked for FYI/Important and Plan/Maybe to sit under Edit like everything else (done); otherwise "looks great". Gave the go-ahead to release.
- Phase 2, Step 1 check (2026-12-19): "It looks great." The mirror job reads the made-up feed correctly on dev.
- Approved the Phase 2 plan (2026-12-19): polls every 5 minutes, work events arrive as Plans, "last updated" in Settings with a warning only when stale, and you check the real work events on production. Chose your own domain on a plain mail host for church's email, and moved it and "Send to work calendar" to Phase 7.
- Outlook freshness test (2026-12-19): link in `.env`; your test event showed up in the feed within about a minute, and moving and deleting it within 30 seconds.
- Look-ahead audit (2026-12-19). Roadmap rewritten: no native app builds (home-screen web app, widgets through the Claude app), Web Push only, no offline mode or onboarding, Claude always an acceptable subscription, you set salience on your work events, and no separate testing step for Katie.
- Saved the backup passphrase in your password manager, and sent Katie the new address (2026-12-18).
- Phase 1, Step 9 check: done (2026-12-18). You ran the serve line and logged in on the real calendar: "It works!" **Phase 1 is done.**
- Chose Step 9's details (2026-12-18): encrypted nightly copies in a private GitHub repo (a stopgap until whole-machine backups to your office drives), dev on made-up events once production takes over, and bug fixes going live straight away while new features wait for your check on dev.
- Phase 1, Step 8 check: done (2026-12-18). A few fiddly UI changes to look at later, alongside the shared calendar in Phase 2.
- Chose Step 8's details (2026-12-18): swatches rather than any color, a gear in place of the theme button (theme and Log out move into Settings), and "New tag…" in the event's tag dropdown.
- Entered the household's real events (2026-12-18); you'll keep using it and reporting issues.
- Phase 1, Step 7 check: done (2026-12-18). Real events entered; the salience / taking-Charlie change looks great. Decided to keep the browser's time picker for now, and to leave the "meta layer" calendar for Phase 2.
- Agreed to the corrected hide rule (Important stays on your own and Katie's calendars; on Charlie's, yours and undecided stay), and the salience / taking-Charlie change was built (2026-12-18).
- Decided two-level salience and "who's taking Charlie" (2026-12-18). The plan is in `docs/plans/`.
- Form reworked after your first try: one line each for start and end, and repeat as a dropdown (2026-12-18).
- Started Step 7 (2026-12-18): agreed to enter real events in dev, with production taking over that database at Step 9, and chose the form's details (details view first, + New and click-to-create, no drag, the browser's own pickers, "every N" repeats, no "second Tuesday", Chicago with a notice when the device is elsewhere).
- Asked for upcoming-only today and a theme button, now built (2026-12-18).
- Asked for a list view (phones open on it) and a per-account 12h/24h clock, now built (2026-12-18).
- Phase 1, Step 6 look: "looks really good at a current pass"; asked for calendar toggles and a hidden key, now built (2026-12-18).
- Phase 1, Steps 4–6 built by Claude straight through, at your request (2026-12-17).
- Phase 1, Step 3 check: done by Claude instead of you, at your request (2026-12-17). It covered your walkthrough plus edge cases: 43 checks against the live dev API, acting as both of you, and all passed. The findings are in HANDOFF.md.
- Dev API live on the tailnet as `svc:cal-dev`; you ran the serve line (2026-12-17).
- Re-seeded both dev logins on church (2026-12-17).
- Installed Postgres on church (2026-12-17). Claude runs its own copy as `hub`; the system `postgresql.service` stays off.
- Hosting decided: church on the tailnet, not a VPS. Katie is fine running Tailscale on her phone. The domain to-do is dropped (2026-12-15).
- Phase 1, Step 2 check passed: recurrence test names reviewed and approved (2026-11-15).
- Added yourself to the `docker` group (2026-11-15). Terminals opened before that need a re-login, or `newgrp docker`.
- Phase 1, Step 1 check passed: `/health` OK, and the seed created both logins (2026-11-15).
- Default timezone `America/Chicago` confirmed (2026-11-15).
- VPS provider chosen: Hetzner (2026-11-15).
- Outlook publish check: publishing is enabled and can include all details (2026-11-15). The link is a secret; it'll go in `.env` in Phase 2.
- Apple Developer decision: no paid account; sideload + re-sign ourselves (2026-11-14)
- Template output styles removed from the repo (they were overriding your personal hobby/scholarly styles)
- `.gitignore` added

## Good to know

**Installing on Katie's iPhone without the App Store.** Nothing *legal* stops you. The limits come from Apple's code signing (enforced by iOS itself) and its account terms.
- *Free Apple ID:* you can install your own app on your own phone. It stops working after 7 days and has to be re-signed. There's also a small cap on apps and devices. Push notifications can't be signed on free accounts (reports mostly agree on this). Widget data sharing (App Groups) is shaky on free accounts.
  - Re-signing can be done from Linux (Sideloader, SideStore) instead of a Mac. Building the app in the first place needs macOS, but GitHub's free Mac build machines for public repos could do that.
- *Paid Developer Program ($99/yr):* installs last a year (or use TestFlight). Push works. Expo's cloud build service (EAS) builds and signs the app, so no Mac is needed.
- *Jailbreaking* is legal in the US under a Copyright Office exemption (renewed Oct 2024, runs to Oct 2027). It isn't practical on current iOS, though. It also breaks Apple's software license, which is a contract problem, not a crime.
