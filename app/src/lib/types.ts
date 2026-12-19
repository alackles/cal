/** Shapes the API returns (backend/app/schemas.py is the source of truth). */

export type CalendarId = 'acacia' | 'katie' | 'charlie';

export type Me = { id: number; name: string; email: string; clock: '12h' | '24h' };

export type Calendar = {
  id: CalendarId;
  name: string;
  owner_user_id: number | null;
  editable: boolean;
};

export type Salience = 'fyi' | 'important';
/**
 * full: yours, or Charlie's when you're taking her. fyi / important: your wife's,
 * by salience; fyi also for Charlie's when only your wife is taking her.
 * undecided: Charlie's with nobody taking her yet.
 */
export type Treatment = 'full' | Salience | 'undecided';

/** How *you* should draw an occurrence. Private to you. */
export type Display = {
  color: string;
  tag_id: number | null;
  treatment: Treatment;
  dashed: boolean;
  editable: boolean;
  source_badge: boolean;
};

export type Occurrence = {
  event_id: string;
  original_start: string;
  start: string;
  end: string;
  calendar_id: CalendarId;
  created_by: number;
  title: string;
  description: string | null;
  location: string | null;
  all_day: boolean;
  timezone: string;
  recurrence_rule: string | null;
  recurring: boolean;
  is_exception: boolean;
  attendance_mode: 'committed' | 'background';
  salience: Salience;
  /** Charlie's events: user ids of whoever's taking her. Empty = undecided. */
  takers: number[];
  reminder_minutes: number[];
  source: 'app' | 'outlook';
  display: Display;
};

export type Tag = { id: number; name: string; color: string; sort_order: number };

/** A series (or one-off event) as stored: GET /api/events/{id}. */
export type EventOut = {
  id: string;
  calendar_id: CalendarId;
  created_by: number;
  title: string;
  description: string | null;
  location: string | null;
  start_time: string;
  end_time: string;
  all_day: boolean;
  timezone: string;
  recurrence_rule: string | null;
  attendance_mode: 'committed' | 'background';
  salience: Salience;
  takers: number[];
  reminder_minutes: number[];
  source: 'app' | 'outlook';
  tag_id: number | null;
  editable: boolean;
  /** A mirrored (Outlook) event whose salience and attendance you may set (its calendar's owner). */
  adjustable: boolean;
};

/** GET /api/outlook/status: how the mirror's last run went. All null if it has never run. */
export type OutlookStatus = {
  last_attempt_at: string | null;
  last_success_at: string | null;
  last_error: string | null;
  event_count: number | null;
  /** It has run, but hasn't succeeded in the last 30 minutes. */
  stale: boolean;
};
