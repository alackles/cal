/**
 * The event form's state, and turning it into API calls. Plain data, no
 * React. Dates and times are strings, the way the browser's inputs give them:
 * 'YYYY-MM-DD' and 'HH:MM', in the device's own zone. All-day events are
 * dates only, anchored at midnight in the event's zone when saved.
 */
import { addDays, parseYMD, ymd, type YMD } from './dates';
import { NO_REPEAT, parseRule, sameRepeat, toRule, weekdayOf, type Repeat } from './repeat';
import type { CalendarId, EventOut, Occurrence, Salience } from './types';
import { HOME_ZONE, zonedMidnight } from './zones';

export type Attendance = 'committed' | 'background';

export type FormState = {
  title: string;
  calendar_id: CalendarId;
  all_day: boolean;
  startDate: YMD;
  startTime: string;
  /** For all-day events, the last day (inclusive). */
  endDate: YMD;
  endTime: string;
  repeat: Repeat;
  /** Used off Charlie's calendar. Kept while the calendar is switched, so switching back loses nothing. */
  salience: Salience;
  /** Used on Charlie's calendar: who's taking her (user ids). Empty = undecided. */
  takers: number[];
  attendance: Attendance;
  location: string;
  description: string;
  /**
   * Your own tag for the whole series (private to you). Not part of `changes`:
   * it's saved by its own request, never asks This one / Following / All.
   */
  tag_id: number | null;
};

const pad = (n: number) => String(n).padStart(2, '0');
export const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** A device-local Date from the form's date and time strings. */
export function at(day: YMD, time: string): Date {
  const d = parseYMD(day) ?? new Date();
  const [h, m] = time.split(':').map(Number);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h || 0, m || 0);
}

/** A new event: an hour long at `start`, or all day on its date. */
export function blankForm(start: Date, allDay: boolean, calendar: CalendarId): FormState {
  const end = new Date(start.getTime() + 60 * 60_000);
  return {
    title: '',
    calendar_id: calendar,
    all_day: allDay,
    startDate: ymd(start),
    startTime: hhmm(start),
    endDate: allDay ? ymd(start) : ymd(end),
    endTime: hhmm(end),
    repeat: NO_REPEAT,
    salience: 'fyi',
    takers: [],
    attendance: 'committed',
    location: '',
    description: '',
    tag_id: null,
  };
}

/** The form for editing one occurrence. Times are the occurrence's; the rule and calendar are the series'. */
export function formFrom(occ: Occurrence, series: EventOut): FormState {
  const s = new Date(occ.start);
  const e = new Date(occ.end);
  // Occurrences reach the app with all-day ones already at local midnights (zones.anchorAllDay).
  const lastDay = occ.all_day ? addDays(e, -1) : e;
  return {
    title: occ.title,
    calendar_id: series.calendar_id,
    all_day: occ.all_day,
    startDate: ymd(s),
    startTime: occ.all_day ? '09:00' : hhmm(s),
    endDate: ymd(lastDay < s ? s : lastDay),
    endTime: occ.all_day ? '10:00' : hhmm(e),
    repeat: parseRule(series.recurrence_rule, new Date(series.start_time), series.timezone),
    salience: occ.salience,
    takers: [...occ.takers].sort((a, b) => a - b),
    attendance: occ.attendance_mode,
    location: occ.location ?? '',
    description: occ.description ?? '',
    tag_id: occ.display.tag_id,
  };
}

/** The instants the form describes. All-day events run midnight to midnight in `tz`, end exclusive. */
export function times(f: FormState, tz: string): { start: Date; end: Date } {
  if (f.all_day) {
    const last = parseYMD(f.endDate) ?? new Date();
    return { start: zonedMidnight(f.startDate, tz), end: zonedMidnight(ymd(addDays(last, 1)), tz) };
  }
  return { start: at(f.startDate, f.startTime), end: at(f.endDate, f.endTime) };
}

/** What's wrong with the form, if anything, in words. */
export function problem(f: FormState): string | null {
  if (!f.title.trim()) return 'Give it a title.';
  if (!parseYMD(f.startDate) || !parseYMD(f.endDate)) return 'Pick a start and end date.';
  if (f.all_day) return f.endDate < f.startDate ? 'It ends before it starts.' : null;
  if (!/^\d{2}:\d{2}/.test(f.startTime) || !/^\d{2}:\d{2}/.test(f.endTime)) return 'Pick a start and end time.';
  if (at(f.endDate, f.endTime) < at(f.startDate, f.startTime)) return 'It ends before it starts.';
  if (f.repeat.kind === 'rule' && f.repeat.ends === 'on' && f.repeat.until < f.startDate)
    return 'The repeat ends before the event starts.';
  return null;
}

/**
 * Moving the start keeps the length: the end moves with it. A weekly repeat on
 * just the old start's weekday follows the start to its new weekday.
 */
