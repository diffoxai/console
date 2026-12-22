import type { CSSProperties } from "react";
import { t } from "../i18n";
import { dayOf } from "../i18n/numbers";

/** Where a column's middle is across the chart, as a share of its width. */
export function middle(column: number, columns: number): string {
  return `${((column + 0.5) / columns) * 100}%`;
}

/** The dates written under a chart: the first column's, one about every quarter of the way, and the last as "today". */
export function dates(cols: { from: string }[]): { at: number; words: string }[] {
  const last = cols.length - 1;
  const step = Math.max(1, Math.round(cols.length / 4));
  const marks = cols.map((col, at) => ({ at, words: dayOf(col.from) })).filter(({ at }) => at % step === 0 && last - at >= step / 2);
  return [...marks, { at: last, words: t("chart.today") }];
}

/** The row of dates under a chart of days. Words for the eye: the chart's own label says the period. */
export function ChartDates({ cols }: { cols: { from: string }[] }) {
  return (
    <div className="chart-dates" aria-hidden="true">
      {dates(cols).map(({ at, words }) => {
        const edge = at === 0 ? "first" : at === cols.length - 1 ? "last" : undefined;
        const placed: CSSProperties | undefined = edge === undefined ? { left: middle(at, cols.length) } : undefined;
        return <span key={at} className={edge} style={placed}>{words}</span>;
      })}
    </div>
  );
}
