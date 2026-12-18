/** A row of mutually exclusive choices (a radio group drawn as buttons). */
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { radius, space, type } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

type Option<T extends string> = { value: T; label: string; dot?: string };

type Props<T extends string> = {
  label: string;
  options: Option<T>[];
  /** null: none of them (e.g. a stored value the options can't show). */
  value: T | null;
  onChange: (v: T) => void;
  disabled?: boolean;
};

export function Segmented<T extends string>({ label, options, value, onChange, disabled }: Props<T>) {
  const p = usePalette();
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            aria-checked={on}
            disabled={disabled}
            onPress={() => onChange(o.value)}
            style={({ pressed }) => [
              styles.chip,
              on ? { backgroundColor: p.ink, borderColor: p.ink } : { borderColor: p.line },
              { opacity: disabled ? 0.5 : pressed ? 0.7 : 1 },
            ]}>
            {o.dot && <View style={[styles.dot, { backgroundColor: o.dot }]} />}
            <Text style={[styles.text, { color: on ? p.surface : p.ink }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
    minHeight: 40,
    paddingHorizontal: space(3),
    borderWidth: 1.5,
    borderRadius: radius.md,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  text: { fontSize: type.body, fontWeight: '600' },
});
