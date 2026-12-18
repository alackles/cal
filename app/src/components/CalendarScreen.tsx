/** Shared shell for the week, day, and list screens: data, states, layout. */
import { router } from 'expo-router';
import { type ComponentProps, useMemo } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { addDays, ymd } from '@/lib/dates';
import { isShown, useHiddenCalendars } from '@/lib/hidden';
import { useCalendarColors, useCalendars, useOccurrences } from '@/lib/queries';
import { space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

import { AgendaList } from './AgendaList';
import { CalendarGrid } from './CalendarGrid';
import { CalendarToggles } from './CalendarToggles';
import { Guide } from './Guide';
import { TopBar } from './TopBar';
import { ViewSwitch } from './ViewSwitch';

type Props = {
  days: Date[];
  variant: 'week' | 'day' | 'list';
  /** The day to keep in view when switching views. */
  anchor: Date;
  bar: Omit<ComponentProps<typeof TopBar>, 'extra'>;
};

/** Week and list open a day when you tap one; the day view has nowhere further to go yet. */
const openDay = (d: Date) => router.push(`/day/${ymd(d)}`);

export function CalendarScreen({ days, variant, anchor, bar }: Props) {
  const p = usePalette();
  const events = useOccurrences(days[0], addDays(days[days.length - 1], 1));
  const calendars = useCalendars();
  const colors = useCalendarColors();
  const error = events.error ?? calendars.error ?? colors.error;
  const ready = events.data && calendars.data && colors.data;
  const [hidden, toggle] = useHiddenCalendars();
  const shown = useMemo(() => events.data?.filter((o) => isShown(o, hidden)), [events.data, hidden]);

  return (
    <View style={[styles.page, { backgroundColor: p.bg }]}>
      <TopBar
        {...bar}
        extra={
          <>
            {events.isFetching && ready ? <ActivityIndicator size="small" color={p.inkMuted} /> : null}
            <ViewSwitch current={variant} anchor={anchor} />
          </>
        }
      />
      <View style={styles.controls}>
        {calendars.data && colors.data ? (
          <CalendarToggles calendars={calendars.data} colors={colors.data} hidden={hidden} onToggle={toggle} />
        ) : (
          <View />
        )}
        <Guide />
      </View>
      {error ? (
        <View style={styles.center}>
          <Text accessibilityRole="alert" style={{ color: p.danger }}>
            Couldn't load the calendar: {error.message}
          </Text>
        </View>
      ) : !ready || !shown ? (
        <View style={styles.center}>
          <ActivityIndicator color={p.accent} />
        </View>
      ) : variant === 'list' ? (
        <AgendaList
          days={days}
          occurrences={shown}
          calendars={calendars.data}
          colors={colors.data}
          onOpenDay={openDay}
        />
      ) : (
        <CalendarGrid
          days={days}
          variant={variant}
          occurrences={shown}
          calendars={calendars.data}
          colors={colors.data}
          onOpenDay={variant === 'week' ? openDay : undefined}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: space(4), maxWidth: 1400, width: '100%', alignSelf: 'center' },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space(3),
    paddingBottom: space(3),
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
