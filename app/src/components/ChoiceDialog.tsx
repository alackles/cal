/**
 * A small dialog with a question and a few buttons, e.g. This one / This and
 * following / All. Esc or a tap outside cancels.
 */
import { useEffect } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { radius, space, type } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

export type Choice = {
  label: string;
  onPress: () => void;
  danger?: boolean;
  disabled?: boolean;
  /** Shown under the button, e.g. why it's disabled. */
  note?: string;
};

type Props = {
  open: boolean;
  title: string;
  message?: string;
  choices: Choice[];
  onCancel: () => void;
};

export function ChoiceDialog({ open, title, message, choices, onCancel }: Props) {
  const p = usePalette();

  // While open, the page's keys are off, and Esc cancels.
  useEffect(() => {
    if (!open || Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onCancel]);

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel} accessibilityLabel="Cancel">
        <Pressable
          onPress={() => {}}
          accessibilityRole="none"
          aria-modal
          style={[styles.card, { backgroundColor: p.surface, borderColor: p.line }]}>
          <Text accessibilityRole="header" style={[styles.title, { color: p.ink }]}>
            {title}
          </Text>
          {message ? <Text style={[styles.message, { color: p.inkMuted }]}>{message}</Text> : null}
          <View style={styles.choices}>
            {choices.map((c) => (
              <View key={c.label}>
                <Pressable
                  accessibilityRole="button"
                  disabled={c.disabled}
                  onPress={c.onPress}
                  style={({ pressed }) => [
                    styles.choice,
                    { borderColor: c.danger ? p.danger : p.line, opacity: c.disabled ? 0.45 : pressed ? 0.7 : 1 },
                  ]}>
                  <Text style={[styles.choiceText, { color: c.danger ? p.danger : p.ink }]}>{c.label}</Text>
                </Pressable>
                {c.note ? <Text style={[styles.note, { color: p.inkMuted }]}>{c.note}</Text> : null}
              </View>
            ))}
            <Pressable
              accessibilityRole="button"
              onPress={onCancel}
              style={({ pressed }) => [styles.cancel, { opacity: pressed ? 0.7 : 1 }]}>
              <Text style={[styles.choiceText, { color: p.accent }]}>Cancel</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: space(4),
  },
  card: { width: '100%', maxWidth: 380, borderWidth: 1, borderRadius: radius.lg, padding: space(5), gap: space(2) },
  title: { fontSize: type.heading - 2, fontWeight: '700' },
  message: { fontSize: type.body, lineHeight: 20 },
  choices: { gap: space(2), marginTop: space(2) },
  choice: { minHeight: 44, borderWidth: 1.5, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  choiceText: { fontSize: type.body + 1, fontWeight: '600' },
  note: { fontSize: type.small, marginTop: 4, textAlign: 'center' },
  cancel: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
