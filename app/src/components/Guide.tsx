/**
 * A "?" button that opens a short guide to what the visual treatments mean.
 * It replaced the always-visible legend under the grid (2026-12-18).
 */
import { type ReactNode, useEffect, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { useAuth } from '@/lib/auth';
import { useKeys } from '@/lib/useKeys';
import { radius, space, type } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

import { Undecided } from './EventBlock';

export function Guide() {
  const p = usePalette();
  const [open, setOpen] = useState(false);
  const auth = useAuth();
  const { width } = useWindowDimensions();
  const hasKeys = Platform.OS === 'web' && width >= 640; // phones: no keyboard
  useKeys({ '?': () => setOpen(true) });

  // While open, swallow the calendar's keys (arrows, t, w) and close on Escape.
  // Capture listeners on window run before the screens' own listeners.
  useEffect(() => {
    if (!open || Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);

  const row = (swatch: object | null, title: string, body: ReactNode, icon?: ReactNode) => (
    <View style={styles.item}>
      <View style={styles.swatchCell}>{icon ?? (swatch && <View style={[styles.swatch, swatch]} />)}</View>
      <Text style={[styles.text, { color: p.ink }]}>
        <Text style={styles.strong}>{title}</Text> {body}
      </Text>
    </View>
  );
  const glyph = (g: string) => <Text style={[styles.glyph, { color: p.ink }]}>{g}</Text>;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="What the colors and styles mean"
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.qBtn, { borderColor: p.line, opacity: pressed ? 0.7 : 1 }]}>
        <Text style={[styles.qText, { color: p.ink }]}>?</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Close guide">
          {/* Pressable inside so taps on the card don't close it. */}
          <Pressable
            onPress={() => {}}
            style={[styles.card, { backgroundColor: p.surface, borderColor: p.line }]}
            accessibilityRole="none">
            <ScrollView contentContainerStyle={styles.cardBody}>
              <Text accessibilityRole="header" style={[styles.title, { color: p.ink }]}>
                Reading the calendar
              </Text>

              <Text style={[styles.section, { color: p.inkMuted }]}>How much it matters</Text>
              {row(
                { borderLeftWidth: 4, borderColor: p.ink, backgroundColor: p.line },
                'Plain.',
                'Your own events, and Charlie’s when you’re taking her. Your own never fade or go bold, whatever you marked them; that’s for your wife’s view.',
              )}
              {row(
                { borderLeftWidth: 2, borderColor: p.inkMuted, backgroundColor: p.line, opacity: 0.5 },
                'Faded.',
                'Your wife marked it FYI: good to know, nothing for you to do. Charlie’s events fade too when only your wife is taking her.',
              )}
              {row(
                { borderWidth: 2, borderLeftWidth: 6, borderColor: p.ink },
                'Bold, with “!”.',
                'Your wife marked it important: this one affects you.',
              )}
              {row(
                null,
                '“?”',
                'on one of Charlie’s events: nobody’s taking her yet. It shows in full to both of you until someone is.',
                <Undecided size={18} />,
              )}
              {row(
                { borderWidth: 1.5, borderStyle: 'dashed', borderColor: p.ink },
                'Dashed, “maybe”.',
                'An option rather than a plan, like storytime you might go to. It doesn’t block the time.',
              )}

              <Text style={[styles.section, { color: p.inkMuted }]}>Whose, and where from</Text>
              {row(null, 'A · K · C', 'on each event: whose calendar it’s on (Acacia, Katie, Charlie).')}
              {row(
                null,
                'Color',
                'is yours to choose: each calendar has a color, and your own tags recolor the events you file in them. Your wife never sees your colors or tags.',
              )}
              {row(null, 'Outlook', 'means it comes from Acacia’s work calendar and can only be changed there.')}
              {row(null, '↻', 'repeats.')}

              <Text style={[styles.section, { color: p.inkMuted }]}>Hiding calendars</Text>
              <Text style={[styles.text, { color: p.ink }]}>
                Tap Me, your wife, or Charlie above the calendar to hide those events. FYI ones hide; important ones
                stay, so nothing that matters disappears. Hiding Charlie hides only the events your wife is taking her
                to: the ones you’re taking her to, and the ones nobody is yet, stay. This device remembers your choice.
              </Text>

              {hasKeys && (
                <>
                  <Text style={[styles.section, { color: p.inkMuted }]}>Keys</Text>
                  <Text style={[styles.text, { color: p.ink }]}>
                    {glyph('← →')} back and forward · {glyph('t')} today · {glyph('d')} {glyph('w')} {glyph('l')} day,
                    week, list · {glyph('?')} this guide · {glyph('Esc')} close it
                  </Text>
                </>
              )}
            </ScrollView>
            <View style={styles.footer}>
              {auth.status === 'signedIn' ? (
                <Text style={[styles.text, { color: p.inkMuted }]}>
                  {auth.me.name} ·{' '}
                  <Text accessibilityRole="button" onPress={auth.logout} style={{ color: p.accent, fontWeight: '600' }}>
                    Log out
                  </Text>
                </Text>
              ) : (
                <View />
              )}
              <Pressable
                accessibilityRole="button"
                onPress={() => setOpen(false)}
                style={({ pressed }) => [styles.close, { backgroundColor: p.accent, opacity: pressed ? 0.8 : 1 }]}>
                <Text style={[styles.closeText, { color: p.onAccent }]}>Got it</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space(3),
    padding: space(4),
    paddingTop: space(2),
  },
  qBtn: {
    width: 40,
    height: 40,
    borderWidth: 1,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qText: { fontSize: type.body + 2, fontWeight: '700' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: space(4),
  },
  card: { width: '100%', maxWidth: 520, maxHeight: '90%', borderWidth: 1, borderRadius: radius.lg },
  cardBody: { padding: space(5), gap: space(3) },
  title: { fontSize: type.heading, fontWeight: '700' },
  section: {
    fontSize: type.small,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: space(2),
  },
  item: { flexDirection: 'row', gap: space(3), alignItems: 'flex-start' },
  swatchCell: { width: 26, paddingTop: 3 },
  swatch: { width: 26, height: 16, borderRadius: 3 },
  text: { flex: 1, fontSize: type.body, lineHeight: 20 },
  strong: { fontWeight: '700' },
  glyph: { fontWeight: '700' },
  close: {
    alignSelf: 'flex-end',
    minHeight: 40,
    paddingHorizontal: space(4),
    borderRadius: radius.md,
    justifyContent: 'center',
  },
  closeText: { fontSize: type.body, fontWeight: '700' },
});
