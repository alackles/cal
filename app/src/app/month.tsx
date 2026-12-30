/** A month as six weeks. `/month?month=2027-01` picks one; plain `/month` is this month. */
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';

import { CalendarScreen } from '@/components/CalendarScreen';
import { fmt, parseYMD, startOfDay, ymd } from '@/lib/dates';
import { monthDays } from '@/lib/month';
import { useKeys } from '@/lib/useKeys';

export default function Month() {
  const { month } = useLocalSearchParams<{ month?: string }>();
  const today = startOfDay(new Date());
  const first = useMemo(() => {
    const d = parseYMD(month && `${month}-01`) ?? new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  }, [month]);
  const shown = useMemo(() => monthDays(first), [first]);
  const isThisMonth = ymd(today).slice(0, 7) === ymd(first).slice(0, 7);

  const go = (d: Date) => router.setParams({ month: ymd(d).slice(0, 7) });
  const keys = useMemo(
    () => ({
      ArrowLeft: () => go(new Date(first.getFullYear(), first.getMonth() - 1, 1)),
      ArrowRight: () => go(new Date(first.getFullYear(), first.getMonth() + 1, 1)),
      t: () => go(new Date()),
    }),
    [first],
  );
  useKeys(keys);

  return (
    <CalendarScreen
      days={shown}
      variant="month"
      anchor={isThisMonth ? today : first}
      bar={{
        title: fmt.monthSpan(first, first),
        onPrev: keys.ArrowLeft,
        onNext: keys.ArrowRight,
        onToday: keys.t,
        prevLabel: 'Previous month',
        nextLabel: 'Next month',
      }}
    />
  );
}
