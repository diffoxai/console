import type { CategoryFound } from "../api/types";
import { drawnAs, perSquare } from "../chart/grid";

/** How a finding is drawn by what became of it: the chart's own code. `other` is a finding with no outcome (its pull
 *  request closed without merging, or merged with no word from the merge check). */
export type FindingKind = "fixed" | "unchanged" | "critical" | "open" | "other";
/** A category's row, left to right. */
export const ROW: readonly FindingKind[] = ["fixed", "unchanged", "critical", "open", "other"];

/** A category's findings by how each is drawn. THEY ADD UP TO WHAT WAS CAUGHT: the ones with no outcome are what is
 *  left, and are drawn too. */
export function kindsOf(found: CategoryFound): Record<FindingKind, number> {
  return {
    fixed: found.changed,
    unchanged: found.unchanged - found.unchanged_blocking,
    critical: found.unchanged_blocking,
    open: found.open,
    other: Math.max(0, found.caught - found.changed - found.unchanged - found.open),
  };
}

/**
 * The most squares a category's row draws, chosen as what one line of the bar holds on a 1440 px screen and two
 * lines on a phone. Without it a busy account's row is hundreds of squares wrapping down the screen. Past it a square stands for more than one finding, and the stage says how many.
 */
export const BAR_MOST = 20;

/** How many findings a square of the bars stands for: one while every row fits `BAR_MOST`, the fewest that make it fit
 *  past that, each kind rounded up on its own (`perSquare`). */
export function findingsPerBarSquare(categories: CategoryFound[]): number {
  return perSquare(categories.map((found) => {
    const kinds = kindsOf(found);
    return ROW.map((kind) => kinds[kind]);
  }), BAR_MOST);
}

/** A category's squares by kind when a square stands for `each` findings. */
export function drawnKinds(kinds: Record<FindingKind, number>, each: number): Record<FindingKind, number> {
  return Object.fromEntries(ROW.map((kind) => [kind, drawnAs(kinds[kind], each)])) as Record<FindingKind, number>;
}

/** Every category's findings added up, by how each is drawn. */
export function totalsOf(categories: CategoryFound[]): Record<FindingKind, number> {
  const sum: Record<FindingKind, number> = { fixed: 0, unchanged: 0, critical: 0, open: 0, other: 0 };
  for (const found of categories) {
    const kinds = kindsOf(found);
    for (const kind of ROW) sum[kind] += kinds[kind];
  }
  return sum;
}
