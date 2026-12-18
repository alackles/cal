/**
 * Days side by side: a header per day, an all-day row, then a scrolling
 * 24-hour grid with events placed by time. The week view passes 7 days; the
 * day view passes 1.
 */
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { sameDay } from '@/lib/dates';
import { useFmt } from '@/lib/useFmt';
import { placeTimed, splitDay } from '@/lib/layout';
import type { Calendar, CalendarId, Occurrence } from '@/lib/types';
import { space, type } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

import { EventBlock } from './EventBlock';

const GUTTER = 56;
const FIRST_VISIBLE_HOUR = 7;

type Props = {
  days: Date[];
  occurrences: Occurrence[];
  calendars: Calendar[];
  colors: Record<CalendarId, string>;
  variant: 'week' | 'day';
  onOpenDay?: (day: Date) => void;
};

export function CalendarGrid({ days, occurrences, calendars, colors, variant, onOpenDay }: Props) {
  const p = usePalette();
  const fmt = useFmt();
  const hour = variant === 'day' ? 60 : 48;
  const now = useNow();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const names = useMemo(() => Object.fromEntries(calendars.map((c) => [c.id, c.name])), [calendars]);

  const perDay = useMemo(
    () =>
      days.map((day) => {
        const { allDay, timed } = splitDay(occurrences, day);
        return { day, allDay, placed: placeTimed(timed, day) };
      }),
    [days, occurrences],
  );
  const maxAllDay = Math.max(0, ...perDay.map((d) => d.allDay.length));

  useEffect(() => {
    // A little above the hour, so its label isn't cut in half.
    scroll.current?.scrollTo({ y: FIRST_VISIBLE_HOUR * hour - 12, animated: false });
  }, [hour]);

  const block = (occ: Occurrence, v: 'week' | 'day' | 'allDay', heightPx?: number) => (
    <EventBlock
      occ={occ}
      variant={v}
      heightPx={heightPx}
      calendarName={names[occ.calendar_id] ?? occ.calendar_id}
      calendarColor={colors[occ.calendar_id] ?? occ.display.color}
      onPress={
        variant === 'week'
          ? () => onOpenDay?.(new Date(Math.max(Date.parse(occ.start), perDay[0].day.getTime())))
          : undefined
      }
      style={v === 'allDay' ? styles.allDayBlock : undefined}
    />
  );

  return (
    <View style={[styles.wrap, { backgroundColor: p.surface, borderColor: p.line }]}>
      {/* Day headers */}
      <View style={[styles.row, styles.headerRow, { borderColor: p.line }]}>
        <View style={{ width: GUTTER }} />
        {days.map((day) => {
          const today = sameDay(day, now);
          return (
            <Pressable
              key={day.getTime()}
              style={styles.dayHeader}
              onPress={onOpenDay ? () => onOpenDay(day) : undefined}
              accessibilityRole={onOpenDay ? 'button' : 'header'}
              accessibilityLabel={`${fmt.longDay(day)}${today ? ', today' : ''}`}>
              <Text style={[styles.weekday, { color: today ? p.accent : p.inkMuted }]}>{fmt.weekday(day)}</Text>
              <View style={[styles.dateDot, today && { backgroundColor: p.accent }]}>
                <Text style={[styles.dateNum, { color: today ? p.onAccent : p.ink }]}>{day.getDate()}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* All-day row */}
      <View style={[styles.row, styles.allDayRow, { borderColor: p.line, minHeight: maxAllDay ? undefined : 10 }]}>
        <View style={[styles.gutterCell, { width: GUTTER }]}>
          {maxAllDay > 0 && <Text style={[styles.gutterText, { color: p.inkMuted }]}>all day</Text>}
        </View>
        {perDay.map(({ day, allDay }) => (
          <View key={day.getTime()} style={styles.allDayCell}>
            {allDay.map((o) => (
              <View key={`${o.event_id}/${o.original_start}`}>{block(o, 'allDay')}</View>
            ))}
          </View>
        ))}
      </View>

      {/* Timed grid */}
      <ScrollView ref={scroll} style={styles.scroll}>
        <View style={[styles.row, { height: 24 * hour }]}>
          <View style={{ width: GUTTER }}>
            {Array.from({ length: 23 }, (_, i) => i + 1).map((h) => (
              <Text key={h} style={[styles.hourLabel, { top: h * hour - 8, color: p.inkMuted }]}>
                {fmt.hour(h)}
              </Text>
            ))}
          </View>
          {perDay.map(({ day, placed }) => (
            <View key={day.getTime()} style={[styles.dayCol, { borderColor: p.line }]}>
              {Array.from({ length: 24 }, (_, h) => (
                <View key={h} style={[styles.hourLine, { top: h * hour, borderColor: p.line }]} />
              ))}
              {placed.map((pl) => {
                const top = (pl.top / 60) * hour;
                const height = Math.max(((pl.bottom - pl.top) / 60) * hour - 2, 18);
                return (
                  <View
                    key={`${pl.occ.event_id}/${pl.occ.original_start}`}
                    style={{
                      position: 'absolute',
                      top,
                      height,
                      left: `${(pl.col / pl.cols) * 100}%`,
                      width: `${100 / pl.cols}%`,
                      paddingHorizontal: 1.5,
                    }}>
                    {block(pl.occ, variant, height)}
                  </View>
                );
              })}
              {sameDay(day, now) && (
                <View
                  accessibilityLabel={`now, ${fmt.time(now)}`}
                  style={[
                    styles.nowLine,
                    { top: ((now.getHours() * 60 + now.getMinutes()) / 60) * hour, backgroundColor: p.accent },
                  ]}
                />
              )}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

/** The current time, updated every minute (for the now line and "today"). */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

const styles = StyleSheet.create({
  wrap: { flex: 1, borderWidth: 1, borderRadius: 10, overflow: 'hidden' },
  row: { flexDirection: 'row' },
  headerRow: { borderBottomWidth: 1, paddingVertical: space(2) },
  dayHeader: { flex: 1, alignItems: 'center', gap: 2, minHeight: 44, justifyContent: 'center' },
  weekday: { fontSize: type.small, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  dateDot: {
    minWidth: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  dateNum: { fontSize: 17, fontWeight: '600' },
  allDayRow: { borderBottomWidth: 1, paddingVertical: 3 },
  gutterCell: { justifyContent: 'center', alignItems: 'flex-end', paddingRight: space(2) },
  gutterText: { fontSize: 11 },
  allDayCell: { flex: 1, gap: 2, paddingHorizontal: 1.5 },
  allDayBlock: { minHeight: 22 },
  scroll: { flex: 1 },
  hourLabel: { position: 'absolute', right: space(2), fontSize: 11 },
  dayCol: { flex: 1, borderLeftWidth: 1, position: 'relative' },
  hourLine: { position: 'absolute', left: 0, right: 0, borderTopWidth: StyleSheet.hairlineWidth },
  nowLine: { position: 'absolute', left: 0, right: 0, height: 2, zIndex: 5 },
});
