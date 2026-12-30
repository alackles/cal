/**
 * The month view's shape: which events go in which week, on which line
 * ("lane"), and how many didn't fit on each day. Plain data, no React.
 *
 * - An event over several days is one bar across them, broken at week ends.
 *   A timed event that only runs past midnight stays on the day it starts.
 * - Bars take the top lanes, then each day's all-day events, then timed ones
 *   in order.
 * - When a day is too full, its last lane becomes "+N more". Maybes are left
 *   out first, then FYI; Important goes last (DECISIONS.md, 2026-12-30). A
 *   bar is left out only on the days it doesn't fit, and carries on after.
 */
import { addDays, days, startOfDay, startOfWeek } from './dates';
import type { Occurrence } from './types';

export const WEEKS = 6;
const DAY_MS = 86_400_000;

export type Segment = {
  occ: Occurrence;
  /** Columns it covers this week, 0-6, both inclusive. */
  first: number;
  last: number;
  lane: number;
  /** Goes on past this edge: into another week, or behind a "+N more". */
  before: boolean;
  after: boolean;
};

export type MonthWeek = {
  days: Date[];
  segments: Segment[];
  /** Per day: how many events were left out. */
  more: number[];
};

/** The six weeks (42 days) that hold a month, from the Sunday on or before the 1st. */
export function monthDays(month: Date): Date[] {
  return days(startOfWeek(new Date(month.getFullYear(), month.getMonth(), 1)), WEEKS * 7);
}

/** Lower stays longer when a day is too full. */
function rank(o: Occurrence): number {
  if (o.display.treatment === 'important') return 0;
  if (o.display.dashed) return 3;
  return o.display.treatment === 'fyi' ? 2 : 1;
}

/** Where an occurrence falls in a week, or null if it doesn't. */
function place(occ: Occurrence, week: Date[]): Segment | null {
  const s = Date.parse(occ.start);
  const e = Math.max(Date.parse(occ.end), s + 1); // zero-length events still have a day
  const nextDay = addDays(startOfDay(new Date(s)), 1).getTime();
  const end = occ.all_day || e - s >= DAY_MS ? e : Math.min(e, nextDay);
  const lo = week.map((d) => d.getTime());
  const weekEnd = addDays(week[6], 1).getTime();
  if (s >= weekEnd || end <= lo[0]) return null;
  return {
    occ,
    first: Math.max(0, lo.findLastIndex((t) => t <= s)),
    last: lo.findLastIndex((t) => t < end),
    lane: 0,
    before: s < lo[0],
    after: end > weekEnd,
  };
}

const isBar = (g: Segment) => g.last > g.first || g.before || g.after;

function inOrder(a: Segment, b: Segment): number {
  return (
    Number(isBar(b)) - Number(isBar(a)) ||
    Number(b.occ.all_day) - Number(a.occ.all_day) ||
    Date.parse(a.occ.start) - Date.parse(b.occ.start) ||
    Date.parse(b.occ.end) - Date.parse(a.occ.end) ||
    a.occ.title.localeCompare(b.occ.title)
  );
}

/** Give each segment the first lane that's free on all its days. Returns how many lanes each day uses. */
function pack(segs: Segment[]): number[] {
  const taken: boolean[][] = Array.from({ length: 7 }, () => []);
  for (const g of segs) {
    let lane = 0;
    const free = (n: number) => taken.slice(g.first, g.last + 1).every((day) => !day[n]);
    while (!free(lane)) lane++;
    g.lane = lane;
    for (let d = g.first; d <= g.last; d++) taken[d][lane] = true;
  }
  return taken.map((day) => day.length);
}

/** Lay out one week with room for `capacity` lanes a day. */
export function layoutWeek(occs: Occurrence[], week: Date[], capacity: number): MonthWeek {
  let segments = occs
    .map((o) => place(o, week))
    .filter((g): g is Segment => g !== null)
    .sort(inOrder);
  const more = Array<number>(7).fill(0);
  // Take one event off one full day at a time until every day fits. A day that has lost any needs a lane for "+N more".
  for (;;) {
    const used = pack(segments);
    const full = used.findIndex((n, d) => n > (more[d] ? capacity - 1 : capacity));
    if (full === -1) return { days: week, segments, more };
    const out = segments
      .filter((g) => g.first <= full && full <= g.last)
      .reduce((a, b) => {
        const worse =
          rank(b.occ) - rank(a.occ) ||
          Number(isBar(a)) - Number(isBar(b)) || // a one-day event before a bar
          Date.parse(b.occ.start) - Date.parse(a.occ.start); // then the later one
        return worse > 0 ? b : a;
      });
    more[full]++;
    segments = segments.flatMap((g) => {
      if (g !== out) return [g];
      const left = { ...g, last: full - 1, after: true };
      const right = { ...g, first: full + 1, before: true };
      return [left, right].filter((piece) => piece.first <= piece.last);
    });
  }
}
