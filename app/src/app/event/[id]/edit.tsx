/**
 * Editing an event. For a repeating one, saving asks which ones to change:
 * This one / This and following / All (DESIGN.md, Recurring edits).
 * An Outlook event opens the form in its mirrored mode: only how it shows here
 * can change, for the whole series, so there's no question to ask.
 */
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { ChoiceDialog, type Choice } from '@/components/ChoiceDialog';
import { EventForm } from '@/components/EventForm';
import { back, send, tagRequest, useBackToCalendar, useEventMutation } from '@/lib/eventActions';
import { changes, editRequest, formFrom, type FormState, type Scope } from '@/lib/eventForm';
import { useCalendarColors, useCalendars, useEvent, useOccurrence } from '@/lib/queries';
import { space, type } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

export default function EditEvent() {
  const p = usePalette();
  const { id, at } = useLocalSearchParams<{ id: string; at: string }>();
  const occ = useOccurrence(id, at);
  const series = useEvent(id);
  const calendars = useCalendars();
  const colors = useCalendarColors();
  const save = useEventMutation();
  const backToCalendar = useBackToCalendar();
  const [asking, setAsking] = useState<FormState | null>(null);

  const initial = useMemo(
    () => (occ.data && series.data ? formFrom(occ.data, series.data) : null),
    [occ.data, series.data],
  );
  const editable = useMemo(() => calendars.data?.filter((c) => c.editable) ?? [], [calendars.data]);

  const allowed = series.data && (series.data.editable || series.data.adjustable);
  if (occ.error || series.error || (series.data && !allowed)) {
    return (
      <View style={{ flex: 1, padding: space(4), gap: space(3), alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: p.ink, fontSize: type.body + 1 }}>
          {series.data && !allowed ? 'You can’t edit this event.' : 'This event isn’t here anymore.'}
        </Text>
        <Button label="Back to the calendar" onPress={backToCalendar} />
      </View>
    );
  }
  if (!initial || !occ.data || !series.data || !colors.data) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={p.accent} />
      </View>
    );
  }

  const o = occ.data;
  const ev = series.data;
  // The tag goes first and covers the whole series, so a "following" split copies it to the new half.
  const retag = async (f: FormState) => {
    if (f.tag_id !== initial.tag_id) await send(tagRequest(ev.id, f.tag_id));
  };
  const commit = (f: FormState, scope: Scope | null) =>
    save.mutate(
      async () => {
        await retag(f);
        if (scope) await send(editRequest(initial, f, o, ev, scope));
      },
      { onSuccess: backToCalendar },
    );

  // Outlook: salience and attendance go to their own endpoint, for the whole series.
  const saveMirrored = (f: FormState) => {
    const body = {
      ...(f.salience !== initial.salience && { salience: f.salience }),
      ...(f.attendance !== initial.attendance && { attendance_mode: f.attendance }),
    };
    save.mutate(
      async () => {
        await retag(f);
        if (Object.keys(body).length) await send({ method: 'PATCH', path: `/events/${ev.id}/mirrored`, body });
      },
      { onSuccess: backToCalendar },
    );
  };

  const onSave = (f: FormState) => {
    if (ev.source === 'outlook') return saveMirrored(f);
    const c = changes(initial, f);
    if (!c.any) return f.tag_id !== initial.tag_id ? commit(f, null) : back();
    if (!ev.recurrence_rule) return commit(f, 'all');
    setAsking(f);
  };

  const c = asking ? changes(initial, asking) : null;
  const stopsRepeating = asking?.repeat.kind === 'none';
  const choices: Choice[] = asking
    ? [
        {
          label: 'This one',
          onPress: () => commit(asking, 'this'),
          disabled: c?.seriesOnly,
          note: c?.seriesOnly ? 'A new calendar or repeat applies to a run of them, not just one.' : undefined,
        },
        { label: 'This and following', onPress: () => commit(asking, 'following') },
        {
          label: 'All of them',
          onPress: () => commit(asking, 'all'),
          disabled: stopsRepeating,
          note: stopsRepeating ? 'That would leave only the very first one. Use This and following.' : undefined,
        },
      ].map((ch) => ({
        ...ch,
        onPress: () => {
          setAsking(null);
          ch.onPress();
        },
      }))
    : [];

  return (
    <>
      <EventForm
        heading="Edit event"
        initial={initial}
        calendars={editable}
        colors={colors.data}
        saving={save.isPending}
        error={save.error?.message ?? null}
        onCancel={back}
        onSave={onSave}
        paused={!!asking}
        mirrored={ev.source === 'outlook'}
      />
      <ChoiceDialog
        open={!!asking}
        title="Change which ones?"
        message={`“${o.title}” repeats.`}
        choices={choices}
        onCancel={() => setAsking(null)}
      />
    </>
  );
}
