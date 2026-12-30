/**
 * Six weeks of seven days. Each week is a strip of cells with its events laid
 * over them (lib/month.ts decides where), so an event over several days is one
 * bar. How many fit depends on the height of the window.
 *
 * On a phone the events are too small to hit, so a tap anywhere in a cell
 * opens that day. On a wider screen an event opens the event, the date opens
 * the day, and empty space starts a new event. No A/K/C letters here: the
 * event's color says whose it is (DECISIONS.md, 2026-12-30).
 */
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { sameDay } from '@/lib/dates';
import { layoutWeek, type MonthWeek, type Segment, WEEKS } from '@/lib/month';
import type { Calendar, Occurrence } from '@/lib/types';
import { useFmt } from '@/lib/useFmt';
import { useNow } from '@/lib/useNow';
import { radius, space, type } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

import { eventLabel, Undecided, useEventLook } from './EventBlock';

/** Heights in px: the date line, and one event with the gap under it. */
const SIZE = { wide: { date: 30, chip: 20, gap: 2 }, narrow: { date: 23, chip: 15, gap: 1 } };
/** Rows never get shorter than this many events; past that, the month scrolls. */
const MIN_LANES = 3;
const DAY = 100 / 7;

type Props = {
  days: Date[];
  /** Any day in the month shown; the other months' days are dimmed. */
  month: Date;
  occurrences: Occurrence[];
  calendars: Calendar[];
  narrow: boolean;
  onOpenDay: (day: Date) => void;
  onOpenEvent: (occ: Occurrence) => void;
  onNew: (day: Date) => void;
};

