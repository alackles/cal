# Human Context Window

Running to-do list and handoff notes for the human side of the project. Move items to done when they're checked off or stated as done.

## Status

Phase 1 in progress (plan: `docs/plans/2026-11-14-phase-1-backend-and-web.md`). Building one step at a time, with a check from you after each. Dev and production both live on church now (DECISIONS.md, 2026-12-15).

## Next time

**Before the Step 3 check:** the database is up on church. Re-seed your logins (To do, below), since the old dev database stayed on the other machine. The dev server is running, and Claude has defined its tailnet name. It goes live once you run the one `sudo tailscale serve` line Claude wrote out (in chat, and in HANDOFF.md). After that, the walkthrough works from any device on the tailnet. Church itself can't reach its own Service addresses, so test from your phone or laptop.

**Phase 1, Step 3 check: the events API.**

1. Open `https://cal-dev.<tailnet>.ts.net/docs`, filling in your tailnet's name (the full link is in the hub CLAUDE.md registry). Click **Authorize** (top right). Put your email in *username* and your password in *password*; leave the client fields blank.
2. **Make a repeating event.** Open `POST /events` → *Try it out*, paste this, and hit Execute. It's made-up data, but it does land in your local dev database:
   ```json
   {"calendar_id": "charlie", "title": "Storytime", "start_time": "2026-11-17T10:00:00-06:00",
    "end_time": "2026-11-17T11:00:00-06:00", "recurrence_rule": "FREQ=WEEKLY;COUNT=5",
    "attendance_mode": "background"}
   ```
3. **See the occurrences.** `GET /events` with start `2026-11-01T00:00:00Z` and end `2026-12-31T00:00:00Z`. Use the Z form; a `+` in a URL turns into a space.
4. **Edit one.** Copy an occurrence's `event_id` and `original_start` into `PATCH /events/{event_id}/occurrences/{original_start}` with `{"scope": "this", "attendance_mode": "committed"}`. That's "we're going this week." Then try `"scope": "following"` with a new title on a later one, and list again.
5. **Permissions.** Make an event on `"calendar_id": "acacia"`. Click Authorize → Logout, then log in as Katie. She should see it in the list but get **403** when she edits it. She *can* edit the Charlie events.

The raw responses won't show tags or colors yet; those arrive in Step 4. Then tell Claude how it went, and whether to go on to Step 4 (tags, calendar colors, per-viewer display).

## To do

- [ ] **Choose where nightly backups go** (needed by Step 9). Somewhere off church; never the GitHub repo, which is public.

## Done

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
