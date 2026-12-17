/**
 * Calendar date math in the device's local time (the household is all on
 * America/Chicago). Plain Date, no library: weeks, days, and labels only.
 */

/** 'YYYY-MM-DD' in local time. */
export type YMD = string;

/** Weeks start on Sunday, like Outlook's US default. 1 = Monday. */
export const WEEK_STARTS_ON = 0;

const pad = (n: number) => String(n).padStart(2, '0');

export function ymd(d: Date): YMD {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local midnight of a 'YYYY-MM-DD', or null if it isn't one. */
export function parseYMD(s: string | undefined): Date | null {
  const m = s?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Calendar days, not 24-hour steps, so DST days stay whole days. */
export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

export function startOfWeek(d: Date): Date {
  const day = startOfDay(d);
  return addDays(day, -((day.getDay() - WEEK_STARTS_ON + 7) % 7));
}

export function sameDay(a: Date, b: Date): boolean {
  return ymd(a) === ymd(b);
}

export function days(start: Date, count: number): Date[] {
  return Array.from({ length: count }, (_, i) => addDays(start, i));
}

/**
 * Wall-clock minutes from local midnight of `day` to `t` (negative before the
 * day, over 1440 after it). On a DST day elapsed time and wall-clock time
 * differ by the shift: wall(t) - wall(day) = elapsed + offset(day) - offset(t).
 */
export function minutesInto(day: Date, t: Date): number {
  return (t.getTime() - day.getTime()) / 60000 + day.getTimezoneOffset() - t.getTimezoneOffset();
}

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const hourFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric' });
const weekdayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const longDayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
const monthFmt = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });

export const fmt = {
  time: (d: Date) => timeFmt.format(d),
  hour: (h: number) => hourFmt.format(new Date(2000, 0, 1, h)),
  weekday: (d: Date) => weekdayFmt.format(d),
  longDay: (d: Date) => longDayFmt.format(d),
  /** "December 2026", or "December 2026 – January 2027" across a month boundary. */
  monthSpan: (a: Date, b: Date) => {
    const x = monthFmt.format(a);
    const y = monthFmt.format(b);
    return x === y ? x : `${x} – ${y}`;
  },
  range: (a: Date, b: Date) => `${timeFmt.format(a)} – ${timeFmt.format(b)}`,
};
