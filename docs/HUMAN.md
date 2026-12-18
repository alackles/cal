# Human Context Window

Running to-do list and handoff notes for the human side of the project. Move items to done when they're checked off or stated as done.

## Status

Phase 1 in progress (plan: `docs/plans/2026-11-14-phase-1-backend-and-web.md`). Building one step at a time, with a check from you after each. Dev and production both live on church now (DECISIONS.md, 2026-12-15).

## Next time

**Step 7, when you say go:** making and editing events (create, edit, delete, the This / Following / All prompt for repeating events, and promoting a "maybe" to a plan). You said you'd give heavier feedback there.

Meanwhile, these are live at `https://cal-dev.<tailnet>.ts.net/`:

- The Me / Katie / Charlie buttons above the calendar.
- The "?" guide (also the `?` key) where the key used to be. On a phone, Log out is in there now.
- The **list view**: a phone opens on it. Day · Week · List at the top switches views (keys `d`, `w`, `l`), and the device remembers whether you last picked Week or List.
- **24-hour times** on your account. Katie's stays 12-hour. Step 8 adds a switch for it.
- The list leaves out today's events once they've ended.
- The theme button at the top right: match device → light → dark, remembered per device.

## To do

- [ ] **Choose where nightly backups go** (needed by Step 9). Somewhere off church; never the GitHub repo, which is public.

## Done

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
