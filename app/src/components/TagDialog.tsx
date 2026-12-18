/**
 * Make a new tag, or rename, recolor, or delete one of yours. Tags are your own
 * buckets for events; your wife never sees them (DESIGN.md).
 *
 * Keys on the web: Enter in the name saves, Esc cancels. While it's open, the
 * page's own shortcuts are off (useKeys skips them while a dialog is up).
 */
import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { send, useLookMutation } from '@/lib/eventActions';
import { useTags } from '@/lib/queries';
import type { Tag } from '@/lib/types';
import { SWATCHES } from '@/theme/swatches';
import { radius, space, type } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

import { SwatchPicker } from './SwatchPicker';

type Props = {
  open: boolean;
  /** The tag to edit; null makes a new one. */
  tag: Tag | null;
  onClose: () => void;
  /** After saving: the new or changed tag. */
  onSaved?: (tag: Tag) => void;
};

export function TagDialog({ open, tag, onClose, onSaved }: Props) {
  const p = usePalette();
  const tags = useTags();
  const save = useLookMutation();
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(SWATCHES[0].hex);
  const [deleting, setDeleting] = useState(false);
  const [tried, setTried] = useState(false);

  // Each time it opens: the tag's own values, or a blank name and the first color none of your tags use yet.
  useEffect(() => {
    if (!open) return;
    const used = new Set((tags.data ?? []).map((t) => t.color.toLowerCase()));
    setName(tag?.name ?? '');
    setColor(tag?.color ?? SWATCHES.find((s) => !used.has(s.hex.toLowerCase()))?.hex ?? SWATCHES[0].hex);
    setDeleting(false);
    setTried(false);
    save.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tag]);

  const trimmed = name.trim();
  const submit = () => {
    setTried(true);
    if (!trimmed || save.isPending) return;
    const body = { name: trimmed, color };
    save.mutate(
      () =>
        send(tag ? { method: 'PATCH', path: `/tags/${tag.id}`, body } : { method: 'POST', path: '/tags', body }) as Promise<Tag>,
      {
        onSuccess: (t) => {
          onSaved?.(t as Tag);
          onClose();
        },
      },
    );
  };
  const remove = () => {
    if (!tag) return;
    save.mutate({ method: 'DELETE', path: `/tags/${tag.id}` }, { onSuccess: onClose });
  };

  // Esc closes just this dialog, whatever has focus; the page under it never sees it.
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open || Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      close.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);

  const error = (tried && !trimmed && 'Give it a name.') || save.error?.message;

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Cancel">
        <Pressable
          onPress={() => {}}
          accessibilityRole="none"
          aria-modal
          style={[styles.card, { backgroundColor: p.surface, borderColor: p.line }]}>
          <Text accessibilityRole="header" style={[styles.title, { color: p.ink }]}>
            {tag ? 'Edit tag' : 'New tag'}
          </Text>
          {deleting && tag ? (
            <>
              <Text style={[styles.text, { color: p.ink }]}>
                Delete “{tag.name}”? Events filed under it go back to their calendar’s color. Nothing else changes.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={remove}
                style={({ pressed }) => [styles.btn, { borderColor: p.danger, opacity: pressed ? 0.7 : 1 }]}>
                <Text style={[styles.btnText, { color: p.danger }]}>Delete tag</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => setDeleting(false)} style={styles.plainBtn}>
                <Text style={[styles.btnText, { color: p.accent }]}>Keep it</Text>
              </Pressable>
            </>
          ) : (
            <>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Name, e.g. Work or Doctors"
                placeholderTextColor={p.inkMuted}
                accessibilityLabel="Tag name"
                autoFocus
                maxLength={100}
                onSubmitEditing={submit}
                style={[styles.input, { color: p.ink, borderColor: tried && !trimmed ? p.danger : p.line }]}
              />
              <SwatchPicker label="Tag color" value={color} onChange={setColor} />
              <Text style={[styles.help, { color: p.inkMuted }]}>Only you see your tags and their colors.</Text>
              {error ? (
                <Text accessibilityRole="alert" style={[styles.text, { color: p.danger }]}>
                  {error}
                </Text>
              ) : null}
              <View style={styles.row}>
                {tag ? (
                  <Pressable accessibilityRole="button" onPress={() => setDeleting(true)} style={styles.plainBtn}>
                    <Text style={[styles.btnText, { color: p.danger }]}>Delete…</Text>
                  </Pressable>
                ) : (
                  <View />
                )}
                <View style={styles.rowEnd}>
                  <Pressable accessibilityRole="button" onPress={onClose} style={styles.plainBtn}>
                    <Text style={[styles.btnText, { color: p.accent }]}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={submit}
                    disabled={save.isPending}
                    style={({ pressed }) => [styles.primary, { backgroundColor: p.accent, opacity: pressed ? 0.8 : 1 }]}>
                    <Text style={[styles.btnText, { color: p.onAccent }]}>{tag ? 'Save' : 'Make tag'}</Text>
                  </Pressable>
                </View>
              </View>
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: space(4),
  },
  card: { width: '100%', maxWidth: 380, borderWidth: 1, borderRadius: radius.lg, padding: space(5), gap: space(3) },
  title: { fontSize: type.heading - 2, fontWeight: '700' },
  text: { fontSize: type.body, lineHeight: 20 },
  help: { fontSize: type.small + 1 },
  input: {
    fontSize: 16,
    borderBottomWidth: 1.5,
    paddingVertical: space(2),
    outlineStyle: 'none' as never,
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space(1) },
  rowEnd: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  btn: { minHeight: 44, borderWidth: 1.5, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  plainBtn: { minHeight: 44, paddingHorizontal: space(2), alignItems: 'center', justifyContent: 'center' },
  primary: { minHeight: 44, paddingHorizontal: space(4), borderRadius: radius.md, justifyContent: 'center' },
  btnText: { fontSize: type.body + 1, fontWeight: '600' },
});
