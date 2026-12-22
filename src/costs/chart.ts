import type { CostKind, Costs } from "../api/types";
import { grouped } from "../chart/grid";

/** The kinds of work FROM THE LINE UP: the reviews, which are most of it, stand on the line. */
export const KINDS: readonly CostKind[] = ["reviews", "questions", "scans", "summaries"];

/** One column of the cost chart: a day, or a week of them, and each kind's dollars in it. */
export interface CostColumn {
  from: string;
  to: string;
  kinds: Record<CostKind, number>;
  /** Whether the account's work ran on its key on at least one of its days. */
  onRecord: boolean;
}

type Day = NonNullable<Costs["by_day"]>[number];

/** The period as the chart's columns, oldest first (`grouped`): the columns add up to the days. A day before the key holds
 *  nothing and puts no column on record. */
export function costColumns(days: Day[]): CostColumn[] {
  return grouped(days).map((group) => {
    const first = group[0];
    const last = group[group.length - 1];
    if (first === undefined || last === undefined) throw new Error("a column of no days");
    const kinds: Record<CostKind, number> = { reviews: 0, questions: 0, scans: 0, summaries: 0 };
    for (const day of group) for (const kind of KINDS) kinds[kind] += day[kind] ?? 0;
    return { from: first.day, to: last.day, kinds, onRecord: group.some((day) => KINDS.some((kind) => day[kind] !== null)) };
  });
}

/** A column's whole. */
export function columnTotal(col: CostColumn): number {
  return KINDS.reduce((sum, kind) => sum + col.kinds[kind], 0);
}

/**
 * THE CHART'S SCALE, A REAL ONE: the step between its lines (1, 2 or 5 of a power of ten dollars) and its top, the fewest
 * steps above the dearest column, at most four. A chart of nothing has a scale of one cent, and draws no bar.
 */
export function scaleOf(most: number): { step: number; top: number } {
  if (most <= 0) return { step: 0.01, top: 0.01 };
  let power = 10 ** Math.floor(Math.log10(most / 4));
  for (;;) {
    for (const times of [1, 2, 5]) {
      const step = Number((times * power).toPrecision(12));
      if (step * 4 >= most) return { step, top: Number((Math.ceil(most / step - 1e-9) * step).toPrecision(12)) };
    }
    power *= 10;
  }
}

/** A bar of the chart: its kind, where it stands above the line and how tall it is, in pixels. */
export interface Bar {
  kind: CostKind;
  bottom: number;
  height: number;
}

/** The least a bar is drawn: what was spent is never drawn as nothing, however small beside the dearest day. */
export const BAR_LEAST = 3;

/**
 * A column's bars on a scale whose `top` is `room` pixels high: each kind that cost anything, in `KINDS`' order from the
 * line up, as tall as its share of the scale (at least `BAR_LEAST`), to a tenth of a pixel, and a pixel of the page
 * between one and the next.
 */
export function barsOf(col: CostColumn, top: number, room: number): Bar[] {
  const bars: Bar[] = [];
  let bottom = 0;
  for (const kind of KINDS) {
    if (col.kinds[kind] <= 0) continue;
    const tall = Math.max(BAR_LEAST, Math.round(((col.kinds[kind] / top) * room) * 10) / 10);
    bars.push({ kind, bottom, height: Math.round((tall - 1) * 10) / 10 });
    bottom = Math.round((bottom + tall) * 10) / 10;
  }
  return bars;
}
