import { Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';

import { usePalette } from '@/theme/useTheme';
import { radius, space, type } from '@/theme/tokens';

type Props = {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'quiet';
  disabled?: boolean;
  style?: ViewStyle;
  accessibilityLabel?: string;
};

/** A 44pt-minimum touch target (DESIGN.md accessibility). */
export function Button({ label, onPress, kind = 'primary', disabled, style, accessibilityLabel }: Props) {
  const p = usePalette();
  const primary = kind === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: primary ? p.accent : 'transparent',
          borderColor: primary ? p.accent : p.line,
          opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
        },
        style,
      ]}>
      <Text style={[styles.label, { color: primary ? p.onAccent : p.ink }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: space(4),
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: type.body, fontWeight: '600' },
});
