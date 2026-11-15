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
- **Docker:** Acacia's user wasn't in the `docker` group at the start of this session, so `docker ps` failed with permission denied. Added to HUMAN.md. Until that's fixed, nothing that needs Postgres can be run by you either.
- **Node is v18.19** on this machine. Recent Expo SDKs want Node 20+. Deal with this at Step 5 (likely suggest `nvm` or `fnm`, not a system package).
