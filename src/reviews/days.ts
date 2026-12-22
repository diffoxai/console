import type { PullDay, PullEnding } from "../api/types";
import { clamped, drawnAs, fits, grouped, perSquare, rowsIn } from "../chart/grid";

/**
 * How a pull request is drawn: five endings have a mark of their own, and the three rare ones (closed without merging,
 * never read, merged with no word on its findings) share a faint one. The list names each by its own word.
 */
export type PullKind = "critical" | "unchanged" | "fixed" | "clean" | "open" | "other";

export const KIND: Record<PullEnding, PullKind> = {
  critical: "critical", unchanged: "unchanged", fixed: "fixed", clean: "clean", open: "open",
  closed: "other", not_run: "other", unread: "other",
};
export const ENDINGS = Object.keys(KIND) as PullEnding[];
/** A column's stack FROM THE LINE UP: what needs a look is read first. */
export const STACK: readonly PullKind[] = ["critical", "unchanged", "fixed", "clean", "open", "other"];

/** One column of the reviews chart: a day, or a week of them. */
export interface PullColumn {
  from: string;
  to: string;
  kinds: Record<PullKind, number>;
  /** Whether anybody was looking on at least one of its days. */
  onRecord: boolean;
}

/** The period as the chart's columns, oldest first (`grouped`): the columns add up to the days. */
export function pullColumns(days: PullDay[]): PullColumn[] {
  return grouped(days).map((group) => {
    const first = group[0];
    const last = group[group.length - 1];
    if (first === undefined || last === undefined) throw new Error("a column of no days");
    const kinds: Record<PullKind, number> = { critical: 0, unchanged: 0, fixed: 0, clean: 0, open: 0, other: 0 };
    for (const day of group) for (const ending of ENDINGS) kinds[KIND[ending]] += day.by_ending?.[ending] ?? 0;
    return { from: first.day, to: last.day, kinds, onRecord: group.some((day) => day.by_ending !== null) };
  });
}

/** One pull request on the chart: its column, how far up from the line, and how it is drawn. */
export interface PullSquare {
  column: number;
  row: number;
  kind: PullKind;
}

/** A square a pull request, each column stacked in `STACK`'s order. */
export function pullSquares(cols: PullColumn[]): PullSquare[] {
  return cols.flatMap((col, column) => {
    let row = 0;
    return STACK.flatMap((kind) => Array.from({ length: col.kinds[kind] }, (): PullSquare => ({ column, row: row++, kind })));
  });
}

/** The tallest stack of the chart. */
export function tallestStack(cols: PullColumn[]): number {
  return Math.max(0, ...cols.map((col) => STACK.reduce((sum, kind) => sum + col.kinds[kind], 0)));
}

/** The room the chart has above its line, and the most it ever takes: a square shrinks to fit it, and past the least a
 *  square may be, a square stands for more than one pull request (`perSquare`). */
export const ROOM = 168;

/** How many pull requests a square of `cols` stands for. */
export function pullsPerSquare(cols: PullColumn[]): number {
  return perSquare(cols.map((col) => STACK.map((kind) => col.kinds[kind])), rowsIn(ROOM));
}

/** The columns as they are drawn when a square stands for `each` pull requests: each kind rounded up on its own. */
export function drawnColumns(cols: PullColumn[], each: number): PullColumn[] {
  return each === 1 ? cols : cols.map((col) => ({
    ...col, kinds: Object.fromEntries(STACK.map((kind) => [kind, drawnAs(col.kinds[kind], each)])) as Record<PullKind, number>,
  }));
}

/** The side of a square for a tallest stack of `rows`: the most while the stack fits the room, smaller as it grows. */
export function pullSquareSize(rows: number): number {
  return clamped(fits(ROOM, rows));
}

/** The period's pull requests by ending: the days added up. A day nobody was looking on adds nothing. */
export function byEnding(days: PullDay[]): Record<PullEnding, number> {
  const sum = Object.fromEntries(ENDINGS.map((ending) => [ending, 0])) as Record<PullEnding, number>;
  for (const day of days) for (const ending of ENDINGS) sum[ending] += day.by_ending?.[ending] ?? 0;
  return sum;
}

/** Whole days from one ISO day or instant to another, by their dates alone (both are the server's, in UTC). */
export function daysBetween(from: string, to: string): number {
  const at = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
  return Math.round((at(to) - at(from)) / 86_400_000);
}
