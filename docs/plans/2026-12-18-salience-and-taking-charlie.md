# Plan: two-level salience, and who's taking Charlie

*Approved by Acacia 2026-12-18 (DECISIONS.md rows of that date). Not edited after approval; divergences go in DECISIONS.md.*

## Why

From her first real use of Step 7: "Aware" was a middle level that only made sense on Charlie's calendar, and there the real question is which parent is taking Charlie (Charlotte, she/her). Salience becomes "how much does this involve you?": set by hand on your own events, and worked out from who's taking her on Charlie's.

## The rules (all decided)

**Your own and your wife's events**
- Salience has two levels: `fyi` and `important`. `aware` is gone.
- **New events default to `fyi`.**
- In your wife's view, `fyi` looks faded (as now) and `important` is bold with "!" (as now).
- Your own events still always look plain to you.
- **Hiding a calendar hides only its `fyi` events; `important` ones stay** (the existing rule, now covering everything that isn't FYI).

**Charlie's events**
- They have no salience buttons. Instead a "Taking Charlie" row has two checkboxes: **Me** and **your wife's name** (Katie or Acacia).
- Neither checked means **undecided**, which is the default for a new Charlie event. Both checked means both.
- How it looks to each viewer:
  - **You're taking her** (alone or with your wife): the plain full look, like your own events.
  - **Only your wife is taking her:** faded, like FYI.
  - **Undecided:** full (not faded) to both of you, with a **"?" badge**. Not dashed: dashed already means "maybe".
- **Hiding Charlie's calendar** keeps the events you're taking her to and the undecided ones; it hides the ones only your wife is taking her to.
- **Who's taking her can differ for one occurrence** (alternating weeks of swim lessons), so it's an exception override like the other per-occurrence fields: "This one" can change it.

## Build (conventions; Claude decides)

**Backend**
- Migration (`backend/migrations/versions/`, after `7632140184e5`):
  - Turn `aware` into `fyi` on events and exceptions, set the default to `fyi`, and tighten the CHECK constraints to `fyi | important`.
  - Add `takers integer[] NOT NULL DEFAULT '{}'` (user ids) to `events`, and a nullable `takers integer[]` to `event_exceptions` as an override.
  - No real events exist yet (she confirmed), but the database holds real data from here on, so do this through Alembic, never by recreating tables.
- `models.py`:
  - `Salience` loses `aware`, and the default becomes `fyi`.
  - Add `takers` to both tables.
  - `sample_events.py` uses `aware`; update it or leave it alone (it's for dev only and mustn't be run against the real database).
- `recurrence.py`: `takers` joins the per-occurrence override fields (`_apply`, `Occurrence`).
- `schemas.py`:
  - `takers: list[int]` on create, update, and output.
  - Validate ids ⊆ {the two users}.
  - `takers` is allowed in scope "this".
- `display.py` (`treatment`) gets the new rules. Suggested treatments:
  - `full`: own events; Charlie's when you're a taker.
  - `fyi`: your wife's FYI; Charlie's when only your wife is taking her.
  - `important`: your wife's Important.
  - `undecided`: Charlie's with no takers.
- **The client's hide rule changes.** It currently checks `occ.salience === 'important'` (`app/src/lib/hidden.ts`). Make it depend on the viewer's treatment instead, so it can't be wrong on Charlie's events: show if the treatment is `important`, `full` on Charlie's, or `undecided`.
- Tests:
  - Update the `aware` uses in `test_tags_and_display.py` and `test_recurrence.py`.
  - Add behavior-sentence tests: each viewer's treatment for each takers case; the "this" override of takers; the default salience is FYI; a Charlie event defaults to undecided.

**Frontend** (`app/src/`)
- `lib/types.ts`: `Salience` loses `aware`; `Treatment` gains `undecided`; add `takers: number[]` to `Occurrence` and `EventOut`.
- `lib/eventForm.ts`:
  - `FormState.takers`.
  - `blankForm` defaults: salience `fyi`, takers `[]`.
  - `formFrom` reads the occurrence's takers.
  - `changes` and `editRequest` send `takers`, which is allowed for "this".
  - `createBody` sends it.
- `components/EventForm.tsx`:
  - On Charlie's calendar, a "Taking Charlie" row with two checkboxes (Me, then your wife's name) replaces the "For your wife" row.
  - Otherwise "For your wife" offers FYI / Important, with help text.
  - Switching the calendar swaps the rows; keep both values in the state.
- `components/EventBlock.tsx` and `AgendaList.tsx`: draw `undecided` with the full look plus a "?" badge, and a label for screen readers ("nobody's taking her yet").
- `app/event/[id]/index.tsx` (details): say who's taking her ("You're taking her", "Katie is taking her", "Both of you", "Nobody yet"), and drop the `aware` wording.
- `components/Guide.tsx`:
  - Rewrite the "How much it matters" section: Plain, Faded, Bold "!", plus "?" for undecided Charlie events.
  - Rewrite the hiding text: FYI events hide; Important ones and Charlie's events that are on you stay.
- Check scripts in `~/.cache/cal-check` (`create.js`, `edit.js`, `tz.js`, 65 checks): update them for the salience buttons and the new default, and add checks for the takers checkboxes, the "?" look, the hiding rules, and a "This one" takers override.
- Afterwards: DESIGN.md's salience bullet, HANDOFF, and HUMAN.md (what to try).
