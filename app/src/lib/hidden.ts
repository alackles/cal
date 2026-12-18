/**
 * Which calendars you've hidden, remembered per device (localStorage on web).
 * Not synced to the server: it's a view setting, and a phone and a laptop can
 * reasonably want different ones.
 *
 * A hidden calendar still shows what matters to you (DECISIONS.md, 2026-12-18):
 * on your own calendar and your wife's, its important events; on Charlie's,
 * the events you're taking her to and the ones nobody is taking her to yet.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import type { CalendarId, Occurrence } from './types';

const KEY = 'cal.hidden';
const listeners = new Set<() => void>();
let current: ReadonlySet<CalendarId> = read();

function storage(): Storage | null {
  return Platform.OS === 'web' && typeof localStorage !== 'undefined' ? localStorage : null;
}

function read(): ReadonlySet<CalendarId> {
  try {
    const raw = storage()?.getItem(KEY);
    return new Set(raw ? (JSON.parse(raw) as CalendarId[]) : []);
  } catch {
    return new Set();
  }
}

function write(next: ReadonlySet<CalendarId>) {
  current = next;
  storage()?.setItem(KEY, JSON.stringify([...next]));
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useHiddenCalendars(): [ReadonlySet<CalendarId>, (id: CalendarId) => void] {
  const hidden = useSyncExternalStore(subscribe, () => current);
  const toggle = useCallback((id: CalendarId) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    write(next);
  }, []);
  return [hidden, toggle];
}

/** Whether an occurrence is drawn, given the hidden calendars. */
export function isShown(occ: Occurrence, hidden: ReadonlySet<CalendarId>): boolean {
  if (!hidden.has(occ.calendar_id)) return true;
  // Charlie's events have no salience of their own; who's taking her decides.
  if (occ.calendar_id === 'charlie') return occ.display.treatment !== 'fyi';
  return occ.salience === 'important';
}
