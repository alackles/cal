/** Top right: cycles the theme through Match device → Light → Dark. */
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { type ThemeChoice, useIsDark, usePalette, useThemeChoice } from '@/theme/useTheme';

const NEXT: Record<ThemeChoice, ThemeChoice> = { auto: 'light', light: 'dark', dark: 'auto' };
const NAME: Record<ThemeChoice, string> = { auto: 'matching this device', light: 'light', dark: 'dark' };
// U+FE0E asks for the plain text glyph, not a color emoji.
const GLYPH: Record<Exclude<ThemeChoice, 'auto'>, string> = { light: '☀︎', dark: '☾︎' };

export function ThemeButton() {
  const p = usePalette();
  const isDark = useIsDark();
  const [choice, setChoice] = useThemeChoice();
  const next = NEXT[choice];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Theme: ${NAME[choice]}${choice === 'auto' ? ` (${isDark ? 'dark' : 'light'} now)` : ''}. Switch to ${NAME[next]}.`}
      onPress={() => setChoice(next)}
      style={({ pressed }) => [styles.btn, { borderColor: p.line, opacity: pressed ? 0.7 : 1 }]}>
      {choice === 'auto' ? (
        // Half light, half dark, drawn rather than a ◐ glyph, which some fonts render badly.
        <View style={[styles.half, { borderColor: p.ink }]}>
          <View style={[styles.halfFill, { backgroundColor: p.ink }]} />
        </View>
      ) : (
        <Text style={[styles.glyph, { color: p.ink }]}>{GLYPH[choice]}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { width: 40, height: 40, borderWidth: 1, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  glyph: { fontSize: 18, lineHeight: 22 },
  half: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, overflow: 'hidden' },
  halfFill: { position: 'absolute', left: 0, top: 0, bottom: 0, width: '50%' },
});