export function moveStart(f: FormState, startDate: YMD, startTime: string): FormState {
  const next = { ...f, startDate, startTime };
  if (f.all_day) {
    const span = Math.round(((parseYMD(f.endDate)?.getTime() ?? 0) - (parseYMD(f.startDate)?.getTime() ?? 0)) / 86_400_000);
    const s = parseYMD(startDate);
    if (s) next.endDate = ymd(addDays(s, Math.max(0, span)));
  } else {
    const len = at(f.endDate, f.endTime).getTime() - at(f.startDate, f.startTime).getTime();
    const end = new Date(at(startDate, startTime).getTime() + Math.max(0, len));
    next.endDate = ymd(end);
    next.endTime = hhmm(end);
  }
  const r = f.repeat;
  const was = parseYMD(f.startDate);
  const now = parseYMD(startDate);
  if (r.kind === 'rule' && r.freq === 'WEEKLY' && was && now && r.days.length === 1 && r.days[0] === weekdayOf(was))
    next.repeat = { ...r, days: [weekdayOf(now)] };
  return next;
}

// --- saving -------------------------------------------------------------------

type Body = Record<string, unknown>;

const iso = (d: Date) => d.toISOString();
const orNull = (s: string) => (s.trim() ? s.trim() : null);

export function createBody(f: FormState): Body {
  const { start, end } = times(f, HOME_ZONE);
  return {
    calendar_id: f.calendar_id,
    title: f.title.trim(),
    description: orNull(f.description),
    location: orNull(f.location),
    start_time: iso(start),
    end_time: iso(end),
    all_day: f.all_day,
    timezone: HOME_ZONE,
    recurrence_rule: toRule(f.repeat),
    attendance_mode: f.attendance,
    // Each calendar sends only the setting it shows (see `changes`).
    ...(onCharlies(f) ? { takers: sortedTakers(f.takers) } : { salience: f.salience }),
  };
}

export const onCharlies = (f: FormState) => f.calendar_id === 'charlie';
const sortedTakers = (t: number[]) => [...new Set(t)].sort((a, b) => a - b);
const sameTakers = (a: number[], b: number[]) => sortedTakers(a).join() === sortedTakers(b).join();

/** Check or uncheck one person in "Taking Charlie". */
export function toggleTaker(f: FormState, id: number): FormState {
  const takers = f.takers.includes(id) ? f.takers.filter((t) => t !== id) : [...f.takers, id];
  return { ...f, takers: sortedTakers(takers) };
}

/** Which parts of an edit changed, for choosing scopes and building bodies. */
export function changes(before: FormState, after: FormState) {
  const timing =
    before.all_day !== after.all_day ||
    before.startDate !== after.startDate ||
    before.endDate !== after.endDate ||
    (!after.all_day && (before.startTime !== after.startTime || before.endTime !== after.endTime));
  const fields: Body = {};
  if (before.title.trim() !== after.title.trim()) fields.title = after.title.trim();
  if (before.description.trim() !== after.description.trim()) fields.description = orNull(after.description);
  if (before.location.trim() !== after.location.trim()) fields.location = orNull(after.location);
  // Each calendar sends only the setting it shows: salience off Charlie's, who's taking her on it.
  if (!onCharlies(after) && before.salience !== after.salience) fields.salience = after.salience;
  if (onCharlies(after) && (!onCharlies(before) || !sameTakers(before.takers, after.takers)))
    fields.takers = sortedTakers(after.takers);
  if (before.attendance !== after.attendance) fields.attendance_mode = after.attendance;
  const calendar = before.calendar_id !== after.calendar_id;
  const repeat = !sameRepeat(before.repeat, after.repeat);
  return {
    timing,
    fields,
    calendar,
    repeat,
    any: timing || calendar || repeat || Object.keys(fields).length > 0,
    /** "This one" can't change a series setting. */
    seriesOnly: calendar || repeat,
  };
}

export type Scope = 'this' | 'following' | 'all';

/**
 * The request for an edit. "This" and "following" take the occurrence's new
 * times as they are. "All" moves the series' own first start and end by the
 * same amount the occurrence moved, so the whole run shifts together.
 */
export function editRequest(
  before: FormState,
  after: FormState,
  occ: Occurrence,
  series: EventOut,
  scope: Scope,
): { method: 'PATCH'; path: string; body: Body } {
  const c = changes(before, after);
  const body: Body = { ...c.fields };
  if (scope !== 'this' && c.calendar) body.calendar_id = after.calendar_id;
  if (scope !== 'this' && c.repeat) body.recurrence_rule = toRule(after.repeat);
  if (c.timing) {
    const { start, end } = times(after, series.timezone);
    if (before.all_day !== after.all_day) body.all_day = after.all_day;
    if (scope === 'all' && series.recurrence_rule) {
      const ds = start.getTime() - times(before, series.timezone).start.getTime();
      const de = end.getTime() - times(before, series.timezone).end.getTime();
      body.start_time = iso(new Date(Date.parse(series.start_time) + ds));
      body.end_time = iso(new Date(Date.parse(series.end_time) + de));
    } else {
      body.start_time = iso(start);
      body.end_time = iso(end);
    }
  }
  if (!series.recurrence_rule || scope === 'all') return { method: 'PATCH', path: `/events/${series.id}`, body };
  const original = new Date(occ.original_start).toISOString().replace('.000Z', 'Z');
  return { method: 'PATCH', path: `/events/${series.id}/occurrences/${original}`, body: { ...body, scope } };
}
