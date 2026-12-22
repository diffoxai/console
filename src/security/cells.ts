import type { CheckState, Security, SecurityCell, SecurityKind, SecurityProblem } from "../api/types";

/** The checks in the order the table draws its columns. */
export const KINDS: readonly SecurityKind[] = ["code", "secret", "dependency", "agent"];
/** The states of a check that was made: a finished look, whatever it found. */
const MADE: readonly CheckState[] = ["open", "clean", "nothing_to_read"];

type Row = Security["repositories"][number];

/** A repository's cell for a kind; `null` for the code scan where it is not switched on for the repository. */
export function cellOf(row: Row, kind: SecurityKind): SecurityCell | null {
  return kind === "code" ? row.code : row.rules[kind];
}

/** How many checks the table holds, and how many of them were made. A code scan that is not switched on is no check. */
export function checksOf(rows: Row[]): { all: number; made: number } {
  const cells = rows.flatMap((row) => KINDS.map((kind) => cellOf(row, kind))).filter((cell): cell is SecurityCell => cell !== null);
  return { all: cells.length, made: cells.filter((cell) => MADE.includes(cell.state)).length };
}

/**
 * The squares of an open cell, critical ones first. THE CELL SAYS HOW MANY AND THE GRAVEST; which of them are critical
 * is read off the problems in hand (`known`, every open problem of the page when the list is whole). Where the list is
 * not whole only the gravest is known: one square takes its tone and the others are drawn as not critical, never as
 * more critical than anybody counted.
 */
export function squaresOf(cell: SecurityCell, repository: string, kind: SecurityKind, known: SecurityProblem[] | null): ("critical" | "other")[] {
  const open = cell.open ?? 0;
  const critical = known === null ? (cell.worst === "critical" ? 1 : 0)
    : known.filter((one) => one.repository.full_name === repository && one.kind === kind && one.severity === "critical").length;
  const drawn = Math.min(open, critical);
  return [...Array.from({ length: drawn }, () => "critical" as const), ...Array.from({ length: open - drawn }, () => "other" as const)];
}

/** The newest moment any repository was checked, or `null` where none was. */
export function lastChecked(rows: Row[]): string | null {
  return rows.map((row) => row.last_checked_at).filter((at): at is string => at !== null).sort().at(-1) ?? null;
}
