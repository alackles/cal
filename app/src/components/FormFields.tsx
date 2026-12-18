/**
 * The browser's own form controls: date and time pickers and dropdowns
 * (phones get their native wheels and lists). Times show in the device's
 * 12h/24h format, not the account's (DECISIONS.md, 2026-12-18). Phones in
 * Phase 3 will need a native version of this file.
 */
import type { CSSProperties } from 'react';

import { radius, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

function useFieldStyle(extra: CSSProperties): CSSProperties {
  const p = usePalette();
  return {
    font: 'inherit',
    fontSize: 16, // 16px keeps iOS Safari from zooming in on focus
    color: p.ink,
    backgroundColor: p.bg,
    border: `1px solid ${p.line}`,
    borderRadius: radius.md,
    padding: `${space(1.5)}px ${space(1.5)}px`,
    minHeight: 40,
    boxSizing: 'border-box',
    minWidth: 0,
    ...extra,
  };
}

type DateTimeProps = {
  kind: 'date' | 'time';
  value: string;
  onChange: (v: string) => void;
  label: string;
  min?: string;
};

/** Date fields shrink to fit; time fields keep their size. Together they fit one line on a 360px phone. */
export function DateTimeField({ kind, value, onChange, label, min }: DateTimeProps) {
  const style = useFieldStyle(kind === 'date' ? { flex: '1 1 0', maxWidth: 190 } : { flex: '0 0 124px' });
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

type SelectProps<T extends string> = {
  label: string;
  value: T;
  options: { value: T; label: string; disabled?: boolean }[];
  onChange: (v: T) => void;
};

export function SelectField<T extends string>({ label, value, options, onChange }: SelectProps<T>) {
  const style = useFieldStyle({ flex: '0 1 auto', paddingRight: space(1) });
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)} style={style}>
      {options.map((o) => (
        <option key={o.value} value={o.value} disabled={o.disabled}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
