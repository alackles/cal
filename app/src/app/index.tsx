/**
 * The week view. `/?week=2026-12-13` shows the week containing that date.
 * Plain `/` opens on your preferred view for this device (lib/view.ts):
 * the list on phones until you pick otherwise.
 */
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';

import { CalendarScreen } from '@/components/CalendarScreen';
import { addDays, days, fmt, parseYMD, sameDay, startOfDay, startOfWeek, ymd } from '@/lib/dates';
import { useKeys } from '@/lib/useKeys';
import { preferredView } from '@/lib/view';

export default function Week() {
  const { week } = useLocalSearchParams<{ week?: string }>();
  const { width } = useWindowDimensions();
  const start = useMemo(() => startOfWeek(parseYMD(week) ?? new Date()), [week]);
  const shown = useMemo(() => days(start, 7), [start]);
  const today = startOfDay(new Date());
  const anchor = shown.some((d) => sameDay(d, today)) ? today : start;

  // "Today" sets the week explicitly, so it doesn't bounce through the redirect below.
  const go = (d: Date) => router.setParams({ week: ymd(d) });
  const keys = useMemo(
    () => ({
      ArrowLeft: () => go(addDays(start, -7)),
      ArrowRight: () => go(addDays(start, 7)),
      t: () => go(new Date()),
    }),
    [start],
  );
  useKeys(keys);

  const view = preferredView(width);
  if (!week && view !== 'week') return <Redirect href={view === 'month' ? '/month' : '/list'} />;

  return (
    <CalendarScreen
      days={shown}
      variant="week"
      anchor={anchor}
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
