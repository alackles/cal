/**
 * Settings (Step 8): your colors for the three calendars, your tags, your
 * clock, this device's theme, how the Outlook mirror is doing, and Log out. Colors and tags are private to you
 * (DESIGN.md); the clock is per account; the theme is per device.
 */
import { type ReactNode, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Segmented } from '@/components/Segmented';
import { SwatchPicker } from '@/components/SwatchPicker';
import { TagDialog } from '@/components/TagDialog';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { back, useLookMutation } from '@/lib/eventActions';
import { ago } from '@/lib/dates';
import { useCalendarColors, useCalendars, useOutlookStatus, useTags } from '@/lib/queries';
import type { Calendar, CalendarId, Me, OutlookStatus, Tag } from '@/lib/types';
import { useKeys } from '@/lib/useKeys';
import { useNow } from '@/lib/useNow';
import { swatchName } from '@/theme/swatches';
import { radius, space, type } from '@/theme/tokens';
import { type ThemeChoice, usePalette, useThemeChoice } from '@/theme/useTheme';

const ESC = { Escape: back };

export default function Settings() {
  const p = usePalette();
  const auth = useAuth();
  const calendars = useCalendars();
  const colors = useCalendarColors();
  const tags = useTags();
  const look = useLookMutation();
  const outlook = useOutlookStatus();
  const now = useNow();
  const [theme, setTheme] = useThemeChoice();
  const [openCal, setOpenCal] = useState<CalendarId | null>(null);
  const [editing, setEditing] = useState<Tag | null | 'new'>(null);
  const [clockError, setClockError] = useState<string | null>(null);
  useKeys(ESC);

  const me = auth.status === 'signedIn' ? auth.me : null;
  const rank = (c: Calendar) => (c.owner_user_id === me?.id ? 0 : c.owner_user_id !== null ? 1 : 2);
  const ordered = [...(calendars.data ?? [])].sort((a, b) => rank(a) - rank(b));
  const calLabel = (c: Calendar) => (c.owner_user_id === me?.id ? `Me (${c.name})` : c.name);

  const setClock = async (clock: Me['clock']) => {
    if (!auth || auth.status !== 'signedIn' || clock === auth.me.clock) return;
    setClockError(null);
    try {
      auth.setMe(await api<Me>('/me', { method: 'PATCH', json: { clock } }));
    } catch (e) {
      setClockError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: p.bg }} contentContainerStyle={styles.page}>
      <View style={styles.top}>
        <Pressable accessibilityRole="button" onPress={back} style={styles.backBtn}>
          <Text style={[styles.link, { color: p.accent }]}>‹ Back</Text>
        </Pressable>
      </View>
      <Text accessibilityRole="header" style={[styles.title, { color: p.ink }]}>
        Settings
      </Text>

      <Section title="Calendar colors" help="The color of events you haven’t tagged. Only you see your colors.">
        {ordered.map((c, i) => {
          const color = colors.data?.[c.id];
          const open = openCal === c.id;
          return (
            <View key={c.id} style={i > 0 && [styles.sep, { borderColor: p.line }]}>
              <Pressable
                accessibilityRole="button"
                aria-expanded={open}
                accessibilityLabel={`${calLabel(c)}: ${color ? swatchName(color) : 'loading'}. Change color`}
                onPress={() => setOpenCal(open ? null : c.id)}
                style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}>
                <View style={[styles.dot, { backgroundColor: color ?? p.line }]} />
                <Text style={[styles.rowText, { color: p.ink }]}>{calLabel(c)}</Text>
                <Text style={[styles.rowMeta, { color: p.inkMuted }]}>{color ? swatchName(color) : ''}</Text>
                <Text style={[styles.chev, { color: p.inkMuted }]}>{open ? '▴' : '▾'}</Text>
              </Pressable>
              {open && (
                <View style={styles.expand}>
                  <SwatchPicker
                    label={`Color for ${calLabel(c)}`}
                    value={color ?? null}
                    onChange={(hex) => look.mutate({ method: 'PUT', path: '/me/calendar-colors', body: { [c.id]: hex } })}
                  />
                </View>
              )}
            </View>
          );
        })}
      </Section>

      <Section
        title="Your tags"
        help="Buckets for events, on anyone’s calendar. A tagged event takes the tag’s color. Only you see your tags.">
        {(tags.data ?? []).map((t, i) => (
          <Pressable
            key={t.id}
            accessibilityRole="button"
            accessibilityLabel={`${t.name}, ${swatchName(t.color)}. Edit tag`}
            onPress={() => setEditing(t)}
            style={({ pressed }) => [styles.row, i > 0 && [styles.sep, { borderColor: p.line }], { opacity: pressed ? 0.7 : 1 }]}>
            <View style={[styles.dot, { backgroundColor: t.color }]} />
            <Text style={[styles.rowText, { color: p.ink }]}>{t.name}</Text>
            <Text style={[styles.chev, { color: p.inkMuted }]}>›</Text>
          </Pressable>
        ))}
        {tags.data && tags.data.length === 0 && (
          <Text style={[styles.empty, { color: p.inkMuted }]}>No tags yet.</Text>
        )}
        <View style={[styles.rowPad, styles.sep, { borderColor: p.line }]}>
          <Button label="+ New tag" kind="quiet" onPress={() => setEditing('new')} />
        </View>
      </Section>

      <Section title="Clock" help="For your account, on every device.">
        <View style={styles.rowPad}>
          <Segmented
            label="Clock"
            value={me?.clock ?? null}
            onChange={setClock}
            options={[
              { value: '12h', label: '12-hour (1:30 PM)' },
              { value: '24h', label: '24-hour (13:30)' },
            ]}
          />
          {clockError && (
            <Text accessibilityRole="alert" style={[styles.help, { color: p.danger }]}>
              {clockError}
            </Text>
          )}
        </View>
      </Section>

      <Section title="Theme" help="On this device only.">
        <View style={styles.rowPad}>
          <Segmented<ThemeChoice>
            label="Theme"
            value={theme}
            onChange={setTheme}
            options={[
              { value: 'auto', label: 'Match device' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
        </View>
      </Section>

      <Section
        title="Outlook"
        help="Acacia’s work calendar, copied from Outlook every 5 minutes. Read-only here; change it in Outlook.">
        <View style={styles.rowPad}>
          <OutlookLine status={outlook.data} now={now} />
        </View>
      </Section>

      <Section title="Account">
        <View style={[styles.rowPad, styles.account]}>
          <Text style={[styles.rowText, { color: p.ink }]}>Signed in as {me?.name}</Text>
          {auth.status === 'signedIn' && <Button label="Log out" kind="quiet" onPress={auth.logout} />}
        </View>
      </Section>

      {look.error && (
        <Text accessibilityRole="alert" style={[styles.help, { color: p.danger }]}>
          {look.error.message}
        </Text>
      )}

      <TagDialog
        open={editing !== null}
        tag={editing === 'new' ? null : editing}
        onClose={() => setEditing(null)}
      />
    </ScrollView>
  );
}

function OutlookLine({ status, now }: { status: OutlookStatus | undefined; now: Date }) {
  const p = usePalette();
  if (!status) return <Text style={[styles.rowText, { color: p.inkMuted }]}>…</Text>;
  if (!status.last_attempt_at) {
    return <Text style={[styles.rowText, { color: p.inkMuted }]}>Not running yet.</Text>;
  }
  const ok = status.last_success_at
    ? `Last updated ${ago(new Date(status.last_success_at), now)}` +
      (status.event_count !== null ? ` · ${status.event_count} events` : '')
    : 'Hasn’t loaded yet.';
  return (
    <>
      <Text style={[styles.rowText, { color: p.ink }]}>{ok}</Text>
      {status.last_error && (
        <Text style={[styles.help, { color: status.stale ? p.danger : p.inkMuted }]}>
          Last try ({ago(new Date(status.last_attempt_at), now)}) failed: {status.last_error}
        </Text>
      )}
    </>
  );
}

function Section({ title, help, children }: { title: string; help?: string; children: ReactNode }) {
  const p = usePalette();
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: p.inkMuted }]}>
        {title}
      </Text>
      <View style={[styles.group, { backgroundColor: p.surface, borderColor: p.line }]}>{children}</View>
      {help ? <Text style={[styles.help, { color: p.inkMuted }]}>{help}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 600, alignSelf: 'center', padding: space(4), gap: space(5), paddingBottom: space(10) },
  top: { flexDirection: 'row', alignItems: 'center' },
  backBtn: { minHeight: 44, justifyContent: 'center' },
  link: { fontSize: type.body + 1, fontWeight: '600' },
  title: { fontSize: type.display - 2, fontWeight: '700', marginTop: -space(2) },
  section: { gap: space(2) },
  sectionTitle: { fontSize: type.small, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  group: { borderWidth: 1, borderRadius: radius.lg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space(3), minHeight: 52, paddingHorizontal: space(3) },
  rowPad: { padding: space(3), gap: space(2) },
  sep: { borderTopWidth: StyleSheet.hairlineWidth },
  dot: { width: 16, height: 16, borderRadius: 8 },
  rowText: { flex: 1, fontSize: type.body + 1 },
  rowMeta: { fontSize: type.body },
  chev: { fontSize: type.body + 2, width: 16, textAlign: 'center' },
  expand: { paddingHorizontal: space(3), paddingBottom: space(3) },
  empty: { padding: space(3), fontSize: type.body, fontStyle: 'italic' },
  help: { fontSize: type.small + 1, lineHeight: 18 },
  account: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
