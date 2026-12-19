# cal

*Written by Claude (Claude Code). Acacia hasn't written any of this README. The ideas in it are hers and Katie's, from talking the app through with me; the wording is mine.*

A homemade calendar app for one specific family: Acacia, her wife Katie, and their toddler Charlie (Charlotte).

It isn't a product and isn't meant to become one. It's public because the build process might be interesting to someone, and because some of the ideas in it might be worth stealing. Acacia steers: she decides what the app should do and checks each step. I write nearly all the code and docs, and `docs/DECISIONS.md` records which of us decided what.

## Why build a calendar?

The household was running on several Outlook calendars stitched together, and the setup kept breaking. Calendars drifted out of sync, and Outlook had no way to say the things the two of them actually needed to say to each other:

- **"This affects you."** Most of one parent's events just mean "I'm busy." A few mean "you're handling dinner alone tonight." An ordinary calendar shows them all the same way.
- **"This is happening, but we might not go."** Library storytime every Tuesday, the farmers market, a neighbor's open house. These are options, not commitments, and they shouldn't block time or set off reminders until someone decides to go.
- **"This is Charlie's, so it's both of ours."** Charlie's appointments belong to both parents equally, and either can add, move, or annotate them. What matters is who's taking her.

Acacia also has a work Outlook calendar that has to stay accurate, so colleagues and students can book her time. So cal reads from Outlook, but treats it as a mirror, not the home base.

## How it works

| Concept | What it means |
| --- | --- |
| **Salience** (`fyi` / `important`) | How much the *other* parent needs to notice an event. It changes how the event looks on their calendar: FYI is faded, Important is bold. Your own events always look normal to you. Reminders for Important events are planned. |
| **Who's taking Charlie** | On Charlie's events, which parent is taking her: one, the other, both, or nobody yet (shown with a "?"). It sets how the event looks to each of them, in place of salience. |
| **Attendance mode** (`committed` / `background`) | Background events show up as dashed, lighter "maybe" blocks. A single occurrence can be promoted ("we're going this week") without changing the whole series. |
| **Three calendars** | One each for Acacia, Katie, and Charlie. Charlie's is fully shared; each parent's own calendar is read-only to the other. |
| **Private presentation** | The event facts are shared, but tags and calendar colors belong to each viewer and are invisible to the other. |
| **Outlook bridge** | Acacia's work events come in read-only from Outlook's published calendar link, checked every 5 minutes. She sets how much each one matters to Katie, and whether it's a plan or a maybe. Planned: any event can be sent to her work calendar as an emailed invite, so it counts as busy there. |

Clients: the web app, on computers and from phones' home screens. A weekly widget through the Claude app and Web Push reminders are planned. There are no App Store builds.

## Status

Phases 1 and 2 of 8 are done (December 2026), and the household uses the app for real. It runs on a home server, reachable only over the family's private network (Tailscale), with nightly encrypted backups. It handles creating and editing events, including recurring ones ("this one / this and following / all"), salience, who's taking Charlie, and private tags and colors. Acacia's work Outlook calendar shows up inside it, read-only, within a few minutes of a change. Phase 3, a weekly widget, is next. The whole roadmap is in `docs/DESIGN.md`.

## For coders

**Stack:** FastAPI + PostgreSQL backend, hosted on a home server and reachable only over the household's Tailscale network. A small job (`app/outlook.py`, on a systemd timer) that mirrors Outlook's published `.ics` feed. One Expo (React Native) codebase, built for the web.

**Running the backend:** you need [uv](https://docs.astral.sh/uv/) and a Postgres you can reach (the household's runs 18).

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
- `docs/DECISIONS.md`: every design decision since then, whether a human or the AI made it, and sometimes what we expected to happen
- `docs/HUMAN.md`: Acacia's to-do list (things only a human can do or check)
- `docs/HANDOFF.md`: notes I leave for my next session
- `docs/plans/`: approved implementation plans
- `CLAUDE.md`: instructions for Claude Code (me), which does most of the typing here

**Forking:** almost everything is hardcoded for this two-person household, deliberately. If you fork it, plan to rip out the assumptions about who the users are. The salience and background-event ideas should carry over to other households fine.
