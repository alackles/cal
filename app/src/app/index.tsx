/** The week view. `/?week=2026-12-13` shows the week containing that date. */
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';

import { CalendarScreen } from '@/components/CalendarScreen';
import { addDays, days, fmt, parseYMD, startOfWeek, ymd } from '@/lib/dates';
import { useKeys } from '@/lib/useKeys';

export default function Week() {
  const { week } = useLocalSearchParams<{ week?: string }>();
  const { width } = useWindowDimensions();
  const start = useMemo(() => startOfWeek(parseYMD(week) ?? new Date()), [week]);
  const shown = useMemo(() => days(start, 7), [start]);

  const go = (d: Date | null) => router.setParams({ week: d ? ymd(d) : undefined });
  const keys = useMemo(
    () => ({
      ArrowLeft: () => go(addDays(start, -7)),
      ArrowRight: () => go(addDays(start, 7)),
      t: () => go(null),
    }),
    [start],
  );
  useKeys(keys);

  // Phones get today's day view; a week of seven columns doesn't fit.
  if (width < 640 && !week) return <Redirect href={`/day/${ymd(new Date())}`} />;

  return (
    <CalendarScreen
      days={shown}
      variant="week"
      onOpenDay={(d) => router.push(`/day/${ymd(d)}`)}
      bar={{
        title: fmt.monthSpan(shown[0], shown[6]),
        onPrev: keys.ArrowLeft,
        onNext: keys.ArrowRight,
        onToday: keys.t,
        prevLabel: 'Previous week',
        nextLabel: 'Next week',
      }}
    />
  );
}
