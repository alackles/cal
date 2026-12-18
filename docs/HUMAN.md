# Human Context Window

Running to-do list and handoff notes for the human side of the project. Move items to done when they're checked off or stated as done.

## Status

Phase 1 in progress (plan: `docs/plans/2026-11-14-phase-1-backend-and-web.md`). Building one step at a time, with a check from you after each. Dev and production both live on church now (DECISIONS.md, 2026-12-15).

## Next time

**New: FYI / Important, and who's taking Charlie.** Try this when you have a minute (reload the page first):

- **A new event of yours** starts as **FYI**, and "For your wife" offers only FYI and Important. Aware is gone.
- **A new event on Charlie's calendar** shows **Taking Charlie: Me / Katie** instead. Leave both unchecked and it shows to both of you with a **"?"**. Check one or both to say who's taking her.
- **Sign in as Katie** to see the other side: an event only you're taking her to looks faded to Katie, and one nobody's taking her to has the "?" for her too.
- **One week different:** on a repeating Charlie event, edit one occurrence, change who's taking her, Save, and pick **This one**.
- **Hiding Charlie** now hides only the events your wife is taking her to. Yours and the undecided ones stay. Hiding your own calendar still keeps your Important events.
- The **"?" guide** has the new wording.

**Step 7 is ready: enter your real calendar** at `https://cal-dev.<tailnet>.ts.net/`. The made-up events are gone, so it starts empty.

- **Making events:**
  - **+ New** (or the `n` key) starts one at the next hour.
  - Clicking an empty half hour in the week or day view starts one at that time.
  - Clicking the **all day** row starts an all-day event on that day.
- **Your own and Charlie's events only.** Sign in as Katie to enter hers.
- **Skip work meetings.** Your Outlook calendar gets mirrored in Phase 2, and hand-entered copies would show up twice.
- **Clicking an event** opens its details: Edit, Delete, and for a "maybe", **Make this one a plan**.
- **Repeating events:** saving or deleting asks This one / This and following / All of them.
- **On the form:** Esc cancels, and Ctrl+Enter saves.
- **Traveling:** if your device isn't on Chicago time, a notice says times are shown in your device's zone. All-day events keep their dates.
- **Tags and calendar colors** come in Step 8. You can tag these events then.
- **Anything odd, bring it to Claude.** Bugs get fixed straight away. Anything that changes how it should work comes back to you as a question.

Your events are copied every night at about 3:30 AM to a folder on church, kept for two weeks. That guards against mistakes, not against church itself failing.

## To do

- [ ] **Enter the household's real events** (yours, Charlie's, and Katie's as Katie), and report what goes wrong or feels slow.
- [ ] **Choose where nightly backups go** (needed by Step 9). Somewhere off church; never the GitHub repo, which is public. A copy already stays on church each night.

## Done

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
