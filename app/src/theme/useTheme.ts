/**
 * Light or dark. By default it follows the device; the theme button can pin
 * it to light or dark instead. That choice is remembered per device
 * (localStorage on web), like the calendar toggles.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { Platform, useColorScheme } from 'react-native';

import { dark, light, type Palette } from './tokens';

export type ThemeChoice = 'auto' | 'light' | 'dark';
const KEY = 'cal.theme';
const listeners = new Set<() => void>();

function storage(): Storage | null {
  return Platform.OS === 'web' && typeof localStorage !== 'undefined' ? localStorage : null;
}

let current: ThemeChoice = (() => {
  const v = storage()?.getItem(KEY);
  return v === 'light' || v === 'dark' ? v : 'auto';
})();

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Your choice (auto, light, dark) and a setter. */
export function useThemeChoice(): [ThemeChoice, (c: ThemeChoice) => void] {
  const choice = useSyncExternalStore(subscribe, () => current);
  const set = useCallback((c: ThemeChoice) => {
    current = c;
    if (c === 'auto') storage()?.removeItem(KEY);
    else storage()?.setItem(KEY, c);
    listeners.forEach((l) => l());
  }, []);
  return [choice, set];
}

export function useIsDark(): boolean {
  const system = useColorScheme();
  const [choice] = useThemeChoice();
  return choice === 'auto' ? system === 'dark' : choice === 'dark';
}

/** The current palette. */
export function usePalette(): Palette {
  return useIsDark() ? dark : light;
}
