/**
 * The list view: day headers with each day's events under them, in the shape
 * of Outlook's agenda widget. A dot in the event's color, the calendar's
 * initial, the title, a second line of details, and the time and length on
 * the right. Treatments carry over from the grid: important is bold with "!",
 * fyi is muted, a "maybe" gets a hollow dot, and a Charlie event nobody's
 * taking her to yet gets a "?".
 */
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { agenda, type AgendaItem } from '@/lib/agenda';
import { takersCue } from '@/lib/household';
import { addDays, duration, sameDay } from '@/lib/dates';
import type { Calendar, CalendarId, Occurrence } from '@/lib/types';
import { useFmt } from '@/lib/useFmt';
import { useNow } from '@/lib/useNow';
import { mix } from '@/theme/color';
import { radius, space, type } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

import { Undecided } from './EventBlock';

type Props = {
  days: Date[];
  occurrences: Occurrence[];
  calendars: Calendar[];
  colors: Record<CalendarId, string>;
  onOpenDay: (day: Date) => void;
  onOpenEvent: (occ: Occurrence) => void;
};

export function AgendaList({ days, occurrences, calendars, colors, onOpenDay, onOpenEvent }: Props) {
  const p = usePalette();
  const fmt = useFmt();
  const names = Object.fromEntries(calendars.map((c) => [c.id, c.name]));
  const now = useNow();
  const today = now;

  const heading = (day: Date) => {
    const rel = sameDay(day, today) ? 'Today' : sameDay(day, addDays(today, 1)) ? 'Tomorrow' : null;
    return rel ? `${rel} · ${fmt.longDay(day)}` : fmt.longDay(day);
  };

  /** Right-hand column: when it starts (or "all day"), then how long. */
  const when = (it: AgendaItem): [string, string] => {
    const s = new Date(it.occ.start);
    const e = new Date(it.occ.end);
    if (it.allDay) return ['all day', it.dayOf ? `day ${it.dayOf[0]} of ${it.dayOf[1]}` : ''];
    if (it.startsBefore) return it.endsAfter ? ['all day', 'continues'] : [`until ${fmt.time(e)}`, 'continues'];
    return [fmt.time(s), duration(s, e)];
  };

  const row = (it: AgendaItem) => {
    const { occ } = it;
    const d = occ.display;
    const important = d.treatment === 'important';
    const fyi = d.treatment === 'fyi';
    const undecided = d.treatment === 'undecided';
    const calColor = colors[occ.calendar_id] ?? d.color;
    const calName = names[occ.calendar_id] ?? occ.calendar_id;
    const [top, bottom] = when(it);
    const details = [occ.location, occ.recurring && '↻', d.dashed && 'maybe', d.source_badge && 'Outlook']
      .filter(Boolean)
      .join(' · ');
    const label = [
      occ.title,
      `${calName}’s calendar`,
      top,
      bottom,
      important && 'important',
      occ.calendar_id === 'charlie' ? takersCue(d.treatment) : fyi && 'FYI',
      d.dashed && 'maybe',
      occ.location,
      d.source_badge && 'from Outlook',
    ]
      .filter(Boolean)
      .join(', ');
    return (
      <Pressable
        key={`${occ.event_id}/${occ.original_start}`}
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => onOpenEvent(occ)}
        style={({ pressed }) => [styles.row, { borderColor: p.line, opacity: pressed ? 0.7 : 1 }]}>
        <View
          style={[
            styles.dot,
            d.dashed ? { borderWidth: 2, borderColor: d.color, borderStyle: 'dashed' } : { backgroundColor: d.color },
          ]}
        />
        <View style={styles.middle}>
          <View style={styles.titleLine}>
            <View style={[styles.badge, { backgroundColor: mix(calColor, p.surface, 0.45) }]}>
              <Text style={[styles.badgeText, { color: p.ink }]}>{calName[0]}</Text>
            </View>
            {undecided && <Undecided size={18} />}
            <Text
              numberOfLines={2}
              style={[
                styles.title,
                { color: fyi ? p.inkMuted : p.ink, fontWeight: important ? '700' : fyi ? '400' : '600' },
              ]}>
              {important ? '! ' : ''}
              {occ.title}
            </Text>
          </View>
          {details ? (
            <Text numberOfLines={1} style={[styles.details, { color: p.inkMuted }]}>
              {details}
            </Text>
          ) : null}
        </View>
        <View style={styles.right}>
          <Text style={[styles.time, { color: fyi ? p.inkMuted : p.ink }]}>{top}</Text>
          {bottom ? <Text style={[styles.dur, { color: p.inkMuted }]}>{bottom}</Text> : null}
        </View>
      </Pressable>
    );
  };

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollBody}>
      <View style={[styles.card, { backgroundColor: p.surface, borderColor: p.line }]}>
        {agenda(occurrences, days[0], days.length, now).map(({ day, items, ended }, i) => {
          const isToday = sameDay(day, today);
          return (
            <View key={day.getTime()}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${heading(day)}: open the day`}
                onPress={() => onOpenDay(day)}
                style={[styles.dayHead, { backgroundColor: p.bg, borderColor: p.line }, i === 0 && styles.first]}>
                <Text style={[styles.dayText, { color: isToday ? p.accent : p.inkMuted }]}>{heading(day)}</Text>
              </Pressable>
              {items.length ? (
                items.map((it) => row(it))
              ) : (
                <Text style={[styles.empty, { color: p.inkMuted }]}>
                  {ended ? 'Nothing more today' : 'Nothing planned'}
                </Text>
              )}
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  scrollBody: { alignItems: 'center' },
  card: { width: '100%', maxWidth: 760, borderWidth: 1, borderRadius: 10, overflow: 'hidden' },
  dayHead: {
    paddingHorizontal: space(4),
    paddingVertical: space(2),
    borderTopWidth: 1,
    minHeight: 40,
    justifyContent: 'center',
  },
  first: { borderTopWidth: 0 },
  dayText: { fontSize: type.body, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    paddingHorizontal: space(4),
    paddingVertical: space(2.5),
    minHeight: 56,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  dot: { width: 12, height: 12, borderRadius: 6 },
  middle: { flex: 1, gap: 2 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: space(1.5) },
  badge: { width: 18, height: 18, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 11, fontWeight: '700' },
  title: { flex: 1, fontSize: 16 },
  details: { fontSize: type.small + 1 },
  right: { alignItems: 'flex-end', minWidth: 64 },
  time: { fontSize: type.body + 1, fontWeight: '600', fontVariant: ['tabular-nums'] },
  dur: { fontSize: type.small + 1, fontVariant: ['tabular-nums'] },
  empty: { paddingHorizontal: space(4), paddingVertical: space(3), fontSize: type.body, fontStyle: 'italic' },
});
