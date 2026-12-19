/**
 * The event form, for new events and edits alike. Laid out like a standard
 * form: grouped rows, label on the left, control on the right, so a start or
 * an end fits one line on a phone (DECISIONS.md, 2026-12-18).
 *
 * It only edits a FormState
 * (lib/eventForm.ts); the screen decides what saving means (create, or which
 * edit scope).
 *
 * Keys on the web: Esc cancels, Ctrl/⌘+Enter saves.
 */
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAuth } from '@/lib/auth';
import { parseYMD } from '@/lib/dates';
import { moveStart, onCharlies, problem, toggleTaker, type FormState } from '@/lib/eventForm';
import { wifeOf } from '@/lib/household';
import { useCalendars } from '@/lib/queries';
import { startRepeat, toRule, unit, WEEKDAYS, type Freq, type Weekday } from '@/lib/repeat';
import type { Calendar, CalendarId } from '@/lib/types';
import { radius, space, type } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

import { DateTimeField, SelectField } from './FormFields';
import { Segmented } from './Segmented';
import { TagPicker } from './TagPicker';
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
  /** Ignore the form's keys (a dialog is open over it). */
  paused?: boolean;
  /**
   * An Outlook event: its facts are Outlook's and show read-only; only how it
   * shows here (FYI / Important, Plan / Maybe, your tag) can change
   * (DECISIONS.md, 2026-12-19).
   */
  mirrored?: boolean;
};

const SALIENCE_HELP = {
  fyi: 'Faded in your wife’s view: good to know, nothing for her to do. Hidden when your calendar is.',
  important: 'Bold with “!” for your wife, and never hidden, even when its calendar is.',
};

