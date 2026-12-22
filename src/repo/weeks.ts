import type { DiaryMeasure } from "../api/types";

/** One bar of a thirteen-week chart: the week's first day and its height in the chart's own unit; `null` where the
 *  server gave the week no share (before the diary's record, or over nothing), which is no bar and not a bar of zero. */
export interface WeekBar {
  week: string;
  value: number | null;
}

/** A measure's weeks as whole percents, oldest first. */
export function percentBars(measure: DiaryMeasure): WeekBar[] {
  return measure.weeks.map((week) => ({
    week: week.week_start,
    value: week.share === null || week.share.whole === 0 ? null : Math.round((week.share.part / week.share.whole) * 100),
  }));
}

/** How many changes each week's share was counted over: the changes people made that week, as the fix share counts
 *  them. A week with no share is no bar. */
export function countBars(measure: DiaryMeasure): WeekBar[] {
  return measure.weeks.map((week) => ({ week: week.week_start, value: week.share === null ? null : week.share.whole }));
}

/** The newest week that has a bar, and the oldest: what the chart writes beside its ends. */
export function endsOf(bars: WeekBar[]): { first: WeekBar | null; last: WeekBar | null } {
  const drawn = bars.filter((bar) => bar.value !== null);
  return { first: drawn[0] ?? null, last: drawn[drawn.length - 1] ?? null };
}
