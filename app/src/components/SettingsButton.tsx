/** Top right: the way into Settings (colors, tags, clock, theme, Log out). */
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { usePalette } from '@/theme/useTheme';

export function SettingsButton() {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Settings"
      onPress={() => router.push('/settings')}
      style={({ pressed }) => [styles.btn, { borderColor: p.line, opacity: pressed ? 0.7 : 1 }]}>
      {/* U+FE0E asks for the plain text glyph, not a color emoji. */}
      <Text style={[styles.glyph, { color: p.ink }]}>⚙︎</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { width: 40, height: 40, borderWidth: 1, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  glyph: { fontSize: 22, lineHeight: 26 },
});
