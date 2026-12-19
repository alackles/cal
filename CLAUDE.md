# cal — family calendar

A personal family calendar for a two-mom household (Acacia + Katie, plus toddler Charlie: Charlotte, she/her). It's only for us, not a product, and can be shaped to our tastes. It replaces a fragile multi-Outlook setup.

What's true about the design right now is in DESIGN.md. Read it first:

@docs/DESIGN.md

Where the work stands, and the next action:

@docs/HANDOFF.md

What's waiting on the human:

@docs/HUMAN.md

## Working agreement

- Exactly two users, forever. Hardcoding the household is fine.
- Prefer the simplest mechanism that meets the need. Mention the fancier option in a sentence if it'd earn its keep later.
- No subscriptions or recurring fees to run our own app (DESIGN.md, Principles); a Claude subscription is always fine. Don't re-suggest a paid Apple account as "easier."
- Follow the phase order in DESIGN.md's Roadmap (it replaced SPEC.md's build order, 2026-12-19). Each phase should end with something usable. Within a phase, work one plan step at a time; each step ends with a check by Acacia.
- Tests are sized to the stakes (DESIGN.md, Principles).
- The repo is public. Never commit `.env`, the JWT secret, the Outlook `.ics` link, signing keys, database dumps, real calendar data, or tailnet hostnames (write `<tailnet>.ts.net`). Seed data and fixtures use made-up events.

## How state and history are kept

Current state is small, edited in place, and loaded every session. History is append-only and read on demand. Git keeps the history of everything edited in place.

| File | What it is | How it changes | Loaded every session? |
|---|---|---|---|
| `docs/DESIGN.md` | What's true now: concepts, principles, non-goals, architecture. | Edited in place. Cap ~100 lines; cut what no longer constrains the code. Cite the DECISIONS row date for anything decided. | Yes |
| `docs/HANDOFF.md` | For the next Claude: where things stand, the next action, gotchas that are still live. | **Rewritten** at each stopping point, not appended. Delete gotchas that stop being true. | Yes |
| `docs/HUMAN.md` | Acacia's to-do list and test instructions. Move items to Done when she says they're done. | Edited in place. | Yes |
| `docs/DECISIONS.md` | The ledger: every design decision, who made it, and why. | Append-only. Old rows are never rewritten. When a decision changes, add a new row and mark the old one `*Superseded by YYYY-MM-DD.*` | No. Read it when you need the history or attribution of a decision. |
| `docs/SPEC.md` | The original spec, frozen as the record of where the idea started. **Never edit it.** | Never. | No. Read it at phase boundaries (below). |
| `docs/plans/` | Approved plans, saved as `YYYY-MM-DD-<slug>.md` when approved. | Not edited after approval; divergences go in DECISIONS.md. | No |
| `README.md` | Human-facing: what the app is, for non-coders and would-be forkers. | Edited in place. | No |

DECISIONS.md conventions:

- Columns: date, decision, AI contribution, human contribution, and **We expect / check at**. The last is optional: fill it only when a decision rests on a real prediction worth checking later (e.g. "the feed is fresh enough; check in Phase 2"). When it's checked, say so in a new row.
- Mark spec relationships in the decision text: *Diverges from spec* for cuts and replacements, *Beyond spec* for additions. Together they make drift countable.
- Record what Acacia actually decided. If her phrasing could be read more than one way, read your interpretation back to her before writing the row.

**Phase boundaries.** When a phase ends, reread SPEC.md and write a short drift note (a DECISIONS row, or a section in the next phase's plan): what was cut or replaced, what was added beyond the spec, and anything in the spec that has been quietly forgotten. This is the feature-creep check, done at a set time rather than in every session.
