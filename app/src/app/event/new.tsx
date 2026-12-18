/**
 * A new event. `/event/new?date=2026-12-18&time=14:00` starts it there;
 * `&allDay=1` makes it all day. With no date, it's the next whole hour today.
 */
import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { EventForm } from '@/components/EventForm';
import { useAuth } from '@/lib/auth';
import { parseYMD } from '@/lib/dates';
import { send, tagRequest, useBackToCalendar, useEventMutation } from '@/lib/eventActions';
import { blankForm, createBody, type FormState } from '@/lib/eventForm';
import type { EventOut } from '@/lib/types';
import { useCalendarColors, useCalendars } from '@/lib/queries';
import { usePalette } from '@/theme/useTheme';

function startFrom(date?: string, time?: string): Date {
  const day = parseYMD(date);
  const m = time?.match(/^(\d{1,2}):(\d{2})$/);
  if (day && m) return new Date(day.getFullYear(), day.getMonth(), day.getDate(), +m[1], +m[2]);
  const now = new Date();
  if (day && day.toDateString() !== now.toDateString()) return new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9);
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 1);
}

export default function NewEvent() {
  const p = usePalette();
  const { date, time, allDay } = useLocalSearchParams<{ date?: string; time?: string; allDay?: string }>();
  const auth = useAuth();
  const calendars = useCalendars();
  const colors = useCalendarColors();
  const save = useEventMutation();
  const backToCalendar = useBackToCalendar();

  const editable = useMemo(() => calendars.data?.filter((c) => c.editable) ?? [], [calendars.data]);
  const mine = editable.find((c) => auth.status === 'signedIn' && c.owner_user_id === auth.me.id) ?? editable[0];
  const initial = useMemo(
    () => (mine ? blankForm(startFrom(date, time), allDay === '1', mine.id) : null),
    [mine, date, time, allDay],
  );

  if (!initial || !colors.data) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={p.accent} />
      </View>
    );
  }
  return (
    <EventForm
      heading="New event"
      initial={initial}
      calendars={editable}
      colors={colors.data}
      saving={save.isPending}
      error={save.error?.message ?? null}
      onCancel={backToCalendar}
      onSave={(f: FormState) =>
        save.mutate(
          async () => {
            const ev = (await send({ method: 'POST', path: '/events', body: createBody(f) })) as EventOut;
            if (f.tag_id !== null) await send(tagRequest(ev.id, f.tag_id));
          },
          { onSuccess: backToCalendar },
        )
      }
    />
  );
}
