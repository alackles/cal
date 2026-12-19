# cal

A homemade calendar app for one specific family: two moms and a toddler.

It isn't a product and isn't meant to become one. It's public because the build process might be interesting to someone, and because the ideas in it might be worth stealing.

## Why build a calendar?

We were running our household off several Outlook calendars stitched together, and it kept breaking. Things desynced, and Outlook had no way to say the things we actually needed to say to each other:

- **"This affects you."** Most of my events are just "I'm busy." A few mean "you're handling dinner alone tonight." A normal calendar shows them all the same way.
- **"This is happening, but we might not go."** Library storytime every Tuesday, the farmers market, a neighbor's open house. These are options, not commitments, and they shouldn't block time or set off reminders until we decide to go.
- **"This is our kid's, so it's both of ours."** Charlie's appointments belong to both of us equally. Either of us can add, move, or annotate them.

One of us also has a work Outlook calendar that has to stay accurate so colleagues and students can book time. So the app syncs with Outlook, but treats it as a mirror, not the home base.

## How it works (planned)

| Concept | What it means |
| --- | --- |
| **Salience** (`fyi` / `important`) | How much your *partner* needs to notice an event. It controls how the event looks on their calendar, whether it shows on their widget, and whether they get a reminder. |
| **Who's taking Charlie** | On Charlie's events, which of you is taking her: you, your wife, both, or nobody yet (shown with a "?"). It sets how the event looks to each of you, in place of salience. |
| **Attendance mode** (`committed` / `background`) | Background events show up as dashed, lighter "maybe" blocks. You can promote a single occurrence ("we're going this week") without changing the whole series. |
| **Three calendars** | One each for Acacia, Katie, and Charlie. Charlie's is fully shared. |
| **Outlook bridge** | Work events come in read-only from Outlook's published calendar link, checked every 5 minutes. Acacia sets how much each one matters to Katie, and whether it's a plan or a maybe. Later, any event can be sent to her work calendar as an emailed invite, so it counts as busy there. |

Clients: the web app, on computers and from phones' home screens, with a weekly widget through the Claude app and Web Push reminders planned. No App Store builds.

## Status

Phases 1 and 2 of 8 are done (December 2026). The household uses the web app for real. It runs on a home server, reachable only over the family's private network (Tailscale), with nightly encrypted backups. You can create and edit events, including recurring ones ("this one / this and following / all"), mark how much your wife needs to notice something, say who's taking Charlie, and keep private tags and colors. Acacia's work Outlook calendar shows up inside it, read-only, within a few minutes of a change. Next is Phase 3: a weekly widget. The whole roadmap is in `docs/DESIGN.md`.

## For coders

**Stack:** FastAPI + PostgreSQL backend, hosted on a home server and reachable only over our Tailscale network. A small job (`app/outlook.py`, on a systemd timer) that mirrors Outlook's published `.ics` feed. One Expo (React Native) codebase, built for the web.

**Running the backend:** you need [uv](https://docs.astral.sh/uv/) and a Postgres you can reach (we run 18).

1. Copy `.env.example` to `.env`. Set `JWT_SECRET` and `DATABASE_URL`. The database role needs `CREATEDB`, so the tests can create their own `<db>_test` database.
2. From `backend/`: `uv run alembic upgrade head`, then `uv run python -m app.seed`. It prompts for the two logins.
3. `uv run uvicorn app.main:app --port 8000 --reload`. The interactive API docs are at `/api/docs`; every API route is under `/api`.
4. `uv run pytest`.
5. Optional: `uv run python -m app.sample_events add` fills the current and next week with made-up events to look at; `remove` takes them out again (it only touches its own).
6. Optional: `uv run python -m app.outlook` mirrors the feed in `OUTLOOK_ICS_URL` (the example `.env` points at a made-up one); `--dry-run` only parses it and prints counts.

**Running the web app:** it's an Expo (React Native Web) app in `app/`, needing Node 22+.

- `cd app && npm install && npm run export` builds it into `app/dist/`, and the API process then serves it at `/`. Rebuild after changes; no restart needed.
- For live reload while working on it: `EXPO_PUBLIC_API_URL=http://127.0.0.1:8000/api npm run web` (Metro on :8081, which is already in the API's CORS list).
- `npm run typecheck` before committing.

**Repo layout:**

- `docs/DESIGN.md`: what's true about the design right now, kept short
- `docs/SPEC.md`: the original spec, frozen on purpose so you can see where the idea started
- `docs/DECISIONS.md`: every design decision since then, whether a human or the AI made it, and sometimes what we expect to happen
- `docs/HUMAN.md`: the human developer's to-do list
- `docs/HANDOFF.md`: notes the AI leaves for its next session
- `docs/plans/`: approved implementation plans
- `CLAUDE.md`: instructions for Claude Code, which does most of the typing here

**Forking:** almost everything is hardcoded for our two-person household, deliberately. If you fork it, plan to rip out the assumptions about who the users are. The salience and background-event ideas should carry over to other households fine.
