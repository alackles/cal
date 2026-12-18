/** Saving and deleting events, and getting back to the calendar afterwards. */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, useNavigation } from 'expo-router';
import { useCallback } from 'react';

import { api } from './api';

export type Request = { method: 'POST' | 'PUT' | 'PATCH' | 'DELETE'; path: string; body?: unknown; query?: Record<string, string> };

const EVENT_KEYS = new Set(['events', 'event', 'occurrence']);
/** Anything drawn with your colors or tags: changing those refetches these too. */
const LOOK_KEYS = new Set([...EVENT_KEYS, 'tags', 'calendar-colors']);

export const send = (r: Request) => api<unknown>(r.path, { method: r.method, json: r.body, query: r.query });

/**
 * Any change to events: send it (or run a few requests in order), then
 * refetch everything event-shaped.
 */
export function useEventMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (r: Request | (() => Promise<unknown>)) => (typeof r === 'function' ? r() : send(r)),
    onSuccess: () => qc.invalidateQueries({ predicate: (q) => EVENT_KEYS.has(String(q.queryKey[0])) }),
  });
}

/** Changes to your tags and calendar colors: refetch them and everything they color. */
export function useLookMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (r: Request | (() => Promise<unknown>)) => (typeof r === 'function' ? r() : send(r)),
    onSuccess: () => qc.invalidateQueries({ predicate: (q) => LOOK_KEYS.has(String(q.queryKey[0])) }),
  });
}

/** File an event (the whole series) under one of your tags, or none. */
export const tagRequest = (eventId: string, tagId: number | null): Request => ({
  method: 'PUT',
  path: `/events/${eventId}/tag`,
  body: { tag_id: tagId },
});

/**
 * Pop the event screens (details, form) off the stack, back to whichever
 * calendar view opened them. Opened directly (a reload, a link), there's
 * nothing under them, so go to the calendar's front door instead.
 */
export function useBackToCalendar() {
  const navigation = useNavigation();
  return useCallback(() => {
    const state = navigation.getState();
    const routes = state?.routes ?? [];
    let i = routes.length - 1;
    while (i >= 0 && routes[i].name.startsWith('event/')) i--;
    const pops = routes.length - 1 - i;
    if (i >= 0 && pops > 0) router.dismiss(pops);
    else router.replace('/');
  }, [navigation]);
}

/** Back one screen, or to the calendar if there's nothing to go back to. */
export function back() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}
