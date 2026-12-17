/**
 * Where the login token lives.
 *
 * Web: localStorage. Phones (Phase 3) will swap in expo-secure-store, which is
 * async, so callers go through loadToken() once at startup and then read the
 * in-memory copy synchronously.
 */
import { Platform } from 'react-native';

const KEY = 'cal.token';
let current: string | null = null;

function storage(): Storage | null {
  return Platform.OS === 'web' && typeof localStorage !== 'undefined' ? localStorage : null;
}

export async function loadToken(): Promise<string | null> {
  current = storage()?.getItem(KEY) ?? current;
  return current;
}

export function getToken(): string | null {
  return current;
}

export async function setToken(token: string | null): Promise<void> {
  current = token;
  const s = storage();
  if (!s) return;
  if (token) s.setItem(KEY, token);
  else s.removeItem(KEY);
}
