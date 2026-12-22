import type { CSSProperties } from "react";
import type { Dashboard } from "../api/types";
import { ChartDates, middle as middleOf } from "../chart/Dates";
import { t } from "../i18n";
import { duration, ofThem, percent as written } from "../i18n/numbers";
import { columns, drawnFindings, findingsPerSquare, percent, SQUARE_GAP, squares, squareSize, tallest, type Column } from "./days";
import { classes } from "./words";

/** The words under the big figure that say which way the share moved against the window before. */
function moved(board: Dashboard): string {
  const now = percent(board.fixed_before_merge);
  const before = percent(board.fixed_before_merge_previous);
  if (now === null || before === null) return t("stage.delta.none", { days: board.days });
  if (now === before) return t("stage.delta.same", { days: board.days });
  return t(now > before ? "stage.delta.up" : "stage.delta.down", { days: board.days, points: Math.abs(now - before) });
}

/** The room between the axis and the first square of a stack, over it and under it: the stylesheet's own two offsets
 *  (`.chart-up .sq`, `.chart-down .sq`). */
export const FLOOR = { up: 4, down: 10 } as const;

function Chart({ cols: counted_, each }: { cols: Column[]; each: number }) {
  // DRAWN AT ONE SQUARE FOR `each` FINDINGS (`findingsPerSquare`), said under the figure; the label counts every finding
  const cols = drawnFindings(counted_, each);
  const tall = tallest(cols);
  const size = squareSize(tall);
  const pitch = size + SQUARE_GAP;
  /** What the stylesheet sizes a square from: the most its stacks leave it (`--most`) and how many columns share the
   *  chart's width (`--n`). The stylesheet takes the smaller, so a narrow screen shrinks a square before two touch. */
  const measures = { "--most": `${size}px`, "--n": cols.length } as CSSProperties;
  const placed = (left: string, row: number) => ({ left, "--row": row }) as CSSProperties;
  const middle = (column: number) => middleOf(column, cols.length);
  const drawn = squares(cols);
  const fixed = counted_.reduce((sum, col) => sum + col.fixed, 0);
  const critical = counted_.reduce((sum, col) => sum + col.critical, 0);
  const same = counted_.reduce((sum, col) => sum + col.same, 0);
  return (
    <figure className="chart" role="img" style={measures}
            aria-label={t("chart.label", { fixed, same, critical })}>
      {/* THE CHART IS AS TALL AS ITS TALLEST STACKS, and a side with nothing on it keeps one square's room: the stage
          hugs what it draws, and a quiet month is not a band of empty green */}
      <div className="chart-up" style={{ height: Math.max(1, tall.up) * pitch + FLOOR.up }}>
        {drawn.filter((one) => one.side === "up").map((one) => (
          <i key={`${one.column}-${one.row}`} className={`sq ${one.kind}`}
             style={placed(middle(one.column), one.row)} />
        ))}
      </div>
      <div className="chart-axis" />
      <div className="chart-down" style={{ height: Math.max(1, tall.down) * pitch + FLOOR.down }}>
        {cols.map((col, at) => (col.onRecord
          ? <i key={`tick-${col.from}`} className="tick" style={{ left: middle(at) }} />
          : <i key={`off-${col.from}`} className="tick off" data-off-record="" style={{ left: middle(at) }} />))}
        {drawn.filter((one) => one.side === "down").map((one) => (
          <i key={`${one.column}-${one.row}`} className={`sq ${one.kind}`}
             style={placed(middle(one.column), one.row)} />
        ))}
      </div>
      <ChartDates cols={cols} />
    </figure>
  );
}

/**
 * The home page's stage: the one figure, what it was counted over and which way it moved, three small figures, and a
 * square a finding by the day it was posted. A figure the server could not count is not drawn as a zero.
 */
export function Stage({ board }: { board: Dashboard }) {
  const share = board.fixed_before_merge;
  const rate = percent(share);
  const reviewed = board.pull_requests_reviewed;
  const found = board.findings_on_prs;
  const took = board.time_to_fix;
  const long = took === null || took.median_s === null ? null : duration(took.median_s);
  const cols = board.by_day === null || board.by_day === undefined ? null : columns(board.by_day);
  const each = cols === null ? 1 : findingsPerSquare(cols);
  const sameN = share === null ? 0 : share.denominator - share.numerator - (board.critical_merged_unchanged ?? 0);
  if (board.scope.state === "unreadable") {
    return <section className="stage unread" aria-label={t("stage.label")}><p role="status">{t("stage.unread")}</p></section>;
  }
  return (
    <section className="stage" aria-label={t("stage.label")}>
      <div className="stage-lead">
        <div className="stage-label">{t("stage.label")}</div>
        <div className="stage-figure">
          {/* THE SIGN STANDS WHERE THE LANGUAGE PUTS IT: before the figure in Turkish, after it in the others */}
          {rate === null ? "—" : written(rate).startsWith("%") ? <><small>%</small>{rate}</> : <>{rate}<small>%</small></>}
        </div>
        <div className="stage-lines">
          <p>{share === null ? t("stage.none") : t("stage.cap", { judged: share.denominator, fixed: ofThem(share.numerator) })}</p>
          {share !== null && <p>{moved(board)}</p>}
          {cols !== null && <p>{each === 1 ? t("stage.note") : t("stage.note.each", { n: each })}</p>}
        </div>
      </div>
      <div className="stage-side">
        <dl className="stage-stats">
          <div>
            <dt>{t("stage.prs")}</dt>
            <dd><strong>{reviewed === null ? "—" : reviewed.current}</strong>
              {reviewed !== null && reviewed.previous !== null
                && <span>{t("stage.before", { days: board.days, n: reviewed.previous })}</span>}</dd>
          </div>
          <div>
            <dt>{t("stage.findings")}</dt>
            <dd><strong>{found === null ? "—" : found.current}</strong>
              {board.by_class !== null && <span>{classes(board.by_class)}</span>}</dd>
          </div>
          <div>
            <dt>{t("stage.time")}</dt>
            <dd><strong>{long === null ? "—" : t(`duration.${long.unit}`, { n: long.n })}</strong>
              {took !== null && <span>{t(long === null ? "stage.time.few" : "stage.time.note", { n: took.measured })}</span>}</dd>
          </div>
        </dl>
        {share !== null && (
          <div className="stage-key">
            <span><i className="mark fixed" />{t("key.fixed", { n: share.numerator })}</span>
            <span><i className="mark same" />{t("key.same", { n: sameN })}</span>
            <span><i className="mark critical" />{t("key.critical", { n: board.critical_merged_unchanged ?? 0 })}</span>
          </div>
        )}
        {cols !== null && <Chart cols={cols} each={each} />}
      </div>
    </section>
  );
}
