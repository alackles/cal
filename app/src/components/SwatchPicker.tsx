/** Pick one of the app's swatches (theme/swatches.ts). A radio group of color circles, each named for screen readers. */
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { SWATCHES } from '@/theme/swatches';
import { space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

type Props = { label: string; value: string | null; onChange: (hex: string) => void };

export function SwatchPicker({ label, value, onChange }: Props) {
  const p = usePalette();
  return (
    <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {SWATCHES.map((s) => {
        const on = value?.toLowerCase() === s.hex.toLowerCase();
        return (
          <Pressable
            key={s.hex}
            accessibilityRole="radio"
            aria-checked={on}
            accessibilityLabel={s.name}
            onPress={() => onChange(s.hex)}
            style={({ pressed }) => [
              styles.ring,
              { borderColor: on ? p.ink : 'transparent', opacity: pressed ? 0.7 : 1 },
            ]}>
            <View style={[styles.dot, { backgroundColor: s.hex }]}>
              {on && <Text style={styles.tick}>✓</Text>}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // Two rows of six, which fit the tag dialog on a 360px phone.
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(1.5), maxWidth: 6 * 40 + 5 * space(1.5) },
  ring: { width: 40, height: 40, borderRadius: 20, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  tick: { color: '#FFFDF9', fontSize: 16, fontWeight: '800', textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 2 },
});
