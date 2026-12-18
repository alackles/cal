import { useEffect } from 'react';
import { Platform } from 'react-native';

/** Web keyboard shortcuts (← → and t), ignored while typing in a field or while a dialog is open. */
export function useKeys(map: Record<string, () => void>) {
  useEffect(() => {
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
}
