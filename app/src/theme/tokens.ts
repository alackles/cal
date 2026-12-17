/**
 * Theme tokens, light and dark, so dark mode is never a retrofit.
 *
 * Warm and muted (DESIGN.md), the same family as the hub landing page.
 * Real palette and typography work is Phase 6; these are the hooks for it.
 * Every text/background pair here clears WCAG AA (4.5:1) in both modes
 * (computed 2026-12-17). Re-check after changing any of them.
 */

export type Palette = {
  bg: string; // page
  surface: string; // cards, the calendar grid
  ink: string; // primary text
  inkMuted: string; // secondary text (times, labels)
  line: string; // grid lines, borders
  accent: string; // buttons, today marker
  onAccent: string; // text on accent
  danger: string;
};

export const light: Palette = {
  bg: '#F6F3EE',
  surface: '#FFFDF9',
  ink: '#2B2723',
  inkMuted: '#6B6259',
  line: '#E4DDD3',
  accent: '#8A5A2B',
  onAccent: '#FFFDF9',
  danger: '#A4453A',
};

export const dark: Palette = {
  bg: '#1C1916',
  surface: '#25211D',
  ink: '#F1ECE4',
  inkMuted: '#ADA398',
  line: '#3A342D',
  accent: '#D9A066',
  onAccent: '#1C1916',
  danger: '#E08A7E',
};

/** Type scale. Titles are the largest text on an event; times are secondary. */
export const type = {
  title: 15,
  body: 14,
  small: 12,
  heading: 20,
  display: 28,
};

export const space = (n: number) => n * 4;
export const radius = { sm: 4, md: 8, lg: 14 };
