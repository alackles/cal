/**
 * Editing an event. For a repeating one, saving asks which ones to change:
 * This one / This and following / All (DESIGN.md, Recurring edits).
 */
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { ChoiceDialog, type Choice } from '@/components/ChoiceDialog';
import { EventForm } from '@/components/EventForm';
import { back, useBackToCalendar, useEventMutation } from '@/lib/eventActions';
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

  if (occ.error || series.error || (series.data && !series.data.editable)) {
    return (
      <View style={{ flex: 1, padding: space(4), gap: space(3), alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: p.ink, fontSize: type.body + 1 }}>
          {series.data && !series.data.editable ? 'You can’t edit this event.' : 'This event isn’t here anymore.'}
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
  const send = (f: FormState, scope: Scope) =>
    save.mutate(editRequest(initial, f, o, ev, scope), { onSuccess: backToCalendar });

  const onSave = (f: FormState) => {
    const c = changes(initial, f);
    if (!c.any) return back();
    if (!ev.recurrence_rule) return send(f, 'all');
    setAsking(f);
  };

  const c = asking ? changes(initial, asking) : null;
  const stopsRepeating = asking?.repeat.kind === 'none';
  const choices: Choice[] = asking
    ? [
        {
          label: 'This one',
          onPress: () => send(asking, 'this'),
          disabled: c?.seriesOnly,
          note: c?.seriesOnly ? 'A new calendar or repeat applies to a run of them, not just one.' : undefined,
        },
        { label: 'This and following', onPress: () => send(asking, 'following') },
        {
          label: 'All of them',
          onPress: () => send(asking, 'all'),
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
