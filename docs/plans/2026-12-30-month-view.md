# Plan: the month view

*Approved by Acacia 2026-12-30 (DECISIONS.md rows of that date). Not edited after approval; divergences go in DECISIONS.md.*

## Why

Katie asked for it (2026-12-19, with a screenshot of a phone calendar app's month grid). A small phase of its own, ahead of Phase 4 (Household). Frontend only: the API already answers a six-week window.

## Conventions

- A page at `/month` (`?month=2027-01`), a Month button beside Day, Week and List, and the `m` key.
- Six week rows, Sunday first; today circled; days from the months either side dimmed.
- Calendar toggles, FYI fading, Important, the "?" on Charlie's undecided events, and dashed maybes all carry over.
- The device remembers Month as the view `/` opens on, if you pick it. The widgets' title link goes to `/`, so it follows without a widget change.
- On phones the view buttons get a row of their own, in every view: four don't fit beside ‹ Today ›.

## Acacia's decisions

1. **Taps.** On a phone, anywhere in a cell opens that day. On a computer: an event opens the event, the date opens the day, and empty space starts a new event on that day.
2. **No A/K/C letters in the month view.** The event's color is the indicator.
3. **Multi-day events are one bar** across their days, not a chip per day.
4. **Full days** show what fits, then "+2 more". Maybes are cut first, then FYI; Important is the last to go.
5. **‹ Today › arrows**, like the other views. No month strip.

## Steps

1. Build it on dev, with made-up events that include a crowded day and a multi-day visit. Acacia checks it on her phone and computer; ideally Katie looks too.
2. Fixes, then release.
