/**
 * The colors you can pick for a calendar or a tag (DECISIONS.md, 2026-12-18:
 * swatches, not a free picker). Warm and muted, like the rest of the app.
 *
 * Every one keeps text readable on the tinted blocks built from it, in both
 * modes: ink on a plain block, the meta blend on plain and dashed blocks,
 * muted ink on an FYI block, and ink on the calendar letter badge all clear
 * WCAG AA (worst 4.71:1, Ochre's FYI block in dark mode; computed 2026-12-18).
 * Re-check after adding or changing one. The first three are the starting
 * calendar colors (backend/app/display.py).
 */
export const SWATCHES = [
  { name: 'Terracotta', hex: '#B5735A' },
  { name: 'Sage', hex: '#6F8F72' },
  { name: 'Ochre', hex: '#C9A24D' },
  { name: 'Rose', hex: '#B87A8A' },
  { name: 'Plum', hex: '#8C6A8E' },
  { name: 'Slate', hex: '#6A7FA0' },
  { name: 'Teal', hex: '#5E8C8A' },
  { name: 'Moss', hex: '#7F8A4E' },
  { name: 'Brick', hex: '#A0563F' },
  { name: 'Sand', hex: '#B89B72' },
  { name: 'Lavender', hex: '#8F8AA8' },
  { name: 'Stone', hex: '#7D7268' },
] as const;

/** A swatch's name, or the hex for a color set some other way. */
export function swatchName(hex: string): string {
  return SWATCHES.find((s) => s.hex.toLowerCase() === hex.toLowerCase())?.name ?? hex;
}
