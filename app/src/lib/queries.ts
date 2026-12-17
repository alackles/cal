/** Server data, cached by TanStack Query. */
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { api } from './api';
import type { Calendar, CalendarId, Occurrence } from './types';

export function useOccurrences(start: Date, end: Date) {
  const s = start.toISOString();
  const e = end.toISOString();
  return useQuery({
    queryKey: ['events', s, e],
    queryFn: () => api<Occurrence[]>('/events', { query: { start: s, end: e } }),
    placeholderData: keepPreviousData, // keep the old week on screen while the next loads
  });
}

export function useCalendars() {
  return useQuery({ queryKey: ['calendars'], queryFn: () => api<Calendar[]>('/calendars'), staleTime: Infinity });
}

/** Your color for each calendar (private to you). */
export function useCalendarColors() {
  return useQuery({
    queryKey: ['calendar-colors'],
    queryFn: () => api<Record<CalendarId, string>>('/me/calendar-colors'),
  });
}