export function MonthGrid({ days, month, occurrences, calendars, narrow, onOpenDay, onOpenEvent, onNew }: Props) {
  const p = usePalette();
  const fmt = useFmt();
  const now = useNow();
  const size = narrow ? SIZE.narrow : SIZE.wide;
  const step = size.chip + size.gap;
  const [height, setHeight] = useState(0);
  const rowHeight = Math.max(size.date + MIN_LANES * step + 2, height / WEEKS);
  const capacity = Math.floor((rowHeight - size.date - 2) / step);
  const names = useMemo(() => Object.fromEntries(calendars.map((c) => [c.id, c.name])), [calendars]);

  const weeks = useMemo(
    () => Array.from({ length: WEEKS }, (_, w) => layoutWeek(occurrences, days.slice(w * 7, w * 7 + 7), capacity)),
    [days, occurrences, capacity],
  );

  const cell = (week: MonthWeek, day: Date, d: number) => {
    const today = sameDay(day, now);
    const outside = day.getMonth() !== month.getMonth();
    const count = week.segments.filter((g) => g.first <= d && d <= g.last).length + week.more[d];
    const name = `${fmt.longDay(day)}${today ? ', today' : ''}`;
    const date = (
      <View style={[styles.dot, narrow && styles.dotNarrow, today && { backgroundColor: p.accent }]}>
        <Text
          style={[
            styles.date,
            narrow && styles.dateNarrow,
            { color: today ? p.onAccent : outside ? p.inkMuted : p.ink, fontWeight: outside ? '400' : '600' },
          ]}>
          {day.getDate()}
        </Text>
      </View>
    );
    const more = week.more[d] > 0 && (
      <Text numberOfLines={1} style={[styles.more, narrow && styles.moreNarrow, { color: p.ink }]}>
        +{week.more[d]} more
      </Text>
    );
    const moreAt = { top: size.date + (capacity - 1) * step, height: size.chip };
    const look = [styles.cell, { borderColor: p.line }, outside && { backgroundColor: p.bg }];
    if (narrow) {
      return (
        <Pressable
          key={day.getTime()}
          accessibilityRole="button"
          accessibilityLabel={`${name}, ${count === 1 ? '1 event' : `${count || 'no'} events`}`}
          onPress={() => onOpenDay(day)}
          style={({ pressed }) => [...look, pressed && { backgroundColor: p.line }]}>
          <View style={styles.dateLine}>{date}</View>
          <View style={[styles.moreBox, styles.moreBoxNarrow, moreAt]}>{more}</View>
        </Pressable>
      );
    }
    return (
      <View key={day.getTime()} style={look}>
        {/* Not a tab stop, like the week's empty slots; + New is the keyboard way. */}
        <Pressable
          tabIndex={-1}
          accessibilityLabel={`New event on ${fmt.longDay(day)}`}
          onPress={() => onNew(day)}
          style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [
            StyleSheet.absoluteFill,
            hovered && { backgroundColor: outside ? p.line : p.bg },
          ]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={name}
          onPress={() => onOpenDay(day)}
          style={styles.dateButton}>
          {date}
        </Pressable>
        {more && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${week.more[d]} more on ${fmt.longDay(day)}`}
            onPress={() => onOpenDay(day)}
            style={[styles.moreBox, moreAt]}>
            {more}
          </Pressable>
        )}
      </View>
    );
  };

  return (
    <View style={[styles.wrap, { backgroundColor: p.surface, borderColor: p.line }]}>
      <View style={[styles.weekdays, { borderColor: p.line }]}>
        {days.slice(0, 7).map((day) => (
          <Text key={day.getTime()} style={[styles.weekday, { color: p.inkMuted }]}>
            {fmt.weekday(day)}
          </Text>
        ))}
      </View>
      <ScrollView style={styles.scroll} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
        {height > 0 &&
          weeks.map((week, w) => (
            <View
              key={week.days[0].getTime()}
              style={[styles.week, { height: rowHeight, borderColor: p.line }, w === 0 && styles.firstWeek]}>
              {week.days.map((day, d) => cell(week, day, d))}
              {week.segments.map((g) => (
                <View
                  key={`${g.occ.event_id}/${g.occ.original_start}/${g.first}`}
                  pointerEvents={narrow ? 'none' : 'auto'}
                  aria-hidden={narrow}
                  style={{
                    position: 'absolute',
                    top: size.date + g.lane * step,
                    height: size.chip,
                    left: `${g.first * DAY}%`,
                    width: `${(g.last - g.first + 1) * DAY}%`,
                    paddingLeft: g.before ? 0 : narrow ? 1.5 : 3,
                    paddingRight: g.after ? 0 : narrow ? 1 : 3,
                  }}>
                  <Chip
                    seg={g}
                    narrow={narrow}
                    calendarName={names[g.occ.calendar_id] ?? g.occ.calendar_id}
                    onPress={() => onOpenEvent(g.occ)}
                  />
                </View>
              ))}
            </View>
          ))}
      </ScrollView>
    </View>
  );
}

type ChipProps = { seg: Segment; narrow: boolean; calendarName: string; onPress: () => void };

/** One event on one line, in the same look as the week view's blocks. */
function Chip({ seg, narrow, calendarName, onPress }: ChipProps) {
  const p = usePalette();
  const fmt = useFmt();
  const { occ, before, after } = seg;
  const { fill, bar, border, fyi, important, undecided } = useEventLook(occ);
  const showTime = !narrow && !occ.all_day && !fyi && !before;
  const body = (
    <>
      {bar > 0 && !before && (
        <View style={{ width: narrow ? bar / 2 + 1 : bar, alignSelf: 'stretch', backgroundColor: occ.display.color }} />
      )}
      <View style={[styles.chipBody, narrow && styles.chipBodyNarrow]}>
        {important && <Text style={[styles.bang, narrow && styles.textNarrow, { color: p.ink }]}>!</Text>}
        {undecided && <Undecided size={narrow ? 11 : 14} />}
        {showTime && <Text style={[styles.time, { color: p.ink }]}>{fmt.time(new Date(occ.start))}</Text>}
        <Text
          numberOfLines={narrow ? undefined : 1}
          style={[
            styles.title,
            narrow && styles.textNarrow,
            narrow && CLIP,
            { color: fyi ? p.inkMuted : p.ink, fontWeight: important ? '700' : fyi ? '400' : '600' },
          ]}>
          {occ.title}
        </Text>
      </View>
    </>
  );
  const shape = [
    styles.chip,
    { backgroundColor: fill },
    border,
    before && { borderTopLeftRadius: 0, borderBottomLeftRadius: 0, borderLeftWidth: 0 },
    after && { borderTopRightRadius: 0, borderBottomRightRadius: 0, borderRightWidth: 0 },
  ];
  if (narrow) return <View style={shape}>{body}</View>; // the cell underneath takes the tap
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={eventLabel(occ, calendarName, fmt)}
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        ...shape,
        { opacity: pressed ? 0.75 : 1 },
        hovered && { shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 4 },
      ]}>
      {body}
    </Pressable>
  );
}

/** Cut a title off at the edge: in a 50px cell, "…" would cost a letter or two. (Web-only CSS.) */
const CLIP = { whiteSpace: 'nowrap' } as unknown as TextStyle;

const styles = StyleSheet.create({
  wrap: { flex: 1, borderWidth: 1, borderRadius: 10, overflow: 'hidden' },
  weekdays: { flexDirection: 'row', borderBottomWidth: 1, paddingVertical: space(1.5) },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontSize: type.small,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  scroll: { flex: 1 },
  week: { flexDirection: 'row', borderTopWidth: 1 },
  firstWeek: { borderTopWidth: 0 },
  cell: { flex: 1, borderLeftWidth: 1, marginLeft: -1 },
  dateLine: { alignItems: 'center', paddingTop: 1 },
  dateButton: { alignSelf: 'flex-start', padding: 2 },
  dot: { minWidth: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  dotNarrow: { minWidth: 21, height: 21, borderRadius: 11 },
  date: { fontSize: type.body },
  dateNarrow: { fontSize: type.small },
  moreBox: { position: 'absolute', left: 0, right: 0, paddingHorizontal: 5, justifyContent: 'center' },
  moreBoxNarrow: { paddingHorizontal: 2 },
  more: { fontSize: type.small, fontWeight: '600' },
  moreNarrow: { fontSize: 10 },
  chip: { flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: radius.sm, overflow: 'hidden' },
  chipBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 5, overflow: 'hidden' },
  chipBodyNarrow: { gap: 2, paddingHorizontal: 2 },
  bang: { fontSize: 13, fontWeight: '800' },
  time: { fontSize: 11.5, fontVariant: ['tabular-nums'] },
  title: { fontSize: 13, lineHeight: 16, flexShrink: 1 },
  textNarrow: { fontSize: 10.5, lineHeight: 13 },
});
