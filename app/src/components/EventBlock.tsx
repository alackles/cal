/**
 * One occurrence, drawn from its `display` block (computed per viewer by the
 * API). DESIGN.md's rules, and spec "Calendar-specific visual treatments":
 *
 * - Fill: a tint of display.color (your tag's color, else your calendar color),
 *   with a solid bar on the left. Dark ink on a tint keeps text readable.
 * - fyi (partner's): fainter tint, thin bar, muted title, no time. The title
 *   always shows (DECISIONS.md, 2026-11-14).
 * - important (partner's): bold border in the color, thick bar, bold title, "!".
 * - undecided (Charlie's, nobody taking her yet): the full look plus a "?"
 *   badge. Not dashed: dashed means "maybe". Charlie's events otherwise look
 *   full if you're taking her and fyi if only your wife is (DECISIONS.md, 2026-12-18).
 * - background (dashed): dashed border, faintest tint, no bar, and the word
 *   "maybe", so the cue isn't only visual.
 * - The calendar's letter (A/K/C) in your color for that calendar, so whose
 *   event it is never depends on color alone, even when a tag recolors it.
 * - Outlook-mirrored: an "Outlook" badge.
 */
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { takersCue } from '@/lib/household';
import { useFmt } from '@/lib/useFmt';
import type { Occurrence } from '@/lib/types';
import { mix } from '@/theme/color';
import { radius, space } from '@/theme/tokens';
import { useIsDark, usePalette } from '@/theme/useTheme';

const TINT = {
  light: { normal: 0.24, fyi: 0.11, dashed: 0.08 },
  dark: { normal: 0.34, fyi: 0.17, dashed: 0.12 },
};

/** An occurrence's colors and edges, from its treatment. Shared with the month view. */
export function useEventLook(occ: Occurrence) {
  const p = usePalette();
  const tint = useIsDark() ? TINT.dark : TINT.light;
  const d = occ.display;
  const fyi = d.treatment === 'fyi';
  const important = d.treatment === 'important';
  const border: ViewStyle = d.dashed
    ? { borderWidth: 1.5, borderStyle: 'dashed', borderColor: d.color }
    : important
      ? { borderWidth: 2, borderColor: d.color }
      : {};
  return {
    fyi,
    important,
    undecided: d.treatment === 'undecided',
    fill: mix(d.color, p.surface, d.dashed ? tint.dashed : fyi ? tint.fyi : tint.normal),
    /** Width of the solid bar on the left. */
    bar: d.dashed ? 0 : important ? 6 : fyi ? 2 : 4,
    border,
  };
}

/** What a screen reader says for an event: everything the look shows, in words. */
export function eventLabel(occ: Occurrence, calendarName: string, fmt: ReturnType<typeof useFmt>): string {
  const d = occ.display;
  return [
    occ.title,
    `${calendarName}'s calendar`,
    occ.all_day ? 'all day' : fmt.range(new Date(occ.start), new Date(occ.end)),
    d.dashed && 'maybe',
    d.treatment === 'important' && 'important',
    occ.calendar_id === 'charlie' ? takersCue(d.treatment) : d.treatment === 'fyi' && 'just so you know',
    d.source_badge && 'from Outlook',
    occ.recurring && 'repeats',
  ]
    .filter(Boolean)
    .join(', ');
}

type Props = {
  occ: Occurrence;
  calendarName: string;
  calendarColor: string;
  variant: 'week' | 'day' | 'allDay';
  heightPx?: number;
  onPress?: () => void;
  style?: ViewStyle;
};

export function EventBlock({ occ, calendarName, calendarColor, variant, heightPx, onPress, style }: Props) {
  const p = usePalette();
  const fmt = useFmt();
  const { fill, bar, border, fyi, important, undecided } = useEventLook(occ);
  const d = occ.display;
  const start = new Date(occ.start);
  const end = new Date(occ.end);

  // Meta text sits on a tinted fill, so plain inkMuted can fall below AA there.
  const meta = mix(p.ink, p.inkMuted, 0.5);

  const roomy = variant === 'day' || (heightPx ?? 0) >= 36;
  const showTime = !occ.all_day && !fyi && roomy;
  const titleLines = variant === 'allDay' ? 1 : Math.max(1, Math.floor(((heightPx ?? 40) - (showTime ? 18 : 4)) / 17));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={eventLabel(occ, calendarName, fmt)}
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.block,
        { backgroundColor: fill, opacity: pressed ? 0.75 : 1 },
        border,
        hovered && { shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 4 },
        style,
      ]}>
      {bar > 0 && <View style={[styles.bar, { width: bar, backgroundColor: d.color }]} />}
      <View style={[styles.body, variant === 'allDay' && styles.bodyRow]}>
        <View style={styles.titleRow}>
          <View style={[styles.badge, { backgroundColor: mix(calendarColor, p.surface, 0.45) }]}>
            <Text style={[styles.badgeText, { color: p.ink }]}>{calendarName[0]}</Text>
          </View>
          {important && <Text style={[styles.bang, { color: p.ink }]}>!</Text>}
          {undecided && <Undecided />}
          <Text
            numberOfLines={titleLines}
            style={[
              styles.title,
              variant === 'day' && styles.titleDay,
              { color: fyi ? p.inkMuted : p.ink, fontWeight: important ? '700' : fyi ? '400' : '600' },
            ]}>
            {occ.title}
          </Text>
        </View>
        {(showTime || (roomy && (d.dashed || d.source_badge))) && (
          <Text numberOfLines={1} style={[styles.meta, { color: meta }]}>
            {[
              showTime && fmt.range(start, end),
              occ.recurring && showTime && '↻',
              d.dashed && 'maybe',
              d.source_badge && 'Outlook',
            ]
              .filter(Boolean)
              .join('  ·  ')}
          </Text>
        )}
        {variant === 'day' && occ.location && (
          <Text numberOfLines={1} style={[styles.meta, { color: meta }]}>
            {occ.location}
          </Text>
        )}
        {variant === 'day' && occ.description && (heightPx ?? 0) >= 90 && (
          <Text numberOfLines={2} style={[styles.meta, { color: meta }]}>
            {occ.description}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

/** The "?" on a Charlie event nobody's taking her to yet. Shared with the list. */
export function Undecided({ size = 15 }: { size?: number }) {
  const p = usePalette();
  return (
    <View
      style={[
        styles.ask,
        { width: size, height: size, borderRadius: size / 2, borderColor: p.ink, backgroundColor: p.surface },
      ]}>
      <Text style={[styles.askText, { color: p.ink, fontSize: size - 5, lineHeight: size - 3 }]}>?</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  ask: { borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  askText: { fontWeight: '800' },
  block: { flexDirection: 'row', borderRadius: radius.sm, overflow: 'hidden' },
  bar: { alignSelf: 'stretch' },
  body: { flex: 1, paddingHorizontal: space(1.5), paddingVertical: 3, gap: 1 },
  bodyRow: { flexDirection: 'row', alignItems: 'center', gap: space(2), paddingVertical: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 4, flexShrink: 1 },
  badge: { width: 15, height: 15, borderRadius: 3, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  badgeText: { fontSize: 10, fontWeight: '700' },
  bang: { fontSize: 13, fontWeight: '800', lineHeight: 17 },
  title: { fontSize: 13, lineHeight: 17, flexShrink: 1 },
  titleDay: { fontSize: 15, lineHeight: 19 },
  meta: { fontSize: 11.5, lineHeight: 15 },
});
