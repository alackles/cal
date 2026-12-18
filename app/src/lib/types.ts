/** Shapes the API returns (backend/app/schemas.py is the source of truth). */

export type CalendarId = 'acacia' | 'katie' | 'charlie';

export type Me = { id: number; name: string; email: string; clock: '12h' | '24h' };

export type Calendar = {
  id: CalendarId;
  name: string;
  owner_user_id: number | null;
  editable: boolean;
};

export type Salience = 'fyi' | 'aware' | 'important';
export type Treatment = 'full' | Salience;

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
  reminder_minutes: number[];
  source: 'app' | 'outlook';
  tag_id: number | null;
  editable: boolean;
};
