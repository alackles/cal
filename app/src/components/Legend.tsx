/** What the visual treatments mean. Phase 1 has no onboarding, so say it here. */
import { StyleSheet, Text, View } from 'react-native';

import { space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

export function Legend() {
  const p = usePalette();
  const item = (swatch: object, label: string) => (
    <View style={styles.item}>
      <View style={[styles.swatch, swatch]} />
      <Text style={[styles.text, { color: p.inkMuted }]}>{label}</Text>
    </View>
  );
  return (
    <View style={styles.row} accessibilityRole="summary">
      {item({ borderLeftWidth: 4, borderColor: p.ink, backgroundColor: p.line }, 'yours, Charlie’s, or partner’s “aware”')}
      {item({ borderLeftWidth: 2, borderColor: p.inkMuted, backgroundColor: p.surface, opacity: 0.6 }, 'faded: partner’s FYI')}
      {item({ borderWidth: 2, borderLeftWidth: 6, borderColor: p.ink }, 'bold + !: partner says important')}
      {item({ borderWidth: 1.5, borderStyle: 'dashed', borderColor: p.ink }, 'dashed: maybe (background)')}
      <Text style={[styles.text, { color: p.inkMuted }]}>A · K · C: whose calendar</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space(4), paddingTop: space(3), alignItems: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: space(1.5) },
  swatch: { width: 22, height: 14, borderRadius: 3 },
  text: { fontSize: 12 },
});
