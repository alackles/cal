# Plan: Phase 3, the weekly widget (Katie's iPhone first)

*Draft for Acacia's approval, 2026-12-19. Once approved, not edited; divergences go in DECISIONS.md.*

## Why

A weekly widget is the most helpful thing for the household right now (DECISIONS, 2026-12-19). It shows the next 7 days on the phone's Home Screen, from all three calendars, with work events from the mirror.

## Already decided (DECISIONS, 2026-12-19)

- It's a Claude app widget, so no native build. Its code runs on the phone and fetches from the phone, over Tailscale. The events never pass through Anthropic's servers.
- It reads a **login-free, read-only endpoint** covering the next 7 days, with the tailnet as the gate. Other church accounts reading it through 127.0.0.1 is fine.
- The endpoint returns **shared facts only**: no tags and no per-viewer colors. The path names the person, and that changes only which events show as faded.
- **Your wife's FYI events show, faded** as in the web app.
- The iPhone and Android widgets are separate builds with different code that share the endpoint.

## Decided in this plan's conversation (Acacia, 2026-12-19)

1. **iPhone first**, for Katie. Android is a later, separate widget on the same endpoint. *(Claude's reading of "that makes sense"; confirm.)*
2. **This Claude Code session can't publish a widget.** Publishing needs an artifact tool that only Claude app chats have. So Claude writes a **brief and a sample reply** here, and a chat in the Claude app designs, builds, and publishes the widget from them. Katie shares the account, so the widget can be placed on her phone.
3. **Each event row opens that event** in the web app (`/event/<id>?at=…`).
4. **The whose-it-is marks use the TV's colors**: sage A, blush K, mustard C.
5. **A tap on the widget, or a small part of it, opens the whole web calendar.** *(Open: see "Questions" below.)*

## Steps (each ends with a check by Acacia)

**Step 1: the endpoint.**
- `GET /api/widget/{person}`, where `{person}` is `katie` or `acacia`; any other value returns 404. No login.
- It covers 7 days from today, Chicago time, and all three calendars, with recurring series expanded (exceptions included). Like the TV's `entries()`, an event that spans several days appears once under each day.
- Each entry holds `day`, `calendar` (acacia/katie/charlie), `title`, `location`, `all_day`, `start`/`end` (epoch seconds, so the widget formats the time with the phone's own 12h/24h), `maybe`, `treatment` as `person` would see it (`full` / `fyi` / `important` / `undecided`, from `display.treatment()` with an empty viewer, so no tags or colors), `taking` (for Charlie's events: `["acacia"]`, `["katie"]`, both, or `[]`), and `path` (`/event/<id>?at=…`).
- No descriptions (often long; the Teams boilerplate) and nothing per-viewer beyond `treatment`.
- The reply also holds `today`, `generated`, and `calendar_path` (`/`, which a phone opens on the list).
- Tests: shape and window (day 7 is the last one); recurring and multi-day events; another viewer's FYI marked `fyi` and their own marked `full`; no tag or color fields in the reply even when tags exist; an unknown person gets 404; it works with no login.
- **Check:** Acacia opens `https://cal-dev.<tailnet>.ts.net/api/widget/katie` (made-up events) and agrees with what's in it. Then it's released to production. It's data only, and the widget needs production.

**Step 2: the brief and the sample (Claude, here).**
- `docs/widget/brief.md`: what to make, in the shape the Claude app's widget builder takes. The brief says:
  - the address is `https://cal.<tailnet>.ts.net/api/widget/katie`, and `hosts` is that one host;
  - what each entry means;
  - the must-haves: real titles, times in the phone's clock, the A/K/C marks in their colors, FYI faded, maybes marked, and who's taking Charlie;
  - the taps: rows open their event, and the header opens the calendar (or as decided below);
  - a sensible refresh, about 30 minutes;
  - the ask: the next 7 days, today first, with the builder free to design each size.
- `docs/widget/sample.json`: a real reply from **dev** (made-up events), so the app chat's checks have data and no real titles go into a chat.
- The committed brief says `<tailnet>`. Claude gives Acacia a copy with the real host filled in to paste.
- **Check:** Acacia reads the brief.

**Step 3: the widget (Acacia or Katie, in the Claude app on an iPhone).**
- Open a new chat in the newest Claude app (iOS 26.4 or later), paste the brief, and attach the sample. The chat builds and publishes it. Then place it on the Home Screen.
- **Check:** on Katie's Home Screen, it shows the real week. Tapping a row opens that event in Safari, and the header opens the calendar. If fetching over Tailscale fails, bring back what it says. (Katie runs Tailscale always-on, so it should work, but this is the first time a widget reads the tailnet.)

## Questions for Acacia

- **Taps.** In a Claude widget, a tap anywhere that isn't a link probably opens the Claude app, not the calendar. Two choices:
  - rows open their event, and the title line ("This week") opens the calendar;
  - the whole widget opens the calendar, and rows don't open events.

  The first is my suggestion.
- **Safari sign-in.** Links open Safari, so Katie needs to be signed in to cal there. Today that's probably already true. Once Phase 5's home-screen web app exists, Safari and that app keep separate sign-ins.

## Not in this phase

- The Android widget (later, same endpoint).
- A month view (Katie's request, 2026-12-19; see HANDOFF, "Later"). Once it exists, the widget's "open the calendar" link can point at it.
