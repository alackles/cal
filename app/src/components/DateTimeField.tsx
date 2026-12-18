/**
 * Date and time inputs. On the web these are the browser's own pickers
 * (phones get their native wheels); they show times in the device's 12h/24h
 * format, not the account's (DECISIONS.md, 2026-12-18). Phones in Phase 3
 * will need a native version of this file.
 */
import type { CSSProperties } from 'react';

import { radius, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

type Props = {
  kind: 'date' | 'time';
  value: string;
  onChange: (v: string) => void;
  label: string;
  min?: string;
};

export function DateTimeField({ kind, value, onChange, label, min }: Props) {
  const p = usePalette();
  const style: CSSProperties = {
    font: 'inherit',
    fontSize: 16, // 16px keeps iOS Safari from zooming in on focus
    color: p.ink,
    backgroundColor: p.surface,
    border: `1.5px solid ${p.line}`,
    borderRadius: radius.md,
    padding: `${space(2)}px ${space(3)}px`,
    minHeight: 44,
    boxSizing: 'border-box',
    minWidth: kind === 'date' ? 150 : 110,
  };
  return (
    <input
      type={kind}
      aria-label={label}
      value={value}
      min={min}
      onChange={(e) => e.target.value && onChange(e.target.value)}
      style={style}
    />
  );
}
