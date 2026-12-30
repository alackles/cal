/** Shared shell for the week, day, month, and list screens: data, states, layout. */
import { router } from 'expo-router';
import { type ComponentProps, useMemo } from 'react';
import { ActivityIndicator, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { addDays, sameDay, ymd } from '@/lib/dates';
import { isShown, useHiddenCalendars } from '@/lib/hidden';
import { useCalendarColors, useCalendars, useOccurrences } from '@/lib/queries';
import type { Occurrence } from '@/lib/types';
import { useKeys } from '@/lib/useKeys';
import { space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

import { AgendaList } from './AgendaList';
import { Button } from './Button';
import { CalendarGrid } from './CalendarGrid';
import { CalendarToggles } from './CalendarToggles';
import { Guide } from './Guide';
import { MonthGrid } from './MonthGrid';
import { TopBar } from './TopBar';
import { OutlookNotice } from './OutlookNotice';
import { TzNotice } from './TzNotice';
import { ViewSwitch } from './ViewSwitch';

type Props = {
  days: Date[];
  variant: 'week' | 'day' | 'month' | 'list';
  /** The day to keep in view when switching views. */
  anchor: Date;
  bar: Omit<ComponentProps<typeof TopBar>, 'extra'>;
};

/** Week, month, and list open a day when you tap its header; any view opens an event when you tap it. */
const openDay = (d: Date) => router.push(`/day/${ymd(d)}`);
const openEvent = (o: Occurrence) => router.push(`/event/${o.event_id}?at=${encodeURIComponent(o.original_start)}`);

/** A new event on `day`: at `minutes` past midnight, or all day if null. */
const newAt = (day: Date, minutes: number | null) => {
  const q = minutes === null ? 'allDay=1' : `time=${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  router.push(`/event/new?date=${ymd(day)}&${q}`);
};

export function CalendarScreen({ days, variant, anchor, bar }: Props) {
  const p = usePalette();
  const events = useOccurrences(days[0], addDays(days[days.length - 1], 1));
  const calendars = useCalendars();
  const colors = useCalendarColors();
  const error = events.error ?? calendars.error ?? colors.error;
  const ready = events.data && calendars.data && colors.data;
  const [hidden, toggle] = useHiddenCalendars();
  // Same breakpoint as TopBar: on a phone the guide moves up to the title row, and + New shrinks to +.
  const narrow = useWindowDimensions().width < 640;
  const shown = useMemo(() => events.data?.filter((o) => isShown(o, hidden)), [events.data, hidden]);

  // + New starts on today if it's on screen, else the first day shown (of the month itself, in the
  // month view); the time defaults to the next hour.
  const newDay = variant === 'month' ? anchor : (days.find((d) => sameDay(d, new Date())) ?? days[0]);
  const createOn = (d: Date) => router.push(sameDay(d, new Date()) ? '/event/new' : `/event/new?date=${ymd(d)}`);
  const create = () => createOn(newDay);
  const keys = useMemo(() => ({ n: create }), [newDay]);
  useKeys(keys);

  return (
    <View style={[styles.page, { backgroundColor: p.bg }]}>
      <TopBar
        {...bar}
        extra={
          <>
            {events.isFetching && ready ? <ActivityIndicator size="small" color={p.inkMuted} /> : null}
            {!narrow && <ViewSwitch current={variant} anchor={anchor} />}
          </>
        }
      />
      {/* On a phone, four views don't fit beside ‹ Today ›. */}
      {narrow && (
        <View style={styles.switchRow}>
          <ViewSwitch current={variant} anchor={anchor} wide />
        </View>
      )}
      <TzNotice />
      <OutlookNotice />
      <View style={styles.controls}>
        {calendars.data && colors.data ? (
          <CalendarToggles calendars={calendars.data} colors={colors.data} hidden={hidden} onToggle={toggle} />
        ) : (
          <View />
        )}
        <View style={styles.controlsRight}>
          <Button label={narrow ? '+' : '+ New'} onPress={create} accessibilityLabel="New event" />
          {!narrow && <Guide />}
        </View>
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
          onOpenEvent={openEvent}
        />
      ) : variant === 'month' ? (
        <MonthGrid
          days={days}
          month={anchor}
          occurrences={shown}
          calendars={calendars.data}
          narrow={narrow}
          onOpenDay={openDay}
          onOpenEvent={openEvent}
          onNew={createOn}
        />
      ) : (
        <CalendarGrid
          days={days}
          variant={variant}
          occurrences={shown}
          calendars={calendars.data}
          colors={colors.data}
          onOpenDay={variant === 'week' ? openDay : undefined}
          onOpenEvent={openEvent}
          onNew={newAt}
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
  controlsRight: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  switchRow: { paddingBottom: space(3) },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
