/**
 * One button per calendar: Me, your partner, Charlie. All on by default.
 * Turning one off hides that calendar's events from your view, except the
 * important ones.
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/lib/auth';
import type { Calendar, CalendarId } from '@/lib/types';
import { mix } from '@/theme/color';
import { radius, space, type } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

type Props = {
  calendars: Calendar[];
  colors: Record<CalendarId, string>;
  hidden: ReadonlySet<CalendarId>;
  onToggle: (id: CalendarId) => void;
};

export function CalendarToggles({ calendars, colors, hidden, onToggle }: Props) {
  const p = usePalette();
  const auth = useAuth();
  const myId = auth.status === 'signedIn' ? auth.me.id : null;
  // Mine first, then my partner's, then the shared one (Charlie's).
  const rank = (c: Calendar) => (c.owner_user_id === myId ? 0 : c.owner_user_id !== null ? 1 : 2);
  const ordered = [...calendars].sort((a, b) => rank(a) - rank(b));

  return (
    <View style={styles.row} accessibilityLabel="Calendars to show">
      {ordered.map((c) => {
        const on = !hidden.has(c.id);
        const color = colors[c.id] ?? p.inkMuted;
        const label = c.owner_user_id === myId ? 'Me' : c.name;
        return (
          <Pressable
            key={c.id}
            accessibilityRole="checkbox"
            aria-checked={on}
            accessibilityLabel={`${label}${c.owner_user_id === myId ? ` (${c.name})` : ''}: ${on ? 'shown' : c.owner_user_id === null ? 'hidden, except when you’re taking her or nobody is yet' : 'hidden, except important events'}`}
            onPress={() => onToggle(c.id)}
            style={({ pressed }) => [
              styles.chip,
              on
                ? { backgroundColor: mix(color, p.surface, 0.3), borderColor: color }
                : { backgroundColor: 'transparent', borderColor: p.line },
              { opacity: pressed ? 0.7 : 1 },
            ]}>
            <View style={[styles.dot, on ? { backgroundColor: color } : { borderWidth: 1.5, borderColor: color }]} />
            <Text style={[styles.label, { color: on ? p.ink : p.inkMuted }]}>{label}</Text>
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
  label: { fontSize: type.body, fontWeight: '600' },
});
