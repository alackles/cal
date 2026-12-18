/**
 * Which of your tags an event is filed under: None, one of your tags, or
 * "New tag…" to make one on the spot (DECISIONS.md, 2026-12-18). A tag covers
 * the whole series and only changes your own view.
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTags } from '@/lib/queries';
import { usePalette } from '@/theme/useTheme';

import { SelectField } from './FormFields';
import { TagDialog } from './TagDialog';

const NEW = 'new';

type Props = {
  value: number | null;
  onChange: (tagId: number | null) => void;
  /** Told when the "New tag" dialog opens and closes, so the page can pause its keys. */
  onDialog?: (open: boolean) => void;
};

export function TagPicker({ value, onChange, onDialog }: Props) {
  const p = usePalette();
  const tags = useTags();
  const [making, setMaking] = useState(false);
  const current = tags.data?.find((t) => t.id === value);
  const open = (v: boolean) => {
    setMaking(v);
    onDialog?.(v);
  };

  return (
    <View style={styles.row}>
      <View
        style={[styles.dot, current ? { backgroundColor: current.color } : { borderWidth: 1.5, borderColor: p.line }]}
      />
      <SelectField
        label="Tag"
        value={value === null ? '' : String(value)}
        onChange={(v) => (v === NEW ? open(true) : onChange(v ? Number(v) : null))}
        options={[
          { value: '', label: 'None' },
          ...(tags.data ?? []).map((t) => ({ value: String(t.id), label: t.name })),
          { value: NEW, label: 'New tag…' },
        ]}
      />
      <TagDialog open={making} tag={null} onClose={() => open(false)} onSaved={(t) => onChange(t.id)} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 14, height: 14, borderRadius: 7 },
});
