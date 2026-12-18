/**
 * Time zones. Timed events are drawn in the device's own zone; the calendar's
 * home is America/Chicago, and a notice says so when the device is elsewhere
 * (DECISIONS.md, 2026-12-18). All-day events have no time, so they keep their
 * own dates in any zone.
 */
import { parseYMD, type YMD } from './dates';
import type { Occurrence } from './types';

export const HOME_ZONE = 'America/Chicago';

export function deviceZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** The date `t` falls on in `tz`, as 'YYYY-MM-DD'. */
export function ymdIn(t: Date, tz: string): YMD {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);
}

/** How far `tz`'s wall clock is ahead of UTC at instant `t`, in ms. */
function offset(t: number, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(new Date(t));
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second')) - t;
}

/** The instant of midnight starting `day` in `tz`. */
export function zonedMidnight(day: YMD, tz: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  const wall = Date.UTC(y, m - 1, d);
  // Two passes settle it, including on DST days.
  let t = wall - offset(wall, tz);
  t = wall - offset(t, tz);
  return new Date(t);
}

/** "Central Time", "Pacific Time": a zone's everyday name. */
export function zoneName(tz: string): string {
  try {
    const parts = new Intl.DateTimeFormat(undefined, { timeZone: tz, timeZoneName: 'longGeneric' }).formatToParts(
      new Date(),
    );
    return parts.find((p) => p.type === 'timeZoneName')?.value ?? tz;
  } catch {
    return tz;
  }
}

/**
 * An all-day occurrence runs midnight to midnight in its own zone. Re-anchor
 * it at the device's midnights for the same dates, so it lands on the right
 * days wherever the device is. A no-op on a device in the event's zone.
 */
export function anchorAllDay(o: Occurrence): Occurrence {
  if (!o.all_day) return o;
  const s = parseYMD(ymdIn(new Date(o.start), o.timezone));
  const e = parseYMD(ymdIn(new Date(o.end), o.timezone));
  if (!s || !e) return o;
  return { ...o, start: s.toISOString(), end: e.toISOString() };
}
