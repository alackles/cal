/** One day, with more detail per event. `/day/2026-12-18`. */
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, Text } from 'react-native';

import { CalendarScreen } from '@/components/CalendarScreen';
import { addDays, fmt, parseYMD, startOfDay, ymd } from '@/lib/dates';
import { useKeys } from '@/lib/useKeys';
import { usePalette } from '@/theme/useTheme';

export default function Day() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const p = usePalette();
  const day = useMemo(() => parseYMD(date) ?? startOfDay(new Date()), [date]);
  const shown = useMemo(() => [day], [day]);

  const go = (d: Date) => router.setParams({ date: ymd(d) });
  const keys = useMemo(
    () => ({
      ArrowLeft: () => go(addDays(day, -1)),
      ArrowRight: () => go(addDays(day, 1)),
      t: () => go(startOfDay(new Date())),
      w: () => router.navigate(`/?week=${ymd(day)}`),
    }),
    [day],
  );
  useKeys(keys);

  return (
    <CalendarScreen
      days={shown}
      variant="day"
      bar={{
        title: fmt.longDay(day),
        onPrev: keys.ArrowLeft,
        onNext: keys.ArrowRight,
        onToday: keys.t,
        prevLabel: 'Previous day',
        nextLabel: 'Next day',
        extra: (
          <Pressable accessibilityRole="link" onPress={keys.w} style={{ minHeight: 40, justifyContent: 'center' }}>
            <Text style={{ color: p.accent, fontWeight: '600' }}>Week</Text>
          </Pressable>
        ),
      }}
    />
  );
}
