/**
 * Day · Week · List. `anchor` is the day to keep in view when switching: the
 * day you're on, or today if it's in the week or list you're looking at.
 * Keys d, w, l do the same. Week and List are remembered as where `/` opens.
 */
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ymd } from '@/lib/dates';
import { useKeys } from '@/lib/useKeys';
import { rememberView } from '@/lib/view';
import { radius, space, type } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

type Mode = 'day' | 'week' | 'list';

export function ViewSwitch({ current, anchor }: { current: Mode; anchor: Date }) {
  const p = usePalette();
  const go = useMemo(
    () => (m: Mode) => {
      if (m === current) return;
      const d = ymd(anchor);
      if (m === 'day') router.navigate(`/day/${d}`);
      else {
        rememberView(m);
        router.navigate(m === 'week' ? `/?week=${d}` : `/list?from=${d}`);
      }
    },
    [current, anchor],
  );
  const keys = useMemo(() => ({ d: () => go('day'), w: () => go('week'), l: () => go('list') }), [go]);
  useKeys(keys);

  const seg = (m: Mode, label: string) => {
    const on = m === current;
    return (
      <Pressable
        key={m}
        accessibilityRole="tab"
        aria-selected={on}
        onPress={() => go(m)}
        style={({ pressed }) => [styles.seg, on && { backgroundColor: p.ink }, { opacity: pressed && !on ? 0.7 : 1 }]}>
        <Text style={[styles.label, { color: on ? p.surface : p.ink }]}>{label}</Text>
      </Pressable>
    );
  };
  return (
    <View accessibilityRole="tablist" style={[styles.wrap, { borderColor: p.line }]}>
      {seg('day', 'Day')}
      {seg('week', 'Week')}
      {seg('list', 'List')}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', borderWidth: 1, borderRadius: radius.md, padding: 2, gap: 2 },
  seg: { minHeight: 34, paddingHorizontal: space(2.5), borderRadius: radius.md - 2, justifyContent: 'center' },
  label: { fontSize: type.body, fontWeight: '600' },
});
