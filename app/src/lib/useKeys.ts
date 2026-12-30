import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { Platform } from 'react-native';

/**
 * Web keyboard shortcuts (← → and t), ignored while typing in a field or while
 * a dialog is open. Only the screen in front listens: the ones you came from
 * stay mounted underneath, and would each answer the same key.
 */
export function useKeys(map: Record<string, () => void>) {
  const listen = useCallback(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || (el && /INPUT|TEXTAREA|SELECT/.test(el.tagName))) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const fn = map[e.key];
      if (fn) {
        e.preventDefault();
        fn();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [map]);
  useFocusEffect(listen);
}
