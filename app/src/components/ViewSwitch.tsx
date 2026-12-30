/**
 * Day · Week · Month · List. `anchor` is the day to keep in view when
 * switching: the day you're on, or today if it's in the week, month, or list
 * you're looking at. Keys d, w, m, l do the same. All but Day are remembered
 * as where `/` opens. `wide` fills the row it's in (phones).
 */
import { type Href, router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ymd } from '@/lib/dates';
import { useKeys } from '@/lib/useKeys';
import { rememberView } from '@/lib/view';
import { radius, space, type } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

type Mode = 'day' | 'week' | 'month' | 'list';

const path = {
  week: (d: string) => `/?week=${d}`,
  month: (d: string) => `/month?month=${d.slice(0, 7)}`,
  list: (d: string) => `/list?from=${d}`,
};

export function ViewSwitch({ current, anchor, wide }: { current: Mode; anchor: Date; wide?: boolean }) {
  const p = usePalette();
  const go = useMemo(
    () => (m: Mode) => {
      if (m === current) return;
      const d = ymd(anchor);
      if (m === 'day') router.navigate(`/day/${d}`);
      else {
        rememberView(m);
        router.navigate(path[m](d) as Href);
      }
    },
    [current, anchor],
  );
  const keys = useMemo(() => ({ d: () => go('day'), w: () => go('week'), m: () => go('month'), l: () => go('list') }), [go]);
  useKeys(keys);

  const seg = (m: Mode, label: string) => {
    const on = m === current;
    return (
      <Pressable
        key={m}
        accessibilityRole="tab"
        aria-selected={on}
        onPress={() => go(m)}
        style={({ pressed }) => [styles.seg, wide && styles.segWide, on && { backgroundColor: p.ink }, { opacity: pressed && !on ? 0.7 : 1 }]}>
        <Text style={[styles.label, { color: on ? p.surface : p.ink }]}>{label}</Text>
      </Pressable>
    );
  };
  return (
    <View accessibilityRole="tablist" style={[styles.wrap, wide && styles.wrapWide, { borderColor: p.line }]}>
      {seg('day', 'Day')}
      {seg('week', 'Week')}
      {seg('month', 'Month')}
      {seg('list', 'List')}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', borderWidth: 1, borderRadius: radius.md, padding: 2, gap: 2 },
  seg: { minHeight: 34, paddingHorizontal: space(2.5), borderRadius: radius.md - 2, justifyContent: 'center' },
  wrapWide: { alignSelf: 'stretch' },
  segWide: { flex: 1, alignItems: 'center' },
  label: { fontSize: type.body, fontWeight: '600' },
});
