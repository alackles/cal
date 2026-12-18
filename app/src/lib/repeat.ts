/**
 * The repeat picker's model, to and from RRULE strings (DECISIONS.md,
 * 2026-12-18): daily, weekly on chosen days, monthly by date, or yearly, each
 * "every N", ending never, on a date, or after a number of times.
 *
 * A stored rule the picker can't show (say, "second Tuesday") comes back as
 * `custom` and is left exactly as it is unless you pick something else.
 */
import { addDays, type YMD } from './dates';
import { ymdIn } from './zones';

export type Freq = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
export const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export type Repeat =
  | { kind: 'none' }
  | {
      kind: 'rule';
      freq: Freq;
      interval: number;
      /** Weekly only. Empty means the start's own weekday. */
      days: Weekday[];
      ends: 'never' | 'on' | 'after';
      until: YMD; // used when ends === 'on' (inclusive)
      count: number; // used when ends === 'after'
    }
  | { kind: 'custom'; rule: string };

export type Rule = Extract<Repeat, { kind: 'rule' }>;

export const NO_REPEAT: Repeat = { kind: 'none' };

export const weekdayOf = (d: Date): Weekday => WEEKDAYS[d.getDay()];

/** A fresh rule for `freq`, starting on `start`. */
export function startRepeat(freq: Freq, start: Date): Rule {
  return {
    kind: 'rule',
    freq,
    interval: 1,
    days: freq === 'WEEKLY' ? [weekdayOf(start)] : [],
    ends: 'never',
    until: ymdLocal(addDays(start, 90)),
    count: 10,
  };
}

const ymdLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const KNOWN = new Set(['FREQ', 'INTERVAL', 'BYDAY', 'UNTIL', 'COUNT', 'WKST']);

/** Read a stored rule. `tz` is the event's zone, for turning UNTIL back into a date. */
export function parseRule(rule: string | null, start: Date, tz: string): Repeat {
  if (!rule) return NO_REPEAT;
  const parts: Record<string, string> = {};
  for (const chunk of rule.replace(/^RRULE:/i, '').split(';')) {
    const [k, v] = chunk.split('=');
    if (k && v !== undefined) parts[k.trim().toUpperCase()] = v.trim().toUpperCase();
  }
  const freq = parts.FREQ as Freq;
  const custom: Repeat = { kind: 'custom', rule };
  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(freq)) return custom;
  if (Object.keys(parts).some((k) => !KNOWN.has(k))) return custom;
  if (parts.WKST && parts.WKST !== 'SU' && parts.WKST !== 'MO') return custom;

  let days: Weekday[] = [];
  if (parts.BYDAY) {
    if (freq !== 'WEEKLY') return custom;
    const list = parts.BYDAY.split(',');
    if (!list.every((d) => (WEEKDAYS as readonly string[]).includes(d))) return custom; // e.g. "2TU"
    days = WEEKDAYS.filter((d) => list.includes(d));
  } else if (freq === 'WEEKLY') days = [weekdayOf(start)];

  const out: Rule = { ...startRepeat(freq, start), interval: Math.max(1, Number(parts.INTERVAL ?? 1) || 1), days };
  if (parts.COUNT) return { ...out, ends: 'after', count: Number(parts.COUNT) || 1 };
  if (parts.UNTIL) {
    const until = parseUntil(parts.UNTIL, tz);
    if (!until) return custom;
    return { ...out, ends: 'on', until };
  }
  return out;
}

/** UNTIL is stored as a UTC instant (20270131T055959Z); show the date it falls on in the event's zone. */
function parseUntil(v: string, tz: string): YMD | null {
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!m) return null;
  if (!m[4]) return `${m[1]}-${m[2]}-${m[3]}`;
  const t = m[7]
    ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]))
    : new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  return ymdIn(t, tz);
}

/** The rule to store, or null for "doesn't repeat". */
export function toRule(r: Repeat): string | null {
  if (r.kind === 'none') return null;
  if (r.kind === 'custom') return r.rule;
  const parts = [`FREQ=${r.freq}`];
  if (r.interval > 1) parts.push(`INTERVAL=${r.interval}`);
  if (r.freq === 'WEEKLY' && r.days.length) parts.push(`BYDAY=${r.days.join(',')}`);
  // A bare date means "through the end of that day" in the event's zone (the API's rule).
  if (r.ends === 'on') parts.push(`UNTIL=${r.until.replaceAll('-', '')}`);
  if (r.ends === 'after') parts.push(`COUNT=${Math.max(1, r.count)}`);
  return parts.join(';');
}

/** Two repeats that would store the same rule. */
export function sameRepeat(a: Repeat, b: Repeat): boolean {
  return toRule(a) === toRule(b);
}

const UNIT: Record<Freq, [string, string]> = {
  DAILY: ['day', 'days'],
  WEEKLY: ['week', 'weeks'],
  MONTHLY: ['month', 'months'],
  YEARLY: ['year', 'years'],
};
export const unit = (f: Freq, n: number) => UNIT[f][n === 1 ? 0 : 1];

const weekdayName = (d: Weekday) =>
  new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(new Date(2026, 10, 15 + WEEKDAYS.indexOf(d)));
const ordinal = (n: number) => {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10];
  return `${n}${s ?? 'th'}`;
};
const longDate = (day: YMD) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric', year: 'numeric' }).format(
    new Date(y, m - 1, d),
  );
};

/** "Every 2 weeks on Mon, Wed, until March 1, 2027". `start` is the series' first day. */
export function describeRepeat(r: Repeat, start: Date): string {
  if (r.kind === 'none') return 'Doesn’t repeat';
  if (r.kind === 'custom') return 'Repeats (a pattern this app can’t edit yet)';
  const every = r.interval === 1 ? `Every ${unit(r.freq, 1)}` : `Every ${r.interval} ${unit(r.freq, r.interval)}`;
  const on =
    r.freq === 'WEEKLY'
      ? ` on ${(r.days.length ? r.days : [weekdayOf(start)]).map(weekdayName).join(', ')}`
      : r.freq === 'MONTHLY'
        ? ` on the ${ordinal(start.getDate())}`
        : r.freq === 'YEARLY'
          ? ` on ${new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric' }).format(start)}`
          : '';
  const end =
    r.ends === 'on' ? `, until ${longDate(r.until)}` : r.ends === 'after' ? `, ${r.count} time${r.count === 1 ? '' : 's'}` : '';
  return every + on + end;
}
