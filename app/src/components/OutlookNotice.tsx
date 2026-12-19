/**
 * On the calendar, only when the Outlook mirror is more than 30 minutes behind
 * (DECISIONS.md, 2026-12-19). The always-on line is in Settings.
 */
import { StyleSheet, Text } from 'react-native';

import { ago } from '@/lib/dates';
import { useOutlookStatus } from '@/lib/queries';
import { useNow } from '@/lib/useNow';
import { radius, space, type } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

export function OutlookNotice() {
  const p = usePalette();
  const now = useNow();
  const status = useOutlookStatus();
  const s = status.data;
  if (!s || !s.stale) return null;
  const text = s.last_success_at
    ? `Outlook events may be out of date: last updated ${ago(new Date(s.last_success_at), now)}.`
    : 'Outlook events haven’t loaded yet.';
  return (
    <Text
      accessibilityRole="alert"
      style={[styles.box, { color: p.ink, borderColor: p.accent, backgroundColor: p.surface }]}>
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: 1.5,
    borderRadius: radius.md,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    marginBottom: space(3),
    fontSize: type.body,
    lineHeight: 20,
  },
});
