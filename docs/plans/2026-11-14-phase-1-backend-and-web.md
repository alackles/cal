# Phase 1 Plan: Backend + Web App (core loop)

_Planned 2026-11-14. On approval, save as `docs/plans/2026-11-14-phase-1-backend-and-web.md`._

## Context

The repo has docs only, no code yet. Phase 1 (see `docs/SPEC.md` → Build Order) delivers the core loop: a FastAPI + PostgreSQL backend and a web calendar. Acacia can create and see events in a browser. Both users can edit Charlie's events.

Phase 1 also includes things added since the spec (all in `docs/DECISIONS.md`):
- **Private per-viewer tags:** one bucket per event per viewer, series-level, with the tag interface shipping now.
- **Per-viewer calendar colors.**
- **Partner titles always visible.**

A fresh Claude instance will execute this. Read `CLAUDE.md`, `docs/HANDOFF.md`, and `docs/DECISIONS.md` first. **Work one step at a time.** Each numbered step below ends with a checkpoint where Acacia tests or approves before the next one starts.

## Decisions made while planning (log in DECISIONS.md in Step 0)

| Decision | Who |
|---|---|
| Web app is **Expo (React Native Web) from day one**, so Phase 3 is build setup rather than a rewrite. | Claude recommended and explained the tradeoff; Acacia chose it. |
| Recurring edits offer **This one / This and following / All**. | Acacia (Claude had recommended only This/All). |
| **Each viewer picks colors for all three calendars** in their own view. These are untagged-event defaults, private like tags. Replaces the spec's single per-user color. | Claude proposed; Acacia chose. |
| **Partner's events are read-only** to you: you edit your own calendar plus Charlie's. You can still tag partner events privately. | Claude proposed (spec reading); Acacia chose. |
| Events store an IANA **timezone**, so recurrences keep wall-clock time across DST. Default `America/Chicago` (**unconfirmed**: Claude assumed it from Lawrence University's location). | Claude (convention). |

Judgment call still open, to raise at Step 9: **Caddy vs. nginx**. The spec says nginx + Let's Encrypt. Caddy does automatic TLS in a 5-line config file, so it's simpler. Recommend Caddy; ask Acacia first.

## Repo layout

```
backend/          FastAPI app (uv-managed), Alembic, tests
  app/  models.py  schemas.py  recurrence.py  display.py  auth.py  routes/  seed.py
  migrations/
  tests/
app/              Expo app (TypeScript, Expo Router). Web target in Phase 1
deploy/           docker-compose.prod.yml, Caddyfile
docker-compose.yml  (dev: postgres + api)
.env.example      (committed; real .env is gitignored)
```

Conventions:
- Python: uv, ruff, pytest, SQLAlchemy 2.0, `python-dateutil` for RRULE parsing and expansion, PyJWT, argon2-cffi.
- Frontend: TypeScript, Expo Router, TanStack Query for fetching and caching. Theme tokens (light/dark) from the start so dark mode isn't a retrofit. Styling polish waits for Phase 6.

## Data model

- **users**: `id, name, email, password_hash`. Exactly two rows, created by `python -m app.seed`.
- **calendars**: three fixed rows `acacia | katie | charlie`, each with a nullable `owner_user_id` (null = shared).
- **events**: the spec's fields, with these changes:
  - add `timezone` (IANA)
  - replace `outlook_event_id`/`sync_direction` with `source` (`app` | `outlook`) and nullable `external_uid` (for the Phase 2 calendar-link mirror; a stable ID so tags survive re-polls)
  - keep `reminder_minutes` (used in Phase 5)
  - all-day events store local midnight in the event's timezone, with an exclusive end
- **event_exceptions**: `event_id, original_start (UTC), is_cancelled`, plus nullable overrides: `title, description, location, start_time, end_time, all_day, attendance_mode, salience`. Unique on `(event_id, original_start)`. "Promote background for this occurrence" = an exception with `attendance_mode=committed`.
- **tags**: `id, user_id, name, color, sort_order`. Unique `(user_id, name)`.
- **event_tags**: `user_id, event_id, tag_id`.
  - Primary key `(user_id, event_id)`, which enforces one bucket per event per viewer.
  - The tag must belong to `user_id`.
  - It's keyed on the series event, so it applies to all recurrences by construction.
  - Deleting a tag or an event cascades.
- **viewer_calendar_colors**: `user_id, calendar_id, color`. Seeded with defaults from a warm, muted palette.

## Recurrence (`backend/app/recurrence.py`, pure functions; the gnarly part)

- **Expansion:** parse the RRULE with dateutil. Start it from the event's *local* time in its timezone, then localize each occurrence. 9am stays 9am across DST. Return occurrences overlapping `[window_start, window_end)`, then apply exceptions: skip cancelled ones, merge overrides.
- **Occurrence identity:** `(event_id, original_start_utc)`.
- **Edit "This one":** upsert an exception.
- **Edit "All":** update the series.
- **Edit "This and following" at occurrence T** (if T is the first occurrence, treat it as "All"):
  1. Cap the old series with `UNTIL` just before T. If the rule used `COUNT`, subtract the occurrences that came before T.
  2. Create a new series starting at T with the edited fields.
  3. Exceptions at or after T: move them to the new series if the edit doesn't change timing; drop them if timing changed (Outlook does the same).
  4. **Copy every viewer's `event_tags` row to the new series**, so private tags survive the split.
- Read-only (`source=outlook`) events can't be edited by any route.

## API (JWT bearer; long-lived token, ~90 days)

- `POST /auth/login` → token. `GET /me`.
- `GET /events?start&end`: expanded occurrences, each with event fields and a **`display` block computed per viewer** (`backend/app/display.py`):
  - `color`: the viewer's tag color if the viewer tagged the event, otherwise the viewer's color for that calendar
  - `tag_id`: the viewer's own tag only
  - `treatment`: `full` (own or Charlie's) or `fyi | aware | important` (partner's). Titles are always included.
  - `dashed`: true if attendance mode is `background`
  - `editable`: true if own or Charlie's, and `source=app`
  - `source_badge`: whether to show the external-source badge
- `POST /events`, `PATCH /events/{id}`, `DELETE /events/{id}` (whole series).
- `PATCH /events/{id}/occurrences/{original_start}` with `scope: this | following`. `DELETE` for the same scopes.
- `GET/POST/PATCH/DELETE /tags` (own only). `PUT /events/{id}/tag` `{tag_id | null}` (works on any visible event, including partner's).
- `GET/PUT /me/calendar-colors`.
- `GET /health`.
- **Privacy rule:** responses use explicit Pydantic schemas built from the viewer's own rows only. Nothing serializes relationship collections wholesale.

## Web app (`app/`)

Screens (Expo Router):
- `/login`
- `/` week view
- `/day/[date]`
- `/event/new`, `/event/[id]`
- `/settings`: tag manager and calendar colors

Components:
- `WeekGrid` / `DayColumn` with absolutely-positioned blocks, plus an all-day row
- `EventBlock`: renders `display`. Fill = color. fyi = dimmed. important = accent bar and bold. Background = dashed border and lighter fill. An icon per calendar so color is never the only cue. A badge for external events.
- `EventForm`: title, calendar (own or Charlie's), all-day, start/end, timezone default, recurrence, salience (default `aware`), attendance, location, notes, tag
- `RecurrencePicker`: presets (none, daily, weekly on chosen days, monthly by date, yearly) plus an "until"/"count" option
- `RecurringEditPrompt`: This / This and following / All
- `TagPicker`

Navigation: prev/next week buttons, a "today" button, and arrow keys. Swipe gestures and animation polish wait for Phase 6. Token storage: `localStorage` on web, behind a small wrapper so Phase 3 can swap in `expo-secure-store`.

## Steps (each ends with a checkpoint)

0. **Log decisions.** Add the table above to DECISIONS.md. Update HANDOFF. Small commit.
1. **Backend skeleton.**
   - uv project, FastAPI `/health`
   - `docker-compose.yml` (postgres + api), `.env.example`
   - models and first Alembic migration
   - seed script (two users with prompted passwords, three calendars, default colors)
   - *Check:* `docker compose up`, `/health` returns OK, seed runs.
2. **Recurrence module and tests:** DST, cancelled/moved/promoted exceptions, all-day, UNTIL/COUNT, splits.
   - *Check:* pytest passes; Acacia skims the test names to confirm the behaviors.
3. **Auth + events API:** permissions, occurrence and split endpoints, tests for permissions and splits.
   - *Check:* exercise the endpoints via the interactive API docs FastAPI generates at `/docs`.
4. **Tags, calendar colors, display computation.** Tests: Katie's responses never contain Acacia's tag ids, names, or colors (and vice versa); one bucket per event; a split copies tags.
   - *Check:* Acacia tags as herself in `/docs`, then logs in as Katie and confirms they're absent.
5. **Expo app skeleton:** Expo Router, TS, theme tokens, API client, login, token wrapper.
   - *Check:* `npx expo start --web`, log in.
6. **Week and day views, read-only,** with all visual treatments.
   - *Check:* Acacia looks at seeded sample events (made-up data).
7. **Event form and edit flows:** create, edit, delete, recurring-edit prompt, promote background occurrence.
8. **Settings and tags interface:** tag manager, calendar colors, tag picker on the event form and event detail.
9. **Deploy:** ask Caddy vs. nginx. Prod compose on the VPS, static `expo export --platform web` served by the proxy, TLS, migrations on deploy.
   - Human prerequisites: VPS and domain (add to HUMAN.md at Step 0).

## Tests (sized to stakes)

Recurrence and timezone math, split correctness, permission gating, tag privacy. Tests run against Postgres from the dev compose file, not SQLite, so behavior matches production. No tests for plain CRUD or frontend components.

## Human to-dos (add to HUMAN.md in Step 0)

- Choose a VPS provider and register a domain (needed by Step 9).
- Pick passwords when running the seed script (Step 1).
- Confirm or correct the `America/Chicago` default timezone.

## Verification (Phase 1 milestone)

On the deployed site:
1. Both users log in.
2. Acacia creates a weekly event across a DST boundary; the wall-clock time holds.
3. Katie edits a Charlie event Acacia made.
4. Katie cannot edit Acacia's events but can tag them in her own view.
5. Each user's tags and calendar colors are invisible to the other.
6. "This and following" splits a series and keeps tags.
7. Promoting one background occurrence leaves the rest dashed.
8. pytest is green.
