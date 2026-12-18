/**
 * The list view's shape: a run of days, each with its events in order
 * (all-day first, then by start). Plain data, no React, so a home-screen
 * widget can reuse it later and draw it its own way.
 */
import { addDays, days, startOfDay } from './dates';
import { splitDay } from './layout';
import type { Occurrence } from './types';

export type AgendaItem = {
  occ: Occurrence;
  allDay: boolean;
  /** Started on an earlier day / ends on a later one. */
  startsBefore: boolean;
  endsAfter: boolean;
  /** For an all-day event over several days: which day this is (1-based) and of how many. */
  dayOf?: [number, number];
};

export type AgendaDay = {
  day: Date;
  items: AgendaItem[];
  /** How many of today's events already ended and were left out. */
  ended: number;
};

const DAY_MS = 86_400_000;
/** Whole calendar days between two local midnights (rounding absorbs DST's hour). */
const dayDiff = (a: Date, b: Date) => Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY_MS);

/**
 * Today shows only what's still ahead: timed events that have already ended
 * are left out (and counted). All-day events stay all day. Other days, past
 * ones included, are complete.
 */
export function agenda(occs: Occurrence[], from: Date, count: number, now: Date = new Date()): AgendaDay[] {
  return days(from, count).map((day) => {
    const lo = day.getTime();
    const hi = addDays(day, 1).getTime();
    const { allDay, timed } = splitDay(occs, day);
    const byStart = (a: Occurrence, b: Occurrence) =>
      Date.parse(a.start) - Date.parse(b.start) ||
      Date.parse(b.end) - Date.parse(a.end) ||
      a.title.localeCompare(b.title);
    const item = (occ: Occurrence): AgendaItem => {
      const s = new Date(occ.start);
      const e = new Date(occ.end);
      const it: AgendaItem = { occ, allDay: occ.all_day, startsBefore: s.getTime() < lo, endsAfter: e.getTime() > hi };
      if (occ.all_day) {
        const total = dayDiff(s, e); // end is exclusive midnight
        if (total > 1) it.dayOf = [dayDiff(s, day) + 1, total];
      }
      return it;
    };
    const isToday = lo <= now.getTime() && now.getTime() < hi;
    const ahead = isToday ? timed.filter((o) => Date.parse(o.end) > now.getTime()) : timed;
    return {
      day,
      items: [...allDay.sort(byStart), ...ahead.sort(byStart)].map(item),
      ended: timed.length - ahead.length,
    };
  });
}
