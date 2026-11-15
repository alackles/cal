# Handoff

## 2026-11-14 — first session

The project was set up from Acacia's Claude Code template repo; the spec was drafted in Claude.ai beforehand. This session only touched docs: rewrote CLAUDE.md and README.md, added `.gitignore`, and logged decisions.

Things you'd want to know:

- **Output-style override.** The template repo shipped `.claude/output-styles/TEMPLATE-hobby.md` with `name: hobby`, which silently overrode Acacia's real `~/.claude/output-styles/hobby.md`, so the first session ran on a placeholder-filled style. I deleted the templates. If your style ever has `[your name]`-type placeholders in it, check for this override again.
- **Per-viewer tags** are the big addition beyond the spec (see DECISIONS.md). The mental model: event *facts* are shared; event *presentation* (tags, colors) is per-viewer and private. I recommended building the table into the Phase 1 schema. Acacia hasn't confirmed that. Also unconfirmed: my proposal that the tag sets the fill color while salience and attendance keep controlling weight, border, and dashes.
- **Titles always show** across partners. `fyi` only dims.
- **Outlook bridge settled, and much smaller than the spec.** Inbound = poll Outlook's shared/published `.ics` link (a secret; goes in `.env`). Outbound busy blocks are dropped: Acacia marks busy manually. No Graph, no Azure app. Both changes are logged in DECISIONS.md as spec divergences. Still open: whether she also wants family events *visible inside Outlook*. If yes, the app can serve its own `.ics` feed for Outlook to subscribe to (visual only, no free/busy).
- **Tag colors:** confirmed as the initial approach (tag = fill; salience/attendance = weight/border/dashes).
- **Git author gotcha:** this environment sets `GIT_AUTHOR_NAME=Claude` (and the email) globally. That's right for your commits, but if you ever commit something Acacia wrote, unset those vars (`env -u GIT_AUTHOR_NAME -u GIT_AUTHOR_EMAIL git commit ...`). First session's history was split: spec + her setup edits under her name, docs/.gitignore/template removal under Claude.
- **Tags are Phase 1 now** (Acacia overruled my "defer the tables" suggestion; she has a clear model). Tags attach at the series level, never to an occurrence. They are just buckets. Resolved: **one tag per event per viewer** (a nullable tag reference on the viewer's per-event row, not a many-to-many table), and the tag interface ships in Phase 1. Tags on Outlook-mirrored events need the mirror to keep a stable identity per event (`.ics` UID) across re-polls.
- **No paid Apple account, ever.** This is a principle (open software, no recurring fees), not a budget question, so don't re-suggest the $99 as "easier." Consequences to design around:
  - On iOS, nothing can be pushed from the server to the native app.
  - Reminders for Katie's events should be *local* notifications, scheduled on the phone itself.
  - Web Push to a Safari home-screen web app needs no developer account; that's a possible route for "partner just added something important" alerts.
  - Widgets on a free account are uncertain. A widget is its own App ID, and App Groups may not be allowed. Research this at Phase 4.
  - Building the app needs macOS (GitHub's free Mac build machines for public repos could do it). Re-signing can happen from Linux (Sideloader, SideStore).
- iOS notification rework approved (see DECISIONS.md). VPS + domain are fine as paid infrastructure.
- **Next concrete action:** Phase 1 is planned and approved: `docs/plans/2026-11-14-phase-1-backend-and-web.md`. Start at Step 0 when Acacia says go, one step per checkpoint.

## 2026-11-15 — Phase 1 build begins

- **Step 0 done:** the plan's decision table is in DECISIONS.md (plus one convention row for the `source`/`external_uid` schema swap). README's Outlook lines were stale (they still said busy blocks get pushed out and mentioned a Graph worker); fixed.
- **Docker:** Acacia's user wasn't in the `docker` group at the start of this session. She added it mid-session. If your shell still predates the group change, `docker` fails with permission denied, but `sg docker -c "docker compose ..."` works. Another container stack on this machine (LibreChat) is running, but it doesn't bind host ports 5432 or 8000.
- **Node is v18.19** on this machine. Recent Expo SDKs want Node 20+. Deal with this at Step 5 (likely suggest `nvm` or `fnm`, not a system package).
- **Step 1 done (backend skeleton), awaiting Acacia's check.** What exists:
  - `backend/` is a uv project (no build-system; run things as `python -m app.x` from `backend/`).
  - `app/config.py` holds env-var constants and loads the repo-root `.env`.
  - `app/db.py` has the engine plus a `SessionDep` Annotated dependency. Use it in routes; ruff's B008 rejects `= Depends(...)` defaults.
  - `app/models.py` has every table in the plan. Enums are VARCHAR + CHECK, not native PG enums, so migrations stay painless.
  - `event_tags` has a composite FK `(tag_id, user_id) → tags(id, user_id)`. The DB itself refuses filing an event under someone else's tag. I verified that it raises `ForeignKeyViolation`.
  - `app/auth.py` is argon2 hashing only so far.
  - `app/seed.py` is idempotent and prompts for emails and passwords.
  - One Alembic migration (autogenerated).
- **Dev stack:** the api container's venv lives at `/opt/venv`, so the `./backend` bind-mount doesn't hide it. The container runs `alembic upgrade head` on every start, with `--reload`. Postgres is 17 (not 18: 18 moved its data directory, which breaks the usual volume path).
- **Verifying without Docker:** before Docker worked, I ran the `pgserver` pip package (bundles Postgres 16 binaries) from the scratchpad to autogenerate and test the migration. It's a handy fallback if Docker is ever unavailable again.
- **Tests against Postgres (Steps 2–4):** not wired yet. The plan says tests use the dev compose Postgres. Suggested shape: a `cal_test` database that the test fixture creates, built with `Base.metadata.create_all` (or `alembic upgrade`), and running `docker compose exec api pytest`.
- The FastAPI TestClient warns that `httpx` is deprecated in favor of `httpx2` for starlette's test client. Harmless; consider swapping at Step 3.
- **Step 1 check passed** (2026-11-15): `/health` returns OK, and the dev DB is seeded with both real logins. Don't `docker compose down -v` casually: that wipes them, and she'd have to re-seed.
- Confirmed: `America/Chicago` is right. VPS is Hetzner; domain not chosen yet (HUMAN.md). Outlook publishing works with **all details**, so the Phase 2 `.ics` mirror gets real titles and notes, not just busy blocks.
- **Step 2 done (recurrence), awaiting Acacia's skim of the test names.**
  - `app/recurrence.py` is pure. `expand()`, `normalize_rrule()`, `plan_split()`, `cap_before()`, and `is_occurrence()` take ORM rows or transient instances (Protocols).
  - Key trick: the rrule's DTSTART is the event's start *as an aware datetime in its own zoneinfo*. dateutil then does wall-clock stepping, and comparisons against UTC `UNTIL` are absolute. I verified this on dateutil 4.0.
  - `plan_split` returns a `SplitPlan` (old rule, new rule, new start/end, exceptions to move/drop). The API layer applies it: update rows, re-point moved exceptions, delete dropped ones, **copy every viewer's `event_tags` row** (that test belongs to Step 4).
  - Tests construct transient `Event`/`EventException` rows. Python-side column defaults don't apply until flush, so the test helpers set every field explicitly.
  - Mutation check done: expanding in UTC instead of local makes 10 tests fail. The suite has teeth.
- **Step 2 approved** (2026-11-15). Acacia liked the DST trick.
- **Settled for Step 3:** "edit All" with a timing change drops the series' exceptions (DECISIONS.md). Monthly-on-the-31st skipping is fine; she has no such events, so no "last day of month" preset.
- **Test names double as documentation.** Acacia noticed the recurrence test names read like a behavior spec and could seed user-facing docs later. Keep writing test names as plain-English sentences about behavior, not implementation. `pytest --collect-only -q` turns them into a list. This is an idea, not a commitment to write docs.
- Still true for Step 3: `normalize_rrule` must be called on every client-supplied rule, and start times should be truncated to whole seconds (dateutil drops microseconds from DTSTART, which would break identity matching).
- **Step 3 done (auth + events API), awaiting Acacia's `/docs` walkthrough.** 65 tests (34 recurrence + 31 API).
  - `app/auth.py`: JWT plus the `CurrentUser` dependency. `OAuth2PasswordBearer(tokenUrl="/auth/login")` gives `/docs` its login button.
  - `app/permissions.py`: `can_edit_calendar` and `can_edit_event`. Step 4's `editable` display flag should call these, not reimplement them.
  - `app/routes/events.py`: all scopes. `_edit_following` calls `plan_split` twice: once to learn the occurrence's original start/end (needed to decide `timing_changed`), then for real. It's cheap, and clearer than threading the logic through. **The split already copies every viewer's `event_tags` rows** (insert-from-select), but nothing tests that yet. Step 4's test should split a series that both users have tagged.
  - A client that sends the *unchanged* RRULE on a "following" edit gets the remainder rule (e.g. COUNT reduced). A changed rule applies as sent.
  - `tests/conftest.py` points `DATABASE_URL` at `<db>_test` *before* importing app modules. It creates that database if missing, runs `create_all` once per session, and does `TRUNCATE ... RESTART IDENTITY` before each test, so users are always ids 1 (Acacia) and 2 (Katie). Works both on the host (`uv run pytest`, via localhost:5432) and in the container.
  - Mutation checks: the permission tests catch "anyone edits anything" (4 failures), and the split tests catch "split forgets exceptions" (1 failure).
  - Swapped dev dep `httpx` → `httpx2` (Starlette 1.10 deprecates httpx for TestClient). Added `python-multipart` for the login form.
- **Next concrete action:** Step 4 (tags, calendar colors, `display.py`, privacy tests), once Acacia says go.
