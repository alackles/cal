# Human Context Window

Running to-do list and handoff notes for the human side of the project. Move items to done when they're checked off or stated as done.

## Status

Phase 1 in progress (plan: `docs/plans/2026-11-14-phase-1-backend-and-web.md`). Building one step at a time, with a check from you after each.

## Next time

**Phase 1, Step 1 check.** The dev stack is already running (I started it). From the repo root:

1. Open http://localhost:8000/health. You should see `{"status":"ok"}`.
2. Seed the household. It prompts for each person's login email and password:
   `docker compose exec api python -m app.seed`
3. Optional: open http://localhost:8000/docs. It only has `/health` for now. The rest of the API arrives in Steps 3–4.
4. Optional: make a real `.env`: `cp .env.example .env`, then set `JWT_SECRET` (the command to generate one is in the file). This isn't needed until Step 3.

Stop the stack with `docker compose down`. Your data survives in a Docker volume; `docker compose down -v` wipes it.

Then tell Claude whether it worked, and whether to go on to Step 2 (recurrence math + tests).

## To do

- [x] **Outlook publish check** (before Phase 2): in Outlook on the web, go to Settings → Calendar → Shared calendars → "Publish a calendar." See whether it's enabled for your account and whether it'll publish "all details." If it is, the link it gives you is a secret. Don't paste it anywhere public.
- [ ] **Choose a domain** for the calendar.

## Done

- Added yourself to the `docker` group (2026-11-15). Terminals opened before that need a re-login, or `newgrp docker`.
- Picked passwords for the seed script (2026-11-15). They go in when you run it; see "Next time."
- Default timezone `America/Chicago` ticked (2026-11-15).
- VPS provider chosen (2026-11-15).
- Apple Developer decision: no paid account; sideload + re-sign ourselves (2026-11-14)
- Template output styles removed from the repo (they were overriding your personal hobby/scholarly styles)
- `.gitignore` added

## Good to know

**Installing on Katie's iPhone without the App Store.** Nothing *legal* stops you. The limits come from Apple's code signing (enforced by iOS itself) and its account terms.
- *Free Apple ID:* you can install your own app on your own phone. It stops working after 7 days and has to be re-signed. There's also a small cap on apps and devices. Push notifications can't be signed on free accounts (reports mostly agree on this). Widget data sharing (App Groups) is shaky on free accounts.
  - Re-signing can be done from Linux (Sideloader, SideStore) instead of a Mac. Building the app in the first place needs macOS, but GitHub's free Mac build machines for public repos could do that.
- *Paid Developer Program ($99/yr):* installs last a year (or use TestFlight). Push works. Expo's cloud build service (EAS) builds and signs the app, so no Mac is needed.
- *Jailbreaking* is legal in the US under a Copyright Office exemption (renewed Oct 2024, runs to Oct 2027). It isn't practical on current iOS, though. It also breaks Apple's software license, which is a contract problem, not a crime.
