# Human Context Window

Running to-do list and handoff notes for the human side of the project. Move items to done when they're checked off or stated as done.

## Status

Phase 1 in progress (plan: `docs/plans/2026-11-14-phase-1-backend-and-web.md`). Building one step at a time, with a check from you after each.

## Next time

Phase 1, Step 1 check: start the dev database and API, hit `/health`, run the seed script. Instructions are in the To do list below.

## To do

- [x] **Let your user run Docker** (needed for Step 1's check, and for the tests). Right now `docker` says "permission denied" because you're not in the `docker` group. Run `sudo usermod -aG docker $USER`, then log out and back in (or run `newgrp docker` in one terminal). Heads-up: being in the `docker` group is effectively root on this machine. That's the usual tradeoff on a personal laptop, but it's your call. Rootless Docker is the alternative if you'd rather not.
- [x] **Pick passwords** for you and Katie when you run the seed script (Step 1). They're hashed before storage; the seed script prompts for them.
- [x] **Confirm or correct the default timezone.** I assumed `America/Chicago` (Appleton, WI). Tell Claude if that's wrong.
- [x] **Choose a VPS provider and register a domain** (needed by Step 9, deploy).
- [ ] **Outlook publish check** (before Phase 2): in Outlook on the web, go to Settings → Calendar → Shared calendars → "Publish a calendar." See whether it's enabled for your account and whether it'll publish "all details." If it is, the link it gives you is a secret. Don't paste it anywhere public.

## Done

- Apple Developer decision: no paid account; sideload + re-sign ourselves (2026-11-14)
- Template output styles removed from the repo (they were overriding your personal hobby/scholarly styles)
- `.gitignore` added

## Good to know

**Installing on Katie's iPhone without the App Store.** Nothing *legal* stops you. The limits come from Apple's code signing (enforced by iOS itself) and its account terms.
- *Free Apple ID:* you can install your own app on your own phone. It stops working after 7 days and has to be re-signed. There's also a small cap on apps and devices. Push notifications can't be signed on free accounts (reports mostly agree on this). Widget data sharing (App Groups) is shaky on free accounts.
  - Re-signing can be done from Linux (Sideloader, SideStore) instead of a Mac. Building the app in the first place needs macOS, but GitHub's free Mac build machines for public repos could do that.
- *Paid Developer Program ($99/yr):* installs last a year (or use TestFlight). Push works. Expo's cloud build service (EAS) builds and signs the app, so no Mac is needed.
- *Jailbreaking* is legal in the US under a Copyright Office exemption (renewed Oct 2024, runs to Oct 2027). It isn't practical on current iOS, though. It also breaks Apple's software license, which is a contract problem, not a crime.
