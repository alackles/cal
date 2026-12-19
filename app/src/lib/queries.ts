/** Server data, cached by TanStack Query. */
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { api } from './api';
import type { Calendar, CalendarId, EventOut, Occurrence, OutlookStatus, Tag } from './types';
import { anchorAllDay } from './zones';

export function useOccurrences(start: Date, end: Date) {
  const s = start.toISOString();
  const e = end.toISOString();
  return useQuery({
    queryKey: ['events', s, e],
    queryFn: async () => (await api<Occurrence[]>('/events', { query: { start: s, end: e } })).map(anchorAllDay),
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

/** Your tags (private to you), alphabetical. */
export function useTags() {
  return useQuery({
    queryKey: ['tags'],
    queryFn: async () =>
      (await api<Tag[]>('/tags')).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })),
  });
}

/** One occurrence, for the event screen. `at` is its original_start. */
export function useOccurrence(id: string, at: string) {
  return useQuery({
    queryKey: ['occurrence', id, at],
    queryFn: async () => anchorAllDay(await api<Occurrence>(`/events/${id}/occurrences/${utc(at)}`)),
    retry: false,
  });
}

/** The series an occurrence belongs to (its rule, its first start, your edit rights). */
export function useEvent(id: string) {
  return useQuery({ queryKey: ['event', id], queryFn: () => api<EventOut>(`/events/${id}`), retry: false });
}

/** How the Outlook mirror is doing, for the "last updated" line. Rechecked every minute. */
export function useOutlookStatus() {
  return useQuery({
    queryKey: ['outlook-status'],
    queryFn: () => api<OutlookStatus>('/outlook/status'),
    refetchInterval: 60_000,
  });
}

/** Times in URL paths go as UTC with a Z: a "+" offset would decode to a space. */
export const utc = (iso: string) => new Date(iso).toISOString().replace('.000Z', 'Z');
