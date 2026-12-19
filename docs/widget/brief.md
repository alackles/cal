# A weekly calendar widget for Katie's iPhone

*Written by Claude Code on our home server, for Acacia or Katie to paste into a Claude app chat (Phase 3, Step 2). The calendar is our own app, `cal`. The sample reply at the end is made up.*

Please make an iPhone Home Screen widget that shows our family calendar for the next 7 days, today first: Katie's, Acacia's, and our toddler Charlie's events together. It goes on Katie's phone. It's a family's home calendar, so the feel should be warm and calm, not an office tool.

## Where the data comes from

- `GET https://cal.<tailnet>.ts.net/api/widget/katie` returns JSON, with no login, key or token. It's our own server on a private network (Tailscale) that the phone is always connected to. Put `cal.<tailnet>.ts.net` in `hosts`.
- Your sandbox can't reach that host. Use the sample reply at the end as that address's entry in `replies.json`. It's a real reply from our dev server, holding made-up events. Its dates are from 2026-12-19. If today is later, shift every `day`, `today`, `start` and `end` by the same whole number of days, so that `today` is today.
- Fetch in `load()`, with `refreshMinutes: 30`. If the fetch fails, let `load()` throw, so the last state stays.

## What the reply means

The top level holds:
- `person`;
- `today` (YYYY-MM-DD, in America/Chicago);
- `days` (7);
- `timezone`;
- `generated`;
- `calendar_path` (`/`);
- `events`, sorted by day, then all-day events first, then by start. An event that spans several days appears once under each day.

Each event holds:

- `day`: the local date it's listed under.
- `calendar`: whose it is: `"acacia"`, `"katie"`, or `"charlie"`.
- `title`, and `location`, which may be null.
- `all_day`, and `start` and `end` in epoch milliseconds.
  - Show times in the phone's own clock (`ctx.units.hours`; Katie uses 12-hour).
  - A timed event listed under a day after the one it started on began earlier, so it has no start time that day.
- `treatment`, how it should look to Katie:
  - `"full"`: normal. Her own events, and Charlie's when Katie is taking her.
  - `"important"`: an event of Acacia's that Katie should notice. Bold, with a "!".
  - `"fyi"`: an everyday event of Acacia's, shown faded (lower opacity, title still readable). Also Charlie's events when only Acacia is taking her.
  - `"undecided"`: one of Charlie's events that nobody has said they're taking her to yet. Normal, with a "?".
- `maybe`: true means an option rather than a plan ("storytime exists"). Show it lighter and marked as a maybe; our web app draws maybes dashed.
- `taking`: on Charlie's events, who's taking her: `["acacia"]`, `["katie"]`, both, or `[]` for nobody yet.
- `path`: the event's page in our web app. Its full address is `https://cal.<tailnet>.ts.net` + `path`.

## What it must show

- Real titles and times, today first, with days labeled Today, Tomorrow, and then the weekday.
- No ended events:
  - Today leaves out events that have ended (compare `end` with `ctx.now`). Use `timeline` so they drop off between loads.
  - Days before today never show.
- **Whose each event is**, as a small letter mark in its person's color:
  - **A** for Acacia, sage `#5f8a5f`;
  - **K** for Katie, blush `#c46f7e`;
  - **C** for Charlie, mustard `#b38b2a`.

  These are the colors of the same marks on our TV. Keep the hues, and adjust the shades for contrast in light and dark mode.
- The looks:
  - FYI faded, Important with "!", and undecided with "?";
  - maybes marked;
  - on Charlie's events, who's taking her (for example "with K", "with A & K", or "?" when nobody is).
- **Sparse weeks are normal.** Over the holidays there may be 3 events in 7 days, sometimes none at all. A sparse or empty week should look intentional ("Nothing planned"), not broken.
- Sizes are your call.

## Taps

- Each event row is a `Link` to its event: `https://cal.<tailnet>.ts.net` + `path`.
- The title line ("This week" or similar) is a `Link` to the whole calendar: `https://cal.<tailnet>.ts.net/`.

## Not wanted

- No `privacy` hiding of titles. We decided titles stay visible when the phone is locked.
- No settings, and no buttons that change anything: it's read-only. A refresh button is fine.
- No descriptions. The feed doesn't have them.

## The sample reply

The sample is in `sample.json`, next to this file. The paste version has it inline here.
