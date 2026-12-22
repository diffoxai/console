import type { AttentionRule, TimelineDot, TimelineItem } from "../api/types";
import { clamped, drawnAs, fits, grouped, perSquare, rowsIn } from "../chart/grid";

/** How a change is drawn: one that wants a look, and every other. */
export type ChangeMark = "attention" | "plain";
/** A column's stack FROM THE LINE UP: what wants a look is read first. */
export const STACK: readonly ChangeMark[] = ["attention", "plain"];

/** The ISO day `back` days before `day`. Read off the date's own digits, in UTC, so no clock and no zone moves it. */
export function dayBefore(day: string, back: number): string {
  const at = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)) - back));
  return at.toISOString().slice(0, 10);
}

/** The period's days, oldest first: `days` of them back from `to`, and `to` itself, as the server's window counts them. */
export function periodDays(to: string, days: number): string[] {
  return Array.from({ length: days + 1 }, (_, at) => dayBefore(to, days - at));
}

/**
 * Whether the dots say which rules they tripped. A server from before the rules were said sends none of them, and
 * then NOTHING IS SAID ABOUT WHAT WANTS A LOOK: no change is drawn in orange and no count of them is made, because a
 * count of zero there would be a reading nobody took.
 */
export function attentionSaid(dots: TimelineDot[]): boolean {
  return dots.every((dot) => dot.attention !== undefined);
}

/** The rules each dot tripped, in the dots' order: every one empty where the rules are not said of all of them. */
function trippedOf(dots: TimelineDot[]): AttentionRule[][] {
  const said = attentionSaid(dots);
  return dots.map((dot) => (said ? dot.attention ?? [] : []));
}

/** One column of the repository log's chart: a day, or a week of them. */
export interface ChangeColumn {
  from: string;
  to: string;
  marks: Record<ChangeMark, number>;
  /** Whether the diary holds at least one of its days. A column it does not hold draws nothing at all. */
  onRecord: boolean;
}

/**
 * The period as the chart's columns, oldest first (`grouped`): a change is in its own day's column, once, under the
 * mark of one that wants a look where it tripped any rule. `since` is the day the diary holds changes from (`null`
 * while it is still reading: no day is said to be on record then but the ones that hold a change).
 */
export function changeColumns(dots: TimelineDot[], to: string, days: number, since: string | null): ChangeColumn[] {
  const by = new Map<string, Record<ChangeMark, number>>();
  const tripped = trippedOf(dots);
  dots.forEach((dot, at) => {
    const held = by.get(dot.day) ?? { attention: 0, plain: 0 };
    held[(tripped[at] ?? []).length > 0 ? "attention" : "plain"] += 1;
    by.set(dot.day, held);
  });
  return grouped(periodDays(to, days)).map((group) => {
    const first = group[0];
    const last = group[group.length - 1];
    if (first === undefined || last === undefined) throw new Error("a column of no days");
    const marks: Record<ChangeMark, number> = { attention: 0, plain: 0 };
    for (const day of group) for (const mark of STACK) marks[mark] += by.get(day)?.[mark] ?? 0;
    return { from: first, to: last, marks, onRecord: group.some((day) => by.has(day) || (since !== null && day >= since)) };
  });
}

/** The tallest stack of the chart. */
export function tallestStack(cols: ChangeColumn[]): number {
  return Math.max(0, ...cols.map((col) => col.marks.attention + col.marks.plain));
}

/** The room the chart has above its line, and the most it ever takes: a square shrinks to fit it, and past the least a
 *  square may be, a square stands for more than one change. */
export const ROOM = 168;

export function changeSquareSize(rows: number): number {
  return clamped(fits(ROOM, rows));
}

/** How many changes a square of `cols` stands for: one while the tallest stack fits `ROOM`, the fewest that make it fit
 *  past that, each mark rounded up on its own (`perSquare`). */
export function changesPerSquare(cols: ChangeColumn[]): number {
  return perSquare(cols.map((col) => STACK.map((mark) => col.marks[mark])), rowsIn(ROOM));
}

/** The columns as they are drawn when a square stands for `each` changes: each mark rounded up on its own. */
export function drawnChanges(cols: ChangeColumn[], each: number): ChangeColumn[] {
  return each === 1 ? cols : cols.map((col) => ({
    ...col, marks: Object.fromEntries(STACK.map((mark) => [mark, drawnAs(col.marks[mark], each)])) as Record<ChangeMark, number>,
  }));
}

/** How many of the changes want a look, and why: the ones a path rule marked, and the ones a critical finding merged
 *  with. One change can be both, so the two do not add up to the first. */
export function attentionOf(dots: TimelineDot[]): { attention: number; rules: number; critical: number } {
  const tripped = trippedOf(dots).filter((rules) => rules.length > 0);
  return {
    attention: tripped.length,
    rules: tripped.filter((rules) => rules.some((rule) => rule !== "critical")).length,
    critical: tripped.filter((rules) => rules.includes("critical")).length,
  };
}

/** The rules each change tripped, by the change: what a row reads its marks from. */
export function rulesBySha(dots: TimelineDot[]): Map<string, AttentionRule[]> {
  const tripped = trippedOf(dots);
  return new Map(dots.map((dot, at) => [`${dot.repository_id}:${dot.sha}`, tripped[at] ?? []]));
}

/** The list's rows by day, newest day first, each day's rows in the order the server gave them. */
export function byDay(items: TimelineItem[], offsetMinutes: number): { day: string; items: TimelineItem[] }[] {
  const days: { day: string; items: TimelineItem[] }[] = [];
  for (const item of items) {
    const day = new Date(Date.parse(item.at) + offsetMinutes * 60_000).toISOString().slice(0, 10);
    const last = days[days.length - 1];
    if (last !== undefined && last.day === day) last.items.push(item);
    else days.push({ day, items: [item] });
  }
  return days;
}
