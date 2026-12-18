/** Shown when the device isn't on the calendar's home time zone (DECISIONS.md, 2026-12-18). */
import { StyleSheet, Text } from 'react-native';

import { deviceZone, HOME_ZONE, zoneName } from '@/lib/zones';
import { radius, space, type } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

export function TzNotice({ compact }: { compact?: boolean }) {
  const p = usePalette();
  const here = deviceZone();
  if (here === HOME_ZONE) return null;
  const text = compact
    ? `Times here are ${zoneName(here)} (this device), not ${zoneName(HOME_ZONE)}.`
    : `This device is on ${zoneName(here)}, so times are shown in ${zoneName(here)}, not ${zoneName(HOME_ZONE)}. All-day events keep their dates.`;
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
