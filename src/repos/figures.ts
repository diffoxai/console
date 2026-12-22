import type { Dashboard, DiaryShare, RepositoryDiary, Security } from "../api/types";
import { grouped } from "../chart/grid";
import { cellOf, KINDS } from "../security/cells";

/** As many repositories as the stage draws a row of days for; the table under it lists every one. */
export const STAGE_ROWS = 8;

/** A share as a whole percent, half up as the server's own pages round it; `null` for a share over nothing. */
export function percentOf(share: DiaryShare): number | null {
  return share.whole === 0 ? null : Math.round((share.part / share.whole) * 100);
}

/** One cell of a repository's row of days: a day, or a week of them. */
export interface HeatCell {
  from: string;
  to: string;
  /** The changes of its days; `null` where the diary holds none of them, which is not a day with no change. */
  changes: number | null;
}

/** A repository's days as the cells its row draws, oldest first: the chart's own columns (`grouped`), so every row of
 *  the stage and the dates under them stand on one grid. A week holds what the diary holds of its days. */
export function cellsOf(days: string[], byDay: (number | null)[]): HeatCell[] {
  return grouped(days.map((day, at) => ({ day, n: byDay[at] ?? null }))).map((group) => {
    const held = group.filter((one) => one.n !== null);
    return {
      from: group[0]?.day ?? "", to: group[group.length - 1]?.day ?? "",
      changes: held.length === 0 ? null : held.reduce((sum, one) => sum + (one.n ?? 0), 0),
    };
  });
}

/** The four counts a cell's strength steps up at, read off the busiest cell drawn: 1, then about a quarter, a half and
 *  three quarters of it, each at least one past the step before. At a busiest cell of 8 they are 1, 2, 4 and 6. */
export function stepsOf(most: number): [number, number, number, number] {
  const second = Math.max(2, Math.ceil(most / 4));
  const third = Math.max(second + 1, Math.ceil(most / 2));
  return [1, second, third, Math.max(third + 1, Math.ceil((most * 3) / 4))];
}

/** Which of the five strengths a count is drawn in: 0 for none, then one more for each step it reaches. */
export function strengthOf(changes: number, steps: readonly number[]): 0 | 1 | 2 | 3 | 4 {
  if (changes <= 0) return 0;
  return (1 + steps.slice(1).filter((step) => changes >= step).length) as 1 | 2 | 3 | 4;
}

/** A repository's changes as the kinds bar draws them: the fixes, what is new, and the rest (documents, automatic
 *  changes, other work, and what is not sorted yet). The three add up to its changes. */
export function kindsOf(row: RepositoryDiary): { fix: number; feat: number; rest: number } {
  const kinds = row.kinds;
  return { fix: kinds.fix, feat: kinds.feat, rest: kinds.docs + kinds.other + kinds.auto + kinds.unclassified };
}

/** The shares of every listed repository as one: the parts and the wholes added up. Each change is in one repository,
 *  so the sum is the scope's own share and not an average of percentages. */
export function pooled(shares: DiaryShare[]): DiaryShare {
  return { part: shares.reduce((n, one) => n + one.part, 0), whole: shares.reduce((n, one) => n + one.whole, 0) };
}

type Checked = Security["repositories"][number];

/**
 * What the security screen holds of one repository, in a cell: how many problems are open over its four checks and the
 * gravest of them; `clean` when every check that was made found none; `never` when none was made. A CHECK THAT WAS NOT
 * MADE IS NOT A CLEAN ONE: a repository with one clean check and three never made is `partial`, and says how many.
 */
export function securityOf(row: Checked): { state: "open"; open: number; critical: boolean } | { state: "clean" | "never" } | { state: "partial"; made: number; all: number } {
  const cells = KINDS.map((kind) => cellOf(row, kind)).filter((cell) => cell !== null);
  const open = cells.reduce((n, cell) => n + (cell.state === "open" ? cell.open ?? 0 : 0), 0);
  if (open > 0) return { state: "open", open, critical: cells.some((cell) => cell.state === "open" && cell.worst === "critical") };
  const made = cells.filter((cell) => cell.state === "clean" || cell.state === "nothing_to_read").length;
  if (made === 0) return { state: "never" };
  return made === cells.length ? { state: "clean" } : { state: "partial", made, all: cells.length };
}

type Found = NonNullable<Dashboard["by_repository"]>[number];

/**
 * The dashboard's row of a repository: the one with its id. A row the dashboard could give no id (its reviews are from
 * before ids were kept) is the repository's only by its name, as GitHub compares names. `undefined` where the dashboard
 * names no such repository: it lists the ones with the most findings, so that is "not said", never "none".
 */
export function foundOf(rows: Found[], repository: { repository_id: number; full_name: string }): Found | undefined {
  return rows.find((one) => one.repository.repository_id === repository.repository_id)
    ?? rows.find((one) => one.repository.repository_id === null && one.repository.full_name.toLowerCase() === repository.full_name.toLowerCase());
}
