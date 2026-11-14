# Handoff

## 2026-11-14 — first session

The project was set up from Acacia's Claude Code template repo; the spec was drafted in Claude.ai beforehand. This session only touched docs: rewrote CLAUDE.md and README.md, added `.gitignore`, and logged decisions.

Things you'd want to know:

- **Output-style override.** The template repo shipped `.claude/output-styles/TEMPLATE-hobby.md` with `name: hobby`, which silently overrode Acacia's real `~/.claude/output-styles/hobby.md`, so the first session ran on a placeholder-filled style. I deleted the templates. If your style ever has `[your name]`-type placeholders in it, check for this override again.
- **Per-viewer tags** are the big addition beyond the spec (see DECISIONS.md). The mental model: event *facts* are shared; event *presentation* (tags, colors) is per-viewer and private. I recommended building the table into the Phase 1 schema. Acacia hasn't confirmed that. Also unconfirmed: my proposal that the tag sets the fill color while salience and attendance keep controlling weight, border, and dashes.
- **Titles always show** across partners. `fyi` only dims.
- **Outlook bridge approach is open.** Spec says Graph API (webhooks + delta). Acacia pointed out that Outlook can publish or share her calendar as an ICS link, which needs no Azure app. My read: ICS only covers the inbound direction, it may lag, and the spec's outbound "busy blocks so colleagues see them" needs write access. An ICS feed that Outlook *subscribes* to doesn't count toward Exchange free/busy, as far as I know. Not yet decided. Any change from the spec gets logged in DECISIONS.md, not written into the spec.
- Nothing is committed from this session as of writing. Acacia's own uncommitted edits to SPEC/CLAUDE/README were mixed in with mine.