/** Help under "Taking Charlie", by who's checked. */
function takersHelp(me: boolean, her: boolean, wife: string): string {
  if (me && her) return 'Both of you: shown in full to both.';
  if (me) return `You’re taking her: shown in full to you, faded to ${wife}.`;
  if (her) return `${wife}’s taking her: shown in full to ${wife}, faded to you.`;
  return 'Nobody yet: shown to both of you with a “?” until someone is.';
}
const MAYBE_HELP = 'An option, like storytime you might go to. Drawn dashed; doesn’t block the time.';
const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function EventForm({
  heading,
  initial,
  calendars,
  colors,
  saving,
  error,
  onSave,
  onCancel,
  paused,
  mirrored,
}: Props) {
  const p = usePalette();
  const auth = useAuth();
  const myId = auth.status === 'signedIn' ? auth.me.id : null;
  const wife = wifeOf(useCalendars().data, myId);
  const [f, setF] = useState(initial);
  const [tried, setTried] = useState(false);
  const [tagDialog, setTagDialog] = useState(false);
  const set = (patch: Partial<FormState>) => setF((old) => ({ ...old, ...patch }));
  const wrong = problem(f);

  const save = () => {
    setTried(true);
    if (!wrong && !saving) onSave(f);
  };

  // Capture phase: text inputs stop key events from bubbling. Paused while a dialog is up.
  const keys = useRef({ save, onCancel, paused });
  keys.current = { save, onCancel, paused: paused || tagDialog };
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
  const num = (s: string, lo: number, hi: number) =>
    Math.min(hi, Math.max(lo, parseInt(s.replace(/\D/g, ''), 10) || lo));

  const label = (c: Calendar) => (c.owner_user_id === myId ? `Me (${c.name})` : c.name);
  const sep = { borderColor: p.line };

  return (
    <View style={[styles.page, { backgroundColor: p.bg }]}>
      {/* The header stays put while the form scrolls. */}
      <View style={[styles.head, { borderColor: p.line, backgroundColor: p.bg }]}>
        <Pressable accessibilityRole="button" onPress={onCancel} style={styles.headBtn}>
          <Text style={[styles.headLink, { color: p.accent }]}>Cancel</Text>
        </Pressable>
        <Text accessibilityRole="header" style={[styles.heading, { color: p.ink }]}>
          {heading}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={save}
          disabled={saving}
          style={[styles.headBtn, styles.headRight]}>
          <Text style={[styles.headLink, { color: p.accent, fontWeight: '700' }]}>{saving ? 'Saving…' : 'Save'}</Text>
        </Pressable>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <TzNotice compact />
        {(tried && wrong) || error ? (
          <Text accessibilityRole="alert" style={[styles.text, { color: p.danger }]}>
            {(tried && wrong) || error}
          </Text>
        ) : null}

        {mirrored ? (
          <>
            <Text accessibilityRole="header" style={[styles.title, styles.fixedTitle, { color: p.ink }]}>
              {f.title}
            </Text>
            <Text style={[styles.help, { color: p.inkMuted }]}>
              From Outlook: its time and details change there. These settings are for here, and cover every time it
              repeats.
            </Text>
          </>
        ) : (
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
        )}

        {!mirrored && (
          <View style={[styles.group, { backgroundColor: p.surface, borderColor: p.line }]}>
            <Row label="Calendar">
              <Segmented
                label="Calendar"
                value={f.calendar_id}
                onChange={(calendar_id) => set({ calendar_id })}
                options={[...calendars]
                  .sort((a, b) => Number(b.owner_user_id === myId) - Number(a.owner_user_id === myId)) // yours first
                  .map((c) => ({ value: c.id, label: label(c), dot: colors[c.id] }))}
              />
            </Row>
            <Row label="All day" sep={sep}>
              <Toggle label="All day" on={f.all_day} onChange={(all_day) => set({ all_day })} />
            </Row>
            <Row label="Starts" sep={sep} nowrap>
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
            </Row>
            <Row label="Ends" sep={sep} nowrap>
              <DateTimeField
                kind="date"
                label={f.all_day ? 'Last day' : 'End date'}
                value={f.endDate}
                min={f.startDate}
                onChange={(endDate) => set({ endDate })}
              />
              {!f.all_day && (
                <DateTimeField
                  kind="time"
                  label="End time"
                  value={f.endTime}
                  onChange={(endTime) => set({ endTime })}
                />
              )}
            </Row>
            <Row label="Repeat" sep={sep}>
              <SelectField<'none' | Freq | 'custom'>
                label="Repeat"
                value={r.kind === 'rule' ? r.freq : r.kind}
                onChange={(v) => v !== 'custom' && setFreq(v)}
                options={[
                  { value: 'none', label: 'Doesn’t repeat' },
                  { value: 'DAILY', label: 'Daily' },
                  { value: 'WEEKLY', label: 'Weekly' },
                  { value: 'MONTHLY', label: 'Monthly' },
                  { value: 'YEARLY', label: 'Yearly' },
                  ...(r.kind === 'custom' ? [{ value: 'custom' as const, label: 'Custom', disabled: true }] : []),
                ]}
              />
            </Row>
            {r.kind === 'custom' && (
              <Text style={[styles.help, styles.inset, { color: p.inkMuted }]}>
                A pattern this app can’t edit yet ({toRule(r)}). It stays as it is unless you pick another option.
              </Text>
            )}
            {r.kind === 'rule' && (
              <>
                <Row label="Every" sep={sep}>
                  <TextInput
                    value={String(r.interval)}
                    onChangeText={(s) => set({ repeat: { ...r, interval: num(s, 1, 99) } })}
                    inputMode="numeric"
                    accessibilityLabel="Repeat every how many"
                    style={[styles.small, { color: p.ink, borderColor: p.line, backgroundColor: p.bg }]}
                  />
                  <Text style={[styles.text, { color: p.ink }]}>{unit(r.freq, r.interval)}</Text>
                </Row>
                {r.freq === 'WEEKLY' && (
                  <View style={[styles.days, sep]} accessibilityLabel="On these days">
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
                          <Text style={[styles.dayText, { color: on ? p.surface : p.ink }]}>{DAY_LETTERS[i]}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
                <Row label="Stops" sep={sep} nowrap>
                  <SelectField
                    label="Repeat ends"
                    value={r.ends}
                    onChange={(ends) => set({ repeat: { ...r, ends } })}
                    options={[
                      { value: 'never', label: 'Never' },
                      { value: 'on', label: 'On' },
                      { value: 'after', label: 'After' },
                    ]}
                  />
                  {r.ends === 'on' && (
                    <DateTimeField
                      kind="date"
                      label="Repeat until"
                      value={r.until}
                      min={f.startDate}
                      onChange={(until) => set({ repeat: { ...r, until } })}
                    />
                  )}
                  {r.ends === 'after' && (
                    <>
                      <TextInput
                        value={String(r.count)}
                        onChangeText={(s) => set({ repeat: { ...r, count: num(s, 1, 999) } })}
                        inputMode="numeric"
                        accessibilityLabel="How many times in all"
                        style={[styles.small, { color: p.ink, borderColor: p.line, backgroundColor: p.bg }]}
                      />
                      <Text style={[styles.text, { color: p.ink }]}>times</Text>
                    </>
                  )}
                </Row>
              </>
            )}
          </View>
        )}

        <View style={[styles.group, { backgroundColor: p.surface, borderColor: p.line }]}>
          {onCharlies(f) ? (
            <>
              {/* Charlie's events say who's taking her instead of a salience (DECISIONS.md, 2026-12-18). */}
              <Row label="Taking Charlie">
                {myId !== null && (
                  <Check label="Me" on={f.takers.includes(myId)} onPress={() => setF((o) => toggleTaker(o, myId))} />
                )}
                {wife && (
                  <Check
                    label={wife.name}
                    on={f.takers.includes(wife.id)}
                    onPress={() => setF((o) => toggleTaker(o, wife.id))}
                  />
                )}
              </Row>
              <Text style={[styles.help, styles.inset, { color: p.inkMuted }]}>
                {takersHelp(
                  myId !== null && f.takers.includes(myId),
                  !!wife && f.takers.includes(wife.id),
                  wife?.name ?? 'your wife',
                )}
              </Text>
            </>
          ) : (
            <>
              <Row label="For your wife">
                <Segmented
                  label="How much your wife needs to notice it"
                  value={f.salience}
                  onChange={(salience) => set({ salience })}
                  options={[
                    { value: 'fyi', label: 'FYI' },
                    { value: 'important', label: 'Important' },
                  ]}
                />
              </Row>
              <Text style={[styles.help, styles.inset, { color: p.inkMuted }]}>{SALIENCE_HELP[f.salience]}</Text>
            </>
          )}
          <Row label="Going?" sep={sep}>
            <Segmented
              label="Plan or maybe"
              value={f.attendance}
              onChange={(attendance) => set({ attendance })}
              options={[
                { value: 'committed', label: 'Plan' },
                { value: 'background', label: 'Maybe' },
              ]}
            />
          </Row>
          {f.attendance === 'background' && (
            <Text style={[styles.help, styles.inset, { color: p.inkMuted }]}>{MAYBE_HELP}</Text>
          )}
          <Row label="Tag" sep={sep}>
            <TagPicker value={f.tag_id} onChange={(tag_id) => set({ tag_id })} onDialog={setTagDialog} />
          </Row>
        </View>

        {!mirrored && (
          <View style={[styles.group, { backgroundColor: p.surface, borderColor: p.line }]}>
            <TextInput
              value={f.location}
              onChangeText={(location) => set({ location })}
              placeholder="Location"
              placeholderTextColor={p.inkMuted}
              accessibilityLabel="Location"
              style={[styles.plain, { color: p.ink }]}
            />
            <TextInput
              value={f.description}
              onChangeText={(description) => set({ description })}
              placeholder="Notes"
              placeholderTextColor={p.inkMuted}
              multiline
              numberOfLines={4}
              accessibilityLabel="Notes"
              style={[styles.plain, styles.notes, sep, { color: p.ink }]}
            />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

/** One form row: a label on the left, its controls on the right. */
type RowProps = {
  label: string;
  children: ReactNode;
  sep?: { borderColor: string };
  /** Keep the controls on one line (they shrink instead). */
  nowrap?: boolean;
  /** Label above the controls, for a long label. */
  stacked?: boolean;
};

function Row({ label, children, sep, nowrap, stacked }: RowProps) {
  const p = usePalette();
  return (
    <View style={[styles.row, stacked && styles.rowStacked, sep && [styles.rowSep, sep]]}>
      <Text style={[styles.rowLabel, { color: p.ink }]}>{label}</Text>
      <View style={[styles.rowBody, nowrap && styles.nowrap, stacked && styles.bodyStacked]}>{children}</View>
    </View>
  );
}

/** A labelled checkbox, drawn as a pill with a box. */
function Check({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="checkbox"
      aria-checked={on}
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.check, { borderColor: on ? p.ink : p.line }]}>
      <View style={[styles.box, on ? { backgroundColor: p.ink, borderColor: p.ink } : { borderColor: p.inkMuted }]}>
        {on && <Text style={[styles.tick, { color: p.surface }]}>✓</Text>}
      </View>
      <Text style={[styles.text, { color: p.ink }]}>{label}</Text>
    </Pressable>
  );
}

/** An on/off switch. */
function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="switch"
      aria-checked={on}
      accessibilityLabel={label}
      onPress={() => onChange(!on)}
      style={[styles.track, { backgroundColor: on ? p.accent : p.line }]}>
      <View style={[styles.knob, { backgroundColor: p.surface, alignSelf: on ? 'flex-end' : 'flex-start' }]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fixedTitle: { borderBottomWidth: 0 },
  page: { flex: 1 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    paddingHorizontal: space(4),
    paddingVertical: space(1),
    borderBottomWidth: StyleSheet.hairlineWidth,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  headBtn: { minHeight: 44, minWidth: 64, justifyContent: 'center' },
  headRight: { alignItems: 'flex-end' },
  headLink: { fontSize: type.body + 2, fontWeight: '600' },
  heading: { fontSize: type.title + 2, fontWeight: '700', flex: 1, textAlign: 'center' },
  scroll: { flex: 1 },
  body: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    padding: space(3),
    gap: space(4),
    paddingBottom: space(10),
  },
  title: {
    fontSize: 22,
    fontWeight: '600',
    borderBottomWidth: 1.5,
    paddingVertical: space(2),
    outlineStyle: 'none' as never,
  },
  group: { borderWidth: 1, borderRadius: radius.lg, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
    minHeight: 52,
    paddingHorizontal: space(2.5),
    paddingVertical: space(1.5),
  },
  rowSep: { borderTopWidth: StyleSheet.hairlineWidth },
  rowStacked: { flexDirection: 'column', alignItems: 'stretch' },
  bodyStacked: { justifyContent: 'flex-start' },
  nowrap: { flexWrap: 'nowrap' },
  rowLabel: { fontSize: type.body + 1, minWidth: 44 },
  rowBody: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: space(2),
  },
  inset: { paddingHorizontal: space(2.5), paddingBottom: space(2.5), marginTop: -space(1) },
  text: { fontSize: type.body + 1 },
  help: { fontSize: type.small + 1, lineHeight: 18 },
  check: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(1.5),
    minHeight: 40,
    paddingHorizontal: space(2.5),
    borderWidth: 1,
    borderRadius: 20,
  },
  box: { width: 20, height: 20, borderWidth: 1.5, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  tick: { fontSize: 14, fontWeight: '700', lineHeight: 16 },
  track: { width: 50, height: 30, borderRadius: 15, padding: 3, justifyContent: 'center' },
  knob: { width: 24, height: 24, borderRadius: 12 },
  small: {
    width: 52,
    minHeight: 40,
    borderWidth: 1,
    borderRadius: radius.md,
    textAlign: 'center',
    fontSize: 16,
  },
  days: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  dayChip: { width: 38, height: 38, borderWidth: 1, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontSize: type.body, fontWeight: '700' },
  plain: {
    minHeight: 48,
    paddingHorizontal: space(3),
    paddingVertical: space(3),
    fontSize: 16,
    outlineStyle: 'none' as never,
  },
  notes: { minHeight: 96, textAlignVertical: 'top', borderTopWidth: StyleSheet.hairlineWidth },
});
