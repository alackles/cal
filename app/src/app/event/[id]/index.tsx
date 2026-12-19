/**
 * One event: what it is and when, plus Edit, Delete, and for a "maybe" the
 * button to make it a plan. `/event/<id>?at=<original_start>` picks the
 * occurrence (a one-off event's original_start is its start).
 * Your wife's events and Outlook ones are read-only here, except that on your
 * own Outlook events you set how they show: FYI / Important and Plan / Maybe,
 * for the whole series (DECISIONS.md, 2026-12-19). Those save on their own.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { ChoiceDialog, type Choice } from '@/components/ChoiceDialog';
import { Segmented } from '@/components/Segmented';
import { TagPicker } from '@/components/TagPicker';
import { useAuth } from '@/lib/auth';
import { addDays, sameDay } from '@/lib/dates';
import { takingCharlie, wifeOf } from '@/lib/household';
import { back, tagRequest, useBackToCalendar, useEventMutation, type Request } from '@/lib/eventActions';
import { useCalendarColors, useCalendars, useEvent, useOccurrence, utc } from '@/lib/queries';
import { describeRepeat, parseRule } from '@/lib/repeat';
import type { EventOut, Occurrence } from '@/lib/types';
import { useFmt } from '@/lib/useFmt';
import { useKeys } from '@/lib/useKeys';
import { radius, space, type } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

export default function EventDetails() {
  const p = usePalette();
  const fmt = useFmt();
  const { id, at } = useLocalSearchParams<{ id: string; at: string }>();
  const occ = useOccurrence(id, at);
  const series = useEvent(id);
  const calendars = useCalendars();
  const colors = useCalendarColors();
  const auth = useAuth();
  const change = useEventMutation();
  const backToCalendar = useBackToCalendar();
  const [deleting, setDeleting] = useState(false);

  const edit = () => router.push(`/event/${id}/edit?at=${encodeURIComponent(at)}`);
  const ready = occ.data && series.data && calendars.data && colors.data;
  useKeys(ready && series.data?.editable ? { e: edit, Escape: back } : { Escape: back });

  if (occ.error || series.error) {
    return (
      <Page>
        <Text style={[styles.text, { color: p.ink }]}>
          This event isn’t here anymore. It may have been deleted, or moved by an edit to the whole series.
        </Text>
        <Button label="Back to the calendar" onPress={backToCalendar} />
      </Page>
    );
  }
  if (!ready) {
    return (
      <Page>
        <ActivityIndicator color={p.accent} />
      </Page>
    );
  }

  const o = occ.data;
  const ev = series.data;
  const recurring = !!ev.recurrence_rule;
  const myId = auth.status === 'signedIn' ? auth.me.id : null;
  const cal = calendars.data.find((c) => c.id === o.calendar_id);
  const whose = !cal ? o.calendar_id : cal.owner_user_id === myId ? 'Your calendar' : `${cal.name}’s calendar`;
  const yours = cal?.owner_user_id === myId || cal?.owner_user_id === null;
  const occPath = `/events/${id}/occurrences/${utc(o.original_start)}`;

  // A "maybe" can become a plan: just this occurrence of a series, or the event itself.
  const toggleAttendance = (mode: Occurrence['attendance_mode']): Request =>
    recurring
      ? { method: 'PATCH', path: occPath, body: { scope: 'this', attendance_mode: mode } }
      : { method: 'PATCH', path: `/events/${id}`, body: { attendance_mode: mode } };
  const promote = o.attendance_mode === 'background';
  const demote = recurring && o.attendance_mode === 'committed' && ev.attendance_mode === 'background';

  const remove = (r: Request) => change.mutate(r, { onSuccess: backToCalendar });
  const deleteChoices: Choice[] = recurring
    ? [
        { label: 'This one', onPress: () => remove({ method: 'DELETE', path: occPath, query: { scope: 'this' } }) },
        {
          label: 'This and following',
          onPress: () => remove({ method: 'DELETE', path: occPath, query: { scope: 'following' } }),
        },
        { label: 'All of them', danger: true, onPress: () => remove({ method: 'DELETE', path: `/events/${id}` }) },
      ]
    : [{ label: 'Delete', danger: true, onPress: () => remove({ method: 'DELETE', path: `/events/${id}` }) }];

  const s = new Date(o.start);
  const e = new Date(o.end);
  const when = o.all_day
    ? sameDay(s, addDays(e, -1)) || e <= s
      ? `${fmt.longDay(s)} · all day`
      : `${fmt.longDay(s)} – ${fmt.longDay(addDays(e, -1))} · all day`
    : sameDay(s, e)
      ? `${fmt.longDay(s)} · ${fmt.range(s, e)}`
      : `${fmt.longDay(s)}, ${fmt.time(s)} – ${fmt.longDay(e)}, ${fmt.time(e)}`;

  // Charlie's events say who's taking her; everyone else's, how much it matters to the other of you.
  const salience =
    cal?.owner_user_id === null
      ? takingCharlie(o.takers, myId, wifeOf(calendars.data, myId))
      : yours
        ? `Your wife sees it as ${o.salience === 'fyi' ? 'FYI (faded)' : 'important'}.`
        : `${cal?.name ?? 'Your wife'} marked it ${o.salience === 'fyi' ? 'FYI' : 'important'}.`;
  // Your own Outlook events: the facts are Outlook's, but how they show is yours.
  const mirrored = (body: Partial<Pick<EventOut, 'salience' | 'attendance_mode'>>): Request => ({
    method: 'PATCH',
    path: `/events/${id}/mirrored`,
    body,
  });
  const readOnly =
    ev.source === 'outlook'
      ? ev.adjustable
        ? 'From Outlook: its time and details change there. How it shows here is yours, for every time it repeats.'
        : `From ${cal?.name ?? 'your wife'}’s Outlook, so it changes there.`
      : !ev.editable
        ? `On ${cal?.name ?? 'your wife'}’s calendar, so only she can change it.`
        : null;

  return (
    <Page>
      <View style={styles.top}>
        <Pressable accessibilityRole="button" onPress={back} style={styles.backBtn}>
          <Text style={[styles.link, { color: p.accent }]}>‹ Back</Text>
        </Pressable>
        {change.isPending && <ActivityIndicator size="small" color={p.inkMuted} />}
      </View>

      <Text accessibilityRole="header" style={[styles.title, { color: p.ink }]}>
        {o.title}
      </Text>
      <View style={styles.calRow}>
        <View style={[styles.dot, { backgroundColor: colors.data[o.calendar_id] ?? o.display.color }]} />
        <Text style={[styles.text, { color: p.inkMuted }]}>{whose}</Text>
      </View>

      <Text style={[styles.when, { color: p.ink }]}>{when}</Text>
      {recurring && (
        <Text style={[styles.text, { color: p.ink }]}>
          ↻ {describeRepeat(parseRule(ev.recurrence_rule, new Date(ev.start_time), ev.timezone), new Date(ev.start_time))}
          {o.is_exception ? ' · this one was changed from the usual' : ''}
        </Text>
      )}
      {o.location ? <Text style={[styles.text, { color: p.ink }]}>Where: {o.location}</Text> : null}
      {o.description ? (
        <Text style={[styles.notes, { color: p.ink, borderColor: p.line }]}>{o.description}</Text>
      ) : null}

      {ev.adjustable && (
        <View style={styles.adjust}>
          <View style={styles.tagRow}>
            <Text style={[styles.text, styles.adjustLabel, { color: p.ink }]}>For your wife</Text>
            <Segmented
              label="For your wife"
              value={ev.salience}
              disabled={change.isPending}
              onChange={(salience) => change.mutate(mirrored({ salience }))}
              options={[
                { value: 'fyi', label: 'FYI' },
                { value: 'important', label: 'Important' },
              ]}
            />
          </View>
          <View style={styles.tagRow}>
            <Text style={[styles.text, styles.adjustLabel, { color: p.ink }]}>Plan or maybe</Text>
            <Segmented
              label="Plan or maybe"
              value={ev.attendance_mode}
              disabled={change.isPending}
              onChange={(attendance_mode) => change.mutate(mirrored({ attendance_mode }))}
              options={[
                { value: 'committed', label: 'Plan' },
                { value: 'background', label: 'Maybe' },
              ]}
            />
          </View>
        </View>
      )}
      {!ev.adjustable && (salience || o.attendance_mode === 'background') && (
        <View style={styles.facts}>
          {salience && <Text style={[styles.text, { color: p.inkMuted }]}>{salience}</Text>}
          {o.attendance_mode === 'background' && (
            <Text style={[styles.text, { color: p.inkMuted }]}>A maybe: an option, not a plan.</Text>
          )}
        </View>
      )}
      {/* Your own tag, on anyone's event: it only changes your view, and covers the whole series. */}
      <View style={styles.tagRow}>
        <Text style={[styles.text, { color: p.ink }]}>Your tag</Text>
        <TagPicker value={o.display.tag_id} onChange={(t) => change.mutate(tagRequest(ev.id, t))} />
      </View>
      {readOnly && <Text style={[styles.text, { color: p.inkMuted, fontStyle: 'italic' }]}>{readOnly}</Text>}

      {change.error && (
        <Text accessibilityRole="alert" style={[styles.text, { color: p.danger }]}>
          {change.error.message}
        </Text>
      )}

      {ev.editable && (
        <View style={styles.buttons}>
          <Button label="Edit" onPress={edit} />
          {promote && (
            <Button
              label={recurring ? 'Make this one a plan' : 'Make it a plan'}
              kind="quiet"
              disabled={change.isPending}
              onPress={() => change.mutate(toggleAttendance('committed'))}
            />
          )}
          {demote && (
            <Button
              label="Back to maybe"
              kind="quiet"
              disabled={change.isPending}
              onPress={() => change.mutate(toggleAttendance('background'))}
            />
          )}
          <Button label="Delete" kind="quiet" onPress={() => setDeleting(true)} />
        </View>
      )}

      <ChoiceDialog
        open={deleting}
        title={`Delete “${o.title}”?`}
        message={recurring ? 'It repeats. Which ones?' : undefined}
        choices={deleteChoices.map((c) => ({
          ...c,
          onPress: () => {
            setDeleting(false);
            c.onPress();
          },
        }))}
        onCancel={() => setDeleting(false)}
      />
    </Page>
  );
}

function Page({ children }: { children: React.ReactNode }) {
  const p = usePalette();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: p.bg }} contentContainerStyle={styles.page}>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 600, alignSelf: 'center', padding: space(4), gap: space(3) },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backBtn: { minHeight: 44, justifyContent: 'center' },
  link: { fontSize: type.body + 1, fontWeight: '600' },
  title: { fontSize: type.display - 2, fontWeight: '700' },
  calRow: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  dot: { width: 12, height: 12, borderRadius: 6 },
  when: { fontSize: type.body + 3, fontWeight: '600', marginTop: space(2) },
  text: { fontSize: type.body + 1, lineHeight: 21 },
  notes: { fontSize: type.body + 1, lineHeight: 21, borderLeftWidth: 3, paddingLeft: space(3) },
  facts: { gap: space(1) },
  adjust: { gap: space(2) },
  adjustLabel: { minWidth: 110 },
  tagRow: { flexDirection: 'row', alignItems: 'center', gap: space(3), flexWrap: 'wrap' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space(3), marginTop: space(3) },
});
