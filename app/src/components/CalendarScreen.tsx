/** Shared shell for the week and day screens: data, states, layout. */
import { type ComponentProps } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { addDays } from '@/lib/dates';
import { useCalendarColors, useCalendars, useOccurrences } from '@/lib/queries';
import { space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

import { CalendarGrid } from './CalendarGrid';
import { Legend } from './Legend';
import { TopBar } from './TopBar';

type Props = {
  days: Date[];
  variant: 'week' | 'day';
  bar: ComponentProps<typeof TopBar>;
  onOpenDay?: (day: Date) => void;
};

export function CalendarScreen({ days, variant, bar, onOpenDay }: Props) {
  const p = usePalette();
  const events = useOccurrences(days[0], addDays(days[days.length - 1], 1));
  const calendars = useCalendars();
  const colors = useCalendarColors();
  const error = events.error ?? calendars.error ?? colors.error;
  const ready = events.data && calendars.data && colors.data;

  return (
    <View style={[styles.page, { backgroundColor: p.bg }]}>
      <TopBar
        {...bar}
        extra={
          <>
            {events.isFetching && ready ? <ActivityIndicator size="small" color={p.inkMuted} /> : null}
            {bar.extra}
          </>
        }
      />
      {error ? (
        <View style={styles.center}>
          <Text accessibilityRole="alert" style={{ color: p.danger }}>
            Couldn't load the calendar: {error.message}
          </Text>
        </View>
      ) : !ready ? (
        <View style={styles.center}>
          <ActivityIndicator color={p.accent} />
        </View>
      ) : (
        <CalendarGrid
          days={days}
          variant={variant}
          occurrences={events.data}
          calendars={calendars.data}
          colors={colors.data}
          onOpenDay={onOpenDay}
        />
      )}
      <Legend />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: space(4), maxWidth: 1400, width: '100%', alignSelf: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
