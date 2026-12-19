# Human Context Window

Running to-do list and handoff notes for the human side of the project. Move items to done when they're checked off or stated as done.

## Status

Phase 1 in progress (plan: `docs/plans/2026-11-14-phase-1-backend-and-web.md`). Building one step at a time, with a check from you after each. Dev and production both live on church now (DECISIONS.md, 2026-12-15).

## Next time

**Step 9: the real calendar is ready on church; three things from you.**

1. **Publish it on the tailnet.** From your own account (`ssh acacia@church`, or `su - acacia` from a hub shell):

   ```sh
   sudo tailscale serve --service=svc:cal --https=443 http://127.0.0.1:8010
   ```

   Then open `https://cal.<tailnet>.ts.net` on your phone and log in with your usual password. Your events are all there: it's the same database you've been using.
2. **Tell Claude it works.** Then Claude moves dev onto made-up events. From that point, **dev is for trying things, and the new address is the real calendar.** Dev shows a yellow "Dev: made-up data" strip at the top so you can tell them apart. Swap your bookmark or home-screen icon to the new address.
3. **Save the backup passphrase in your password manager.** Every night an encrypted copy of the calendar goes to the private GitHub repo `alackles/cal-backups`. Without the passphrase those copies can't be opened, so your password manager's copy is the one that matters if church is ever lost. To see it: `ssh hub@church cat ~/.config/cal/backup-passphrase`.

Then send Katie the new address. She logs in with her usual password too.

## To do

- [ ] **Run the `svc:cal` serve line** and log in at the new address (see above).
- [ ] **Save the backup passphrase** in your password manager (see above).
- [ ] **Send Katie the new address.**

## Done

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
