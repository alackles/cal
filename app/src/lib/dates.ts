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

const hour12Fmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', hour12: true });
const weekdayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const longDayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
const monthFmt = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const monthDayFmt = new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric' });

/** Labels that don't depend on the reader's clock. For times, use `useFmt()`. */
export const fmt = {
  weekday: (d: Date) => weekdayFmt.format(d),
  longDay: (d: Date) => longDayFmt.format(d),
  /** "December 2026", or "December 2026 – January 2027" across a month boundary. */
  monthSpan: (a: Date, b: Date) => {
    const x = monthFmt.format(a);
    const y = monthFmt.format(b);
    return x === y ? x : `${x} – ${y}`;
  },
  /** "December 21 – 27", both days inclusive. */
  dayRange: (a: Date, b: Date) =>
    typeof monthDayFmt.formatRange === 'function'
      ? monthDayFmt.formatRange(a, b)
      : `${monthDayFmt.format(a)} – ${monthDayFmt.format(b)}`,
};

/** How a user reads times (an account setting): 2:00 PM or 14:00. */
export type Clock = '12h' | '24h';

/** Time labels for one clock. Components get these through `useFmt()`. */
export function clockFmt(clock: Clock) {
  const time = new Intl.DateTimeFormat(
    undefined,
    clock === '24h'
      ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
      : { hour: 'numeric', minute: '2-digit', hour12: true },
  );
  return {
    time: (d: Date) => time.format(d),
    /** Grid labels: "2 PM" or "14:00". */
    hour: (h: number) => (clock === '24h' ? `${pad(h)}:00` : hour12Fmt.format(new Date(2000, 0, 1, h))),
    range: (a: Date, b: Date) => `${time.format(a)} – ${time.format(b)}`,
  };
}

/** Elapsed time, short: "45m", "1h", "1h 30m", "2d 3h". Empty for zero. */
export function duration(a: Date, b: Date): string {
  const mins = Math.round((b.getTime() - a.getTime()) / 60000);
  if (mins <= 0) return '';
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  return [d && `${d}d`, h && `${h}h`, m && `${m}m`].filter(Boolean).join(' ');
}

/** How long ago, in words: "just now", "4 minutes ago", "2 hours ago", "3 days ago". */
export function ago(then: Date, now: Date): string {
  const mins = Math.floor((now.getTime() - then.getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return mins === 1 ? '1 minute ago' : `${mins} minutes ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 48) return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
  return `${Math.floor(hours / 24)} days ago`;
}
