import { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { useAuth } from '@/lib/auth';
import { radius, space, type } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

import { ThemeButton } from './ThemeButton';

type Props = {
  title: string;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  prevLabel: string;
  nextLabel: string;
  extra?: ReactNode;
};

export function TopBar({ title, onPrev, onNext, onToday, prevLabel, nextLabel, extra }: Props) {
  const p = usePalette();
  const auth = useAuth();
  // On a phone the title gets its own row above the buttons.
  const narrow = useWindowDimensions().width < 640;
  const navBtn = (label: string, a11y: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      style={({ pressed }) => [styles.btn, { borderColor: p.line, opacity: pressed ? 0.7 : 1 }]}>
      <Text style={[styles.btnText, { color: p.ink }]}>{label}</Text>
    </Pressable>
  );
  const heading = (
    <Text
      accessibilityRole="header"
      style={[styles.title, narrow ? styles.titleNarrow : null, { color: p.ink }]}
      numberOfLines={1}>
      {title}
    </Text>
  );
  return (
    <View>
      {narrow && (
        <View style={styles.titleRow}>
          {heading}
          <ThemeButton />
        </View>
      )}
      <View style={styles.bar}>
        <View style={styles.left}>
          {navBtn('‹', prevLabel, onPrev)}
          {navBtn('Today', 'Go to today', onToday)}
          {navBtn('›', nextLabel, onNext)}
          {!narrow && heading}
        </View>
        <View style={styles.right}>
          {extra}
          {/* On a phone there's no room; Log out lives in the "?" guide there. */}
          {auth.status === 'signedIn' && !narrow && (
            <>
              <Text style={[styles.who, { color: p.inkMuted }]}>{auth.me.name}</Text>
              <Pressable accessibilityRole="button" onPress={auth.logout} style={styles.logout}>
                <Text style={[styles.who, { color: p.accent }]}>Log out</Text>
              </Pressable>
            </>
          )}
          {!narrow && <ThemeButton />}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space(3),
    paddingBottom: space(3),
    flexWrap: 'wrap',
  },
  left: { flexDirection: 'row', alignItems: 'center', gap: space(2), flexShrink: 1 },
  right: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  btn: {
    minWidth: 44,
    minHeight: 40,
    paddingHorizontal: space(3),
    borderWidth: 1,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { fontSize: type.body, fontWeight: '600' },
  title: { fontSize: type.heading, fontWeight: '700', marginLeft: space(2), flexShrink: 1 },
  titleNarrow: { marginLeft: 0, flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space(3), marginBottom: space(3) },
  who: { fontSize: type.body },
  logout: { minHeight: 40, justifyContent: 'center' },
});
