/**
 * Where occurrences go on a day: which are all-day, and how timed ones sit
 * side by side when they overlap.
 */
import { addDays, minutesInto } from './dates';
import type { Occurrence } from './types';

export type Placed = {
  occ: Occurrence;
  top: number; // minutes since midnight, clipped to the day
  bottom: number;
  col: number; // which column within its overlap group
  cols: number; // how many columns the group needs
  continuesBefore: boolean; // started on an earlier day
  continuesAfter: boolean; // ends on a later day
};

export function splitDay(occs: Occurrence[], day: Date) {
  const lo = day.getTime();
  const hi = addDays(day, 1).getTime();
  const allDay: Occurrence[] = [];
  const timed: Occurrence[] = [];
  for (const o of occs) {
    const s = Date.parse(o.start);
    const e = Date.parse(o.end);
    // Zero-length events still belong to the day they're on.
    if (!(s < hi && (e > lo || (e === s && s >= lo)))) continue;
    (o.all_day ? allDay : timed).push(o);
  }
  return { allDay, timed };
}

/** Lay out timed occurrences: overlapping ones share the width in columns. */
export function placeTimed(timed: Occurrence[], day: Date): Placed[] {
  const items = timed
    .map((occ) => {
      const s = new Date(occ.start);
      const e = new Date(occ.end);
      const top = Math.max(0, minutesInto(day, s));
      const bottom = Math.min(1440, Math.max(minutesInto(day, e), top + 15));
      return { occ, top, bottom, col: 0, cols: 1, continuesBefore: minutesInto(day, s) < 0, continuesAfter: minutesInto(day, e) > 1440 };
    })
    .sort((a, b) => a.top - b.top || b.bottom - a.bottom);

  // Walk in start order, grouping events that transitively overlap. Within a
  // group, each event takes the first column that's free by its start.
  let group: Placed[] = [];
  let colEnds: number[] = [];
  let groupEnd = -1;
  const close = () => {
    for (const p of group) p.cols = colEnds.length;
    group = [];
    colEnds = [];
  };
  for (const p of items) {
    if (p.top >= groupEnd) close();
    let col = colEnds.findIndex((end) => end <= p.top);
    if (col === -1) {
      col = colEnds.length;
      colEnds.push(p.bottom);
    } else colEnds[col] = p.bottom;
    p.col = col;
    group.push(p);
    groupEnd = Math.max(groupEnd, p.bottom);
  }
  close();
  return items;
}
