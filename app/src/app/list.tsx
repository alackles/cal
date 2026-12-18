/** The next seven days as a list. `/list?from=2026-12-21` starts there instead of today. */
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';

import { CalendarScreen } from '@/components/CalendarScreen';
import { addDays, days, fmt, parseYMD, sameDay, startOfDay, ymd } from '@/lib/dates';
import { useKeys } from '@/lib/useKeys';

const LENGTH = 7;

export default function List() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const start = useMemo(() => parseYMD(from) ?? startOfDay(new Date()), [from]);
  const shown = useMemo(() => days(start, LENGTH), [start]);
  const fromToday = sameDay(start, new Date());

  const go = (d: Date | null) => router.setParams({ from: d ? ymd(d) : undefined });
  const keys = useMemo(
    () => ({
      ArrowLeft: () => go(addDays(start, -LENGTH)),
      ArrowRight: () => go(addDays(start, LENGTH)),
      t: () => go(null),
    }),
    [start],
  );
  useKeys(keys);

  return (
    <CalendarScreen
      days={shown}
      variant="list"
      anchor={start}
      bar={{
        title: fromToday ? 'Next 7 days' : fmt.dayRange(shown[0], shown[LENGTH - 1]),
        onPrev: keys.ArrowLeft,
        onNext: keys.ArrowRight,
        onToday: keys.t,
        prevLabel: 'Previous 7 days',
        nextLabel: 'Next 7 days',
      }}
    />
  );
}
