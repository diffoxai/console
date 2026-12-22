/** What every chart of days shares: how a period's days become columns, and how large a square may be. */

/** As many days as a chart draws one column each; past that it draws whole weeks. */
export const DAY_COLUMNS_MOST = 31;

export const SQUARE_MOST = 20;
/** The least side a square is drawn at: under 8 px a busy chart reads as columns of dots, so a chart of
 *  many things says what a square stands for before its squares get any smaller. */
export const SQUARE_LEAST = 8;
export const SQUARE_GAP = 4;

/**
 * A period's days as the columns a chart draws, oldest first: a day each up to `DAY_COLUMNS_MOST`, and past that weeks
 * of seven days COUNTED BACK FROM THE LAST DAY, so the last column always ends today and the days left over open the
 * first. Nothing is dropped: the groups hold every day once.
 */
export function grouped<T>(days: T[]): T[][] {
  if (days.length <= DAY_COLUMNS_MOST) return days.map((day) => [day]);
  const weeks: T[][] = [];
  for (let end = days.length; end > 0; end -= 7) weeks.unshift(days.slice(Math.max(0, end - 7), end));
  return weeks;
}

/** The largest square `rows` of them leave each other in `room` pixels; `SQUARE_MOST` for a stack of none. */
export function fits(room: number, rows: number): number {
  return rows === 0 ? SQUARE_MOST : Math.floor(room / rows) - SQUARE_GAP;
}

/** A square's side between the least and the most a chart draws. */
export function clamped(side: number): number {
  return Math.max(SQUARE_LEAST, Math.min(SQUARE_MOST, side));
}

/** How many rows of the smallest square a room of `room` pixels holds. */
export function rowsIn(room: number): number {
  return Math.max(1, Math.floor(room / (SQUARE_LEAST + SQUARE_GAP)));
}

/** The squares a count is drawn as when a square stands for `each` of it: ROUNDED UP, so one of anything is a square. */
export function drawnAs(count: number, each: number): number {
  return Math.ceil(count / each);
}

/**
 * How many of a thing one square stands for, so that no stack of `stacks` is taller than `rows` squares: one while
 * they fit, and the fewest that make them fit past that. EACH STACK IS ITS KINDS' COUNTS, each rounded up on its own
 * (`drawnAs`), so a single critical one is never lost in a square of the others. Without it a busy
 * account's chart is a column of hundreds of squares, several screens tall: EVERY CHART PASSES ITS OWN ROOM HERE, so it is never taller than the design drew it, and says
 * what a square stands for.
 */
export function perSquare(stacks: number[][], rows: number): number {
  const tallestAt = (each: number) => Math.max(0, ...stacks.map((kinds) => kinds.reduce((sum, n) => sum + drawnAs(n, each), 0)));
  let each = 1;
  while (tallestAt(each) > rows) each += 1;
  return each;
}
