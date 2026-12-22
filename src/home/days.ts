import type { DayFound } from "../api/types";
import { clamped, DAY_COLUMNS_MOST, drawnAs, fits, grouped, perSquare, rowsIn, SQUARE_GAP, SQUARE_LEAST, SQUARE_MOST } from "../chart/grid";

export { DAY_COLUMNS_MOST, SQUARE_GAP, SQUARE_LEAST, SQUARE_MOST };

/** One column of the stage's chart: a day, or a week of them. */
export interface Column {
  /** The first and the last day it stands for (ISO dates). */
  from: string;
  to: string;
  /** Findings whose lines changed before the merge. */
  fixed: number;
  /** Blocking findings that merged as they were. */
  critical: number;
  /** The other findings that merged as they were. */
  same: number;
  /** Whether anybody was looking on at least one of its days. A column that is not on record draws nothing at all. */
  onRecord: boolean;
}

function fold(days: DayFound[]): Column {
  const first = days[0];
  const last = days[days.length - 1];
  if (first === undefined || last === undefined) throw new Error("a column of no days");
  const sum = (pick: (day: DayFound) => number | null) => days.reduce((n, day) => n + (pick(day) ?? 0), 0);
  const critical = sum((day) => day.unchanged_blocking);
  return {
    from: first.day, to: last.day, fixed: sum((day) => day.changed), critical,
    same: sum((day) => day.unchanged) - critical, onRecord: days.some((day) => day.caught !== null),
  };
}

/** The period as the chart's columns, oldest first (`grouped`): the columns add up to the days. */
export function columns(days: DayFound[]): Column[] {
  return grouped(days).map(fold);
}

export type SquareKind = "fixed" | "critical" | "same";

/** One finding on the chart: its column, which side of the line, how far from the line, and what became of it. */
export interface Square {
  column: number;
  side: "up" | "down";
  row: number;
  kind: SquareKind;
}

/** A square a finding: the fixed ones above the line; below it the ones that merged as they were, THE CRITICAL
 *  NEAREST THE LINE, so what needs a look is read first. */
export function squares(cols: Column[]): Square[] {
  return cols.flatMap((col, column) => [
    ...Array.from({ length: col.fixed }, (_, row): Square => ({ column, side: "up", row, kind: "fixed" })),
    ...Array.from({ length: col.critical }, (_, row): Square => ({ column, side: "down", row, kind: "critical" })),
    ...Array.from({ length: col.same }, (_, row): Square => ({ column, side: "down", row: col.critical + row, kind: "same" })),
  ]);
}

/** How many findings a square stands for, on both sides of the line alike (one scale, one sentence under the chart):
 *  the fewest that keep each side within its room (`perSquare`). */
export function findingsPerSquare(cols: Column[]): number {
  return Math.max(perSquare(cols.map((col) => [col.fixed]), rowsIn(ROOM.up)),
                  perSquare(cols.map((col) => [col.critical, col.same]), rowsIn(ROOM.down)));
}

/** The columns as they are drawn when a square stands for `each` findings: each kind rounded up on its own. */
export function drawnFindings(cols: Column[], each: number): Column[] {
  return each === 1 ? cols : cols.map((col) => ({
    ...col, fixed: drawnAs(col.fixed, each), critical: drawnAs(col.critical, each), same: drawnAs(col.same, each),
  }));
}

/** The tallest stack on each side of the line. */
export function tallest(cols: Column[]): { up: number; down: number } {
  return {
    up: Math.max(0, ...cols.map((col) => col.fixed)),
    down: Math.max(0, ...cols.map((col) => col.critical + col.same)),
  };
}

/** The room the chart has above and below its line: a square shrinks to fit it, and past the least a square may be,
 *  a square stands for more than one finding (`findingsPerSquare`). */
export const ROOM = { up: 72, down: 96 } as const;

/** The side of a square: `SQUARE_MOST` while the tallest stacks fit the room, smaller as they grow, never under
 *  `SQUARE_LEAST`. */
export function squareSize(tall: { up: number; down: number }): number {
  return clamped(Math.min(fits(ROOM.up, tall.up), fits(ROOM.down, tall.down)));
}

/** A share as a whole percent, or `null` for a share over nothing. */
export function percent(share: { numerator: number; denominator: number } | null | undefined): number | null {
  return share === null || share === undefined || share.denominator === 0
    ? null : Math.round((share.numerator / share.denominator) * 100);
}
