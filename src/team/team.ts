import type { DiaryPerson } from "../api/types";
import { t } from "../i18n";
import { cellsOf } from "../repos/figures";
import type { ChartLane } from "../repo/LaneChart";

/** The team screen's address, and a person's own page's, over a period. */
export function teamAddress(installationId: number, days: number): string {
  return `/a/${installationId}/team?days=${days}`;
}
export function personAddress(installationId: number, login: string, days: number): string {
  return `/a/${installationId}/team/${encodeURIComponent(login)}?days=${days}`;
}

/** Accounts in the alphabet's order, whoever made the most: this is a team, not a table of results. Letters without
 *  their case, and a number in a name by its value (`dev-2` before `dev-10`). One that names nobody stands last. */
export function byName<T extends { login: string | null }>(accounts: T[]): T[] {
  return [...accounts].sort((a, b) => (a.login === null ? 1 : b.login === null ? -1 : a.login.localeCompare(b.login, "en", { sensitivity: "base", numeric: true })));
}

/** The hour an evening starts at, and the rows of the week's grid that are the weekend (Monday is the first row). */
export const LATE_FROM = 20;
export const WEEKEND = [5, 6];

/** How many of the grid's changes merged in the evening (from `LATE_FROM`) and how many at the weekend. One late on a
 *  Saturday is in both, so the two do not add up to anything. */
export function offHours(grid: number[][]): { late: number; weekend: number } {
  const sum = (counts: number[]) => counts.reduce((n, one) => n + one, 0);
  return {
    late: sum(grid.map((day) => sum(day.slice(LATE_FROM)))),
    weekend: sum(WEEKEND.map((day) => sum(grid[day] ?? []))),
  };
}

/** A change's day in the account's working zone, read off its instant and the zone's offset: never off the browser's clock. */
export function localDay(at: string, offsetMinutes: number): string {
  return new Date(Date.parse(at) + offsetMinutes * 60_000).toISOString().slice(0, 10);
}

/** The most lanes a person's chart draws: as many as a repository's own chart draws. A person in more repositories than
 *  that keeps a lane for each of the busiest and one for all the others together, so the stage of a person in twelve
 *  repositories is as tall as the stage of a person in three (a lane a repository grew it by a lane's room each). */
export const PERSON_LANES = 3;

type PersonRepository = NonNullable<DiaryPerson["person"]>["repositories"][number];

/** The days of several repositories as one: a day is the sum of what the diary holds of it, and `null` only where it
 *  holds that day of none of them, as a week of one repository holds what the diary holds of its days (`cellsOf`). */
function together(repositories: PersonRepository[], days: string[]): (number | null)[] {
  return days.map((_day, at) => {
    const held = repositories.map((one) => one.by_day[at] ?? null).filter((n): n is number => n !== null);
    return held.length === 0 ? null : held.reduce((sum, n) => sum + n, 0);
  });
}

/** A person's changes as the lanes their page draws, on the chart's own columns: a lane a repository, the busiest first,
 *  named by the repository's own name (an account is one owner's, and the page's head names each whole). Past
 *  `PERSON_LANES` the last lane is every other repository's. A column the diary holds no day of is off the record: it
 *  draws no tick, and is not a column with no change. */
export function personLanes(person: NonNullable<DiaryPerson["person"]>, days: string[]): ChartLane[] {
  const busiest = [...person.repositories].sort((a, b) => b.changes - a.changes);
  const own = busiest.length > PERSON_LANES ? busiest.slice(0, PERSON_LANES - 1) : busiest;
  const others = busiest.slice(own.length);
  const lane = (key: string, name: string, whole: string, total: number, byDay: (number | null)[]): ChartLane => ({
    key, name, whole, total,
    cols: cellsOf(days, byDay).map((cell) => ({ from: cell.from, to: cell.to, attention: 0, plain: cell.changes ?? 0, onRecord: cell.changes !== null })),
  });
  const lanes = own.map((one) => {
    const named = one.repository.full_name;
    return lane(String(one.repository.repository_id), named.split("/").pop() ?? named, named, one.changes, one.by_day);
  });
  if (others.length === 0) return lanes;
  return [...lanes, lane("others", t("person.lane.others", { n: others.length }), others.map((one) => one.repository.full_name).join(", "),
                         others.reduce((sum, one) => sum + one.changes, 0), together(others, days))];
}
