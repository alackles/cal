/**
 * The event form, for new events and edits alike. It only edits a FormState
 * (lib/eventForm.ts); the screen decides what saving means (create, or which
 * edit scope).
 *
 * Keys on the web: Esc cancels, Ctrl/⌘+Enter saves.
 */
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAuth } from '@/lib/auth';
import { parseYMD } from '@/lib/dates';
import { moveStart, problem, type FormState } from '@/lib/eventForm';
import { startRepeat, toRule, unit, WEEKDAYS, type Freq, type Weekday } from '@/lib/repeat';
import type { Calendar, CalendarId } from '@/lib/types';
import { radius, space, type } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

import { Button } from './Button';
import { DateTimeField } from './DateTimeField';
import { Segmented } from './Segmented';
import { TzNotice } from './TzNotice';

type Props = {
  heading: string;
  initial: FormState;
  /** The calendars you can put it on (your own and Charlie's). */
  calendars: Calendar[];
  colors: Record<CalendarId, string>;
  saving: boolean;
  error: string | null;
  onSave: (f: FormState) => void;
  onCancel: () => void;
  /** Extra content under the buttons. */
  footer?: ReactNode;
  /** Ignore the form's keys (a dialog is open over it). */
  paused?: boolean;
};

const SALIENCE_HELP = {
  fyi: 'Faded in your wife’s view: good to know, nothing for her to do.',
  aware: 'Shown normally to your wife.',
  important: 'Bold with “!” for your wife, and never hidden, even when its calendar is.',
};
const ATTENDANCE_HELP = {
  committed: 'You’re going.',
  background: 'An option, like storytime you might go to. Drawn dashed; doesn’t block the time.',
};
const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function EventForm({ heading, initial, calendars, colors, saving, error, onSave, onCancel, footer, paused }: Props) {
  const p = usePalette();
  const auth = useAuth();
  const myId = auth.status === 'signedIn' ? auth.me.id : null;
  const [f, setF] = useState(initial);
  const [tried, setTried] = useState(false);
  const set = (patch: Partial<FormState>) => setF((old) => ({ ...old, ...patch }));
  const wrong = problem(f);

  const save = () => {
    setTried(true);
    if (!wrong && !saving) onSave(f);
  };

  // Capture phase: text inputs stop key events from bubbling. Paused while a dialog is up.
  const keys = useRef({ save, onCancel, paused });
  keys.current = { save, onCancel, paused };
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      const k = keys.current;
      if (k.paused) return;
      if (e.key === 'Escape') k.onCancel();
      else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) k.save();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const r = f.repeat;
  const start = parseYMD(f.startDate) ?? new Date();
  const setFreq = (v: 'none' | Freq) => {
    if (v === 'none') return set({ repeat: { kind: 'none' } });
    const fresh = startRepeat(v, start);
    // Switching between kinds keeps "every N" and the ending; weekly gets the start's weekday if it had no days.
    if (r.kind !== 'rule') return set({ repeat: fresh });
    set({ repeat: { ...r, freq: v, days: v === 'WEEKLY' ? (r.days.length ? r.days : fresh.days) : [] } });
  };
  const toggleDay = (d: Weekday) => {
    if (r.kind !== 'rule') return;
    const has = r.days.includes(d);
    if (has && r.days.length === 1) return; // at least one day
    set({ repeat: { ...r, days: WEEKDAYS.filter((x) => (x === d ? !has : r.days.includes(x))) } });
  };
  const num = (s: string, lo: number, hi: number) => Math.min(hi, Math.max(lo, parseInt(s.replace(/\D/g, ''), 10) || lo));

  const label = (c: Calendar) => (c.owner_user_id === myId ? `Me (${c.name})` : c.name);

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      <View style={styles.head}>
        <Pressable accessibilityRole="button" onPress={onCancel} style={styles.headBtn}>
          <Text style={[styles.headLink, { color: p.accent }]}>Cancel</Text>
        </Pressable>
        <Text accessibilityRole="header" style={[styles.heading, { color: p.ink }]}>
          {heading}
        </Text>
        <Pressable accessibilityRole="button" onPress={save} disabled={saving} style={styles.headBtn}>
          <Text style={[styles.headLink, { color: p.accent, fontWeight: '700' }]}>{saving ? 'Saving…' : 'Save'}</Text>
        </Pressable>
      </View>

      <TzNotice compact />

      <TextInput
        value={f.title}
        onChangeText={(title) => set({ title })}
        placeholder="Title"
        placeholderTextColor={p.inkMuted}
        accessibilityLabel="Title"
        autoFocus={!initial.title}
        onSubmitEditing={save}
        style={[styles.title, { color: p.ink, borderColor: tried && !f.title.trim() ? p.danger : p.line }]}
      />

      <Field label="Calendar">
        <Segmented
          label="Calendar"
          value={f.calendar_id}
          onChange={(calendar_id) => set({ calendar_id })}
          options={[...calendars]
            .sort((a, b) => Number(b.owner_user_id === myId) - Number(a.owner_user_id === myId)) // yours first
            .map((c) => ({ value: c.id, label: label(c), dot: colors[c.id] }))}
        />
      </Field>

      <Field label="When">
        <Pressable
          accessibilityRole="checkbox"
          aria-checked={f.all_day}
          onPress={() => set({ all_day: !f.all_day })}
          style={styles.check}>
          <View style={[styles.box, { borderColor: p.ink, backgroundColor: f.all_day ? p.ink : 'transparent' }]}>
            {f.all_day && <Text style={{ color: p.surface, fontWeight: '800', fontSize: 13 }}>✓</Text>}
          </View>
          <Text style={[styles.text, { color: p.ink }]}>All day</Text>
        </Pressable>
        <View style={styles.whenRow}>
          <Text style={[styles.whenLabel, { color: p.inkMuted }]}>Starts</Text>
          <DateTimeField
            kind="date"
            label="Start date"
            value={f.startDate}
            onChange={(d) => setF((o) => moveStart(o, d, o.startTime))}
          />
          {!f.all_day && (
            <DateTimeField
              kind="time"
              label="Start time"
              value={f.startTime}
              onChange={(t) => setF((o) => moveStart(o, o.startDate, t))}
            />
          )}
        </View>
        <View style={styles.whenRow}>
          <Text style={[styles.whenLabel, { color: p.inkMuted }]}>Ends</Text>
          <DateTimeField
            kind="date"
            label={f.all_day ? 'Last day' : 'End date'}
            value={f.endDate}
            min={f.startDate}
            onChange={(endDate) => set({ endDate })}
          />
          {!f.all_day && (
            <DateTimeField kind="time" label="End time" value={f.endTime} onChange={(endTime) => set({ endTime })} />
          )}
        </View>
      </Field>

      <Field label="Repeat">
        <Segmented
          label="Repeat"
          value={r.kind === 'rule' ? r.freq : r.kind === 'custom' ? null : 'none'}
          onChange={setFreq}
          options={[
            { value: 'none', label: 'Doesn’t repeat' },
            { value: 'DAILY', label: 'Daily' },
            { value: 'WEEKLY', label: 'Weekly' },
            { value: 'MONTHLY', label: 'Monthly' },
            { value: 'YEARLY', label: 'Yearly' },
          ]}
        />
        {r.kind === 'custom' && (
          <Text style={[styles.help, { color: p.inkMuted }]}>
            Repeats in a pattern this app can’t edit yet ({toRule(r)}). It stays as it is unless you pick another
            option.
          </Text>
        )}
        {r.kind === 'rule' && (
          <View style={styles.repeatBox}>
            <View style={styles.inline}>
              <Text style={[styles.text, { color: p.ink }]}>Every</Text>
              <TextInput
                value={String(r.interval)}
                onChangeText={(s) => set({ repeat: { ...r, interval: num(s, 1, 99) } })}
                inputMode="numeric"
                accessibilityLabel="Repeat every how many"
                style={[styles.small, { color: p.ink, borderColor: p.line }]}
              />
              <Text style={[styles.text, { color: p.ink }]}>{unit(r.freq, r.interval)}</Text>
            </View>
            {r.freq === 'WEEKLY' && (
              <View style={styles.inline} accessibilityLabel="On these days">
                {WEEKDAYS.map((d, i) => {
                  const on = r.days.includes(d);
                  return (
                    <Pressable
                      key={d}
                      accessibilityRole="checkbox"
                      aria-checked={on}
                      accessibilityLabel={new Intl.DateTimeFormat(undefined, { weekday: 'long' }).format(
                        new Date(2026, 10, 15 + i),
                      )}
                      onPress={() => toggleDay(d)}
                      style={[
                        styles.dayChip,
                        on ? { backgroundColor: p.ink, borderColor: p.ink } : { borderColor: p.line },
                      ]}>
                      <Text style={[styles.text, { color: on ? p.surface : p.ink, fontWeight: '700' }]}>
                        {DAY_LETTERS[i]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
            <View style={styles.inline}>
              <Text style={[styles.text, { color: p.ink }]}>Ends</Text>
              <Segmented
                label="Repeat ends"
                value={r.ends}
                onChange={(ends) => set({ repeat: { ...r, ends } })}
                options={[
                  { value: 'never', label: 'Never' },
                  { value: 'on', label: 'On a date' },
                  { value: 'after', label: 'After' },
                ]}
              />
            </View>
            {r.ends === 'on' && (
              <View style={styles.inline}>
                <Text style={[styles.text, { color: p.ink }]}>Last time on or before</Text>
                <DateTimeField
                  kind="date"
                  label="Repeat until"
                  value={r.until}
                  min={f.startDate}
                  onChange={(until) => set({ repeat: { ...r, until } })}
                />
              </View>
            )}
            {r.ends === 'after' && (
              <View style={styles.inline}>
                <TextInput
                  value={String(r.count)}
                  onChangeText={(s) => set({ repeat: { ...r, count: num(s, 1, 999) } })}
                  inputMode="numeric"
                  accessibilityLabel="How many times in all"
                  style={[styles.small, { color: p.ink, borderColor: p.line }]}
                />
                <Text style={[styles.text, { color: p.ink }]}>times in all</Text>
              </View>
            )}
          </View>
        )}
      </Field>

      <Field label="For your wife">
        <Segmented
          label="How much your wife needs to notice it"
          value={f.salience}
          onChange={(salience) => set({ salience })}
          options={[
            { value: 'fyi', label: 'FYI' },
            { value: 'aware', label: 'Aware' },
            { value: 'important', label: 'Important' },
          ]}
        />
        <Text style={[styles.help, { color: p.inkMuted }]}>{SALIENCE_HELP[f.salience]}</Text>
      </Field>

      <Field label="Plan or maybe">
        <Segmented
          label="Plan or maybe"
          value={f.attendance}
          onChange={(attendance) => set({ attendance })}
          options={[
            { value: 'committed', label: 'Plan' },
            { value: 'background', label: 'Maybe' },
          ]}
        />
        <Text style={[styles.help, { color: p.inkMuted }]}>{ATTENDANCE_HELP[f.attendance]}</Text>
      </Field>

      <Field label="Where">
        <TextInput
          value={f.location}
          onChangeText={(location) => set({ location })}
          placeholder="Location"
          placeholderTextColor={p.inkMuted}
          accessibilityLabel="Location"
          style={[styles.input, { color: p.ink, borderColor: p.line }]}
        />
      </Field>

      <Field label="Notes">
        <TextInput
          value={f.description}
          onChangeText={(description) => set({ description })}
          multiline
          numberOfLines={4}
          accessibilityLabel="Notes"
          style={[styles.input, styles.notes, { color: p.ink, borderColor: p.line }]}
        />
      </Field>

      {(tried && wrong) || error ? (
        <Text accessibilityRole="alert" style={[styles.text, { color: p.danger }]}>
          {(tried && wrong) || error}
        </Text>
      ) : null}

      <View style={styles.buttons}>
        <Button label={saving ? 'Saving…' : 'Save'} onPress={save} disabled={saving} />
        <Button label="Cancel" kind="quiet" onPress={onCancel} />
      </View>
      {footer}
    </ScrollView>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  const p = usePalette();
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: p.inkMuted }]}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  body: { width: '100%', maxWidth: 600, alignSelf: 'center', padding: space(4), gap: space(4), paddingBottom: space(10) },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space(3) },
  headBtn: { minHeight: 44, minWidth: 60, justifyContent: 'center' },
  headLink: { fontSize: type.body + 1, fontWeight: '600' },
  heading: { fontSize: type.heading, fontWeight: '700', flex: 1, textAlign: 'center' },
  title: {
    fontSize: 22,
    fontWeight: '600',
    borderBottomWidth: 1.5,
    paddingVertical: space(2),
    outlineStyle: 'none' as never,
  },
  field: { gap: space(2) },
  fieldLabel: { fontSize: type.small, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  text: { fontSize: type.body },
  help: { fontSize: type.small + 1, lineHeight: 18 },
  check: { flexDirection: 'row', alignItems: 'center', gap: space(2), minHeight: 40, alignSelf: 'flex-start' },
  box: { width: 22, height: 22, borderWidth: 1.5, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  whenRow: { flexDirection: 'row', alignItems: 'center', gap: space(2), flexWrap: 'wrap' },
  whenLabel: { width: 48, fontSize: type.body },
  repeatBox: { gap: space(3), paddingLeft: space(1) },
  inline: { flexDirection: 'row', alignItems: 'center', gap: space(2), flexWrap: 'wrap' },
  small: {
    width: 56,
    minHeight: 40,
    borderWidth: 1.5,
    borderRadius: radius.md,
    textAlign: 'center',
    fontSize: 16,
  },
  dayChip: {
    width: 40,
    height: 40,
    borderWidth: 1.5,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    minHeight: 44,
    borderWidth: 1.5,
    borderRadius: radius.md,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    fontSize: 16,
  },
  notes: { minHeight: 96, textAlignVertical: 'top' },
  buttons: { flexDirection: 'row', gap: space(3) },
});
