/**
 * Which view `/` opens on, remembered per device: the last of Week, Month,
 * or List you picked. With no choice yet, phones get the list and wider screens the
 * week.
 */
import { Platform } from 'react-native';

export type View = 'week' | 'month' | 'list';
const KEY = 'cal.view';

function storage(): Storage | null {
  return Platform.OS === 'web' && typeof localStorage !== 'undefined' ? localStorage : null;
}

export function preferredView(width: number): View {
  const saved = storage()?.getItem(KEY);
  if (saved === 'week' || saved === 'month' || saved === 'list') return saved;
  return width < 640 ? 'list' : 'week';
}

export function rememberView(v: View) {
  storage()?.setItem(KEY, v);
}
