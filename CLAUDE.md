# cal — family calendar

## What This Is

A personal family calendar app for a two-mom household (Acacia + Katie, plus toddler Charlie), intended to be used only by us, not distributed or sold as a product. It can be personalized to our specific tastes. It replaces a fragile multi-Outlook setup and has to keep Acacia's institutional Outlook calendar accurate as a side effect.

## Specifications

See @docs/SPEC.md for full specs. **Do not edit SPEC.md** -- when changes arise or decisions are made regarding the layout of the app which a human might want to know, instead add to docs/DECISIONS.md.

## Working agreement

- Exactly two users, forever. Don't build user management, invitations, multi-tenancy, or anything shaped like a product. Hardcoding the household is fine.
- "Just works" beats "robust." Prefer the simplest mechanism that meets the spec (polling before queues, last-write-wins before merge logic). Mention the fancier option in a sentence if it'd earn its keep later.
- No subscriptions or recurring fees to run our own app, and open, self-maintained tooling wins over convenience. Example: no paid Apple Developer account. We sideload and re-sign Katie's iOS app ourselves. Extra maintenance effort is an acceptable price. Exception: the VPS and domain name are acceptable paid infrastructure.
- Follow the spec's build order (phases 1–6). Each phase should end with something usable.
- Tests are sized to the stakes: recurrence expansion, timezones, and Outlook sync round-trips deserve real tests; CRUD plumbing mostly doesn't.

## Architecture Overview

**Built so far (Phase 1, in progress):**

- `backend/`: FastAPI + SQLAlchemy 2.0 (sync) + Alembic, managed with uv. `app/models.py` is the schema. `app/seed.py` creates the household. `app/recurrence.py` holds the pure recurrence/DST/split math. Routes: login (JWT), `/me`, `/calendars`, and events CRUD with This/Following/All edit scopes (`app/routes/`). Edit rights live in `app/permissions.py`. Tests: `docker compose exec api pytest`, against a separate `cal_test` database.
- `docker-compose.yml` at the root is the dev stack: Postgres 17, plus the API with live reload on `localhost:8000`.

Planned shape (from the spec, as amended in DECISIONS.md):

- **Backend** — FastAPI + PostgreSQL (SQLAlchemy/Alembic), Dockerized on a Linux VPS behind a TLS reverse proxy (nginx or Caddy, decided at Step 9). Source of truth for all calendar data.
- **Outlook mirror** (Phase 2): polls Acacia's published Outlook `.ics` link and stores the events as a read-only mirror. Nothing is pushed back to Outlook. (The spec's Graph sync was replaced; see DECISIONS.md.)
- **Clients** — one Expo (React Native) codebase → iOS (Katie), Android (Acacia), web (Acacia's Linux desktop). Widgets via expo-widgets. Reminders are local notifications on iOS (no paid Apple account), per DECISIONS.md.

Core concepts that make this app different from a stock calendar: **salience** (how much your *partner* needs to care), **attendance mode** (committed vs. background "this exists as an option"), and Charlie's calendar as a fully shared space. See the spec's "Custom Concepts" section.

Fill this section in as things actually get built; it should describe what exists, not what's planned.

## Documentation

- @docs/SPEC.md: original spec as laid out when the project began. Do not edit; keep as an artifact of what the idea started out as so the project remains grounded.
- @docs/HUMAN.md: instructions and notes for the human (Acacia) developer - leave items here when they need human input or steps (e.g. setting up the VPS, Azure app registration, testing between steps). Like a handoff document and running to-do list for the human. When the human checks items off or tells you they're done, move them from "To-Do" to "Done".
- @docs/HANDOFF.md: instructions and notes for the next Claude instance working on the project. Narrative-style, observational; anything you would want to have next time you start up without memory. Think of it like a teacher's notes for the sub or the video they show the girl at the end of 50 First Dates.
- @docs/DECISIONS.md: A running list of decisions which have a bearing on the design, as a Markdown table with four columns: date, decision, AI contribution, Human contribution. (Either contribution may be empty, if the decision was solely AI or solely human.)
- docs/plans/: Whenever you enter "plan mode" and produce a plan, when the plan is approved, save it to `docs/plans/YYYY-MM-DD-<plan-title-slug>.md`.
- README.md: Human-facing, written for both non-coders who want to understand what the tool is and how it's used, and for coders who want to fork and implement.

Freely update all these documents (except SPEC.md).

## Additional Notes

The repository will be hosted on GitHub publicly, so any private information should be .gitignored or otherwise hidden, but otherwise I don't mind people seeing the messy build process.

Things that must never be committed: `.env` files, the JWT signing secret, Azure app client secret and stored Graph refresh tokens, the APNs `.p8` key / FCM credentials, Expo/EAS tokens, database dumps, and real calendar data. Seed data and test fixtures use made-up events, not our actual schedule.
