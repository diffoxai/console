import type { ChangeKind, Timeline, TimelineDot } from "../api/types";
import { clamped, fits, grouped, perSquare, rowsIn } from "../chart/grid";

/** The three lanes a repository's changes are drawn in: the fixes, what is new, and the rest. */
export type Lane = "fix" | "feat" | "rest";
export const LANES: readonly Lane[] = ["fix", "feat", "rest"];

/** The lane of a kind of work. A change the server has not sorted yet (`null`) is in the rest, as every other kind is. */
export function laneOf(kind: ChangeKind | null): Lane {
  return kind === "fix" || kind === "feat" ? kind : "rest";
}

/** One column of a lane: a day, or a week of them, and its changes — the ones that want a look, and the others. */
export interface LaneColumn {
  from: string;
  to: string;
  attention: number;
  plain: number;
}

export interface LaneRow {
  lane: Lane;
  total: number;
  cols: LaneColumn[];
}

/**
 * The period's changes as three lanes of columns, oldest first, on the chart's own grid (`grouped`): a change is in its
 * kind's lane and its own day's column, once. `days` are the period's days as the server counts them; a dot of a day
 * outside them is not drawn. A dot that does not say which rules it tripped (a server from before they were said) is
 * drawn as every other change: nobody looked, and nothing is said of it.
 */
export function lanesOf(dots: TimelineDot[], days: string[]): LaneRow[] {
  const held = new Set(days);
  return LANES.map((lane) => {
    const mine = dots.filter((dot) => laneOf(dot.kind) === lane && held.has(dot.day));
    const cols = grouped(days).map((group) => {
      const inside = mine.filter((dot) => group.includes(dot.day));
      const attention = inside.filter((dot) => (dot.attention ?? []).length > 0).length;
      return { from: group[0] ?? "", to: group[group.length - 1] ?? "", attention, plain: inside.length - attention };
    });
    return { lane, total: mine.length, cols };
  });
}

/** The room a lane has above its line, and the most it ever takes, and the side of a square in a lane whose tallest
 *  stack is `rows` changes. Past the least a square may be, a square stands for more than one change. */
export const LANE_ROOM = 64;
export function laneSquare(rows: number): number {
  return clamped(fits(LANE_ROOM, rows));
}

/** How many changes a square stands for in a chart of `lanes`, ONE SCALE FOR EVERY LANE as the square's side is: one
 *  while each lane's tallest stack fits `LANE_ROOM`, the fewest that make it fit past that, each mark rounded up
 *  on its own (`perSquare`). */
export function changesPerLaneSquare(lanes: { cols: { attention: number; plain: number }[] }[]): number {
  return perSquare(lanes.flatMap((lane) => lane.cols.map((col) => [col.attention, col.plain])), rowsIn(LANE_ROOM));
}

/** The tallest stack of a lane. */
export function tallestOf(row: LaneRow): number {
  return Math.max(0, ...row.cols.map((col) => col.attention + col.plain));
}

/** The period's releases by the chart's columns: for each column, the tags that shipped in it, oldest first. A release
 *  of a day outside the period is in none. */
export function releasesOf(releases: NonNullable<Timeline["releases"]>, days: string[]): { from: string; to: string; tags: string[] }[] {
  return grouped(days).map((group) => ({
    from: group[0] ?? "", to: group[group.length - 1] ?? "",
    tags: releases.filter((one) => group.includes(one.day)).sort((a, b) => a.at.localeCompare(b.at)).map((one) => one.tag),
  }));
}
