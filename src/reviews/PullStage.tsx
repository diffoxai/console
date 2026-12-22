import type { CSSProperties } from "react";
import type { PullEnding, PullSummary } from "../api/types";
import { ChartDates, middle } from "../chart/Dates";
import { SQUARE_GAP } from "../chart/grid";
import { t } from "../i18n";
import { duration, ofThem } from "../i18n/numbers";
import { byEnding, daysBetween, drawnColumns, KIND, pullColumns, pullSquares, pullSquareSize, pullsPerSquare, STACK, tallestStack, type PullColumn } from "./days";

/** The endings the key always names, in the order it names them, and the rare ones it names only when there is one. */
export const KEY_ALWAYS: readonly PullEnding[] = ["clean", "fixed", "unchanged", "critical", "open"];
export const KEY_RARE: readonly PullEnding[] = ["closed", "not_run", "unread"];
/** The least room the chart keeps above its line, however short its stacks. */
export const ROOM_LEAST = 72;

function Chart({ cols: counted_, each }: { cols: PullColumn[]; each: number }) {
  // DRAWN AT ONE SQUARE FOR `each` PULL REQUESTS (`pullsPerSquare`), and said so under the figure; the label still
  // counts every pull request, by its kind
  const cols = drawnColumns(counted_, each);
  const tall = tallestStack(cols);
  const size = pullSquareSize(tall);
  const measures = { "--most": `${size}px`, "--n": cols.length } as CSSProperties;
  const drawn = pullSquares(cols);
  const counted = Object.fromEntries(STACK.map((kind) => [kind, counted_.reduce((sum, col) => sum + col.kinds[kind], 0)]));
  return (
    <figure className="chart" role="img" style={measures} aria-label={t("pulls.chart.label", counted)}>
      <div className="chart-up" style={{ height: Math.max(ROOM_LEAST, tall * (size + SQUARE_GAP) + SQUARE_GAP) }}>
        {drawn.map((one) => (
          <i key={`${one.column}-${one.row}`} className={`sq ${one.kind}`}
             style={{ left: middle(one.column, cols.length), "--row": one.row } as CSSProperties} />
        ))}
      </div>
      <div className="chart-axis" />
      <div className="chart-down ticks">
        {cols.map((col, at) => (col.onRecord
          ? <i key={col.from} className="tick" style={{ left: middle(at, cols.length) }} />
          : <i key={col.from} className="tick off" data-off-record="" style={{ left: middle(at, cols.length) }} />))}
      </div>
      <ChartDates cols={cols} />
    </figure>
  );
}

/**
 * The reviews screen's stage: how many pull requests were reviewed, how they ended, three small figures, and a square a
 * pull request on the day of its newest review. A figure the server could not count is not drawn as a zero.
 */
export function PullStage({ summary }: { summary: PullSummary }) {
  const days = summary.by_day;
  if (summary.scope.state === "unreadable" || days === null) {
    return <section className="stage unread" aria-label={t("pulls.label")}><p role="status">{t("stage.unread")}</p></section>;
  }
  const by = byEnding(days);
  const reviewed = summary.pull_requests_reviewed;
  const unchanged = by.unchanged + by.critical;
  const also = [by.critical > 0 ? t("pulls.critical", { n: ofThem(by.critical) }) : "",
                by.open > 0 ? t("pulls.open", { n: ofThem(by.open) }) : ""].filter((words) => words !== "").join(", ");
  const merge = summary.first_review_to_merge;
  const mergeLong = merge === null || merge.median_s === null ? null : duration(merge.median_s);
  const fix = summary.time_to_fix;
  const fixLong = fix === null || fix.median_s === null ? null : duration(fix.median_s);
  const open = summary.open;
  const today = days[days.length - 1]?.day;
  const openFor = open === null || open.oldest_first_review_at === null || today === undefined
    ? null : daysBetween(open.oldest_first_review_at, today);
  const none = reviewed !== null && reviewed.current === 0;
  const cols = pullColumns(days);
  const each = pullsPerSquare(cols);
  return (
    <section className="stage" aria-label={t("pulls.label")}>
      <div className="stage-lead">
        <div className="stage-label">{t("pulls.label")}</div>
        <div className="stage-figure">{reviewed === null ? "—" : reviewed.current}</div>
        <div className="stage-lines">
          {none ? <p>{t("pulls.empty", { days: summary.days })}</p> : (
            <>
              <p>{unchanged > 0 ? t("pulls.unchanged", { n: ofThem(unchanged) }) : t("pulls.unchanged.none")}</p>
              {also !== "" && <p>{also}</p>}
            </>
          )}
          {reviewed !== null && reviewed.previous !== null
            && <p>{t("stage.before", { days: summary.days, n: reviewed.previous })}</p>}
          {!none && <p>{each === 1 ? t("pulls.note") : t("pulls.note.each", { n: each })}</p>}
        </div>
      </div>
      <div className="stage-side">
        <dl className="stage-stats">
          <div>
            <dt>{t("pulls.toMerge")}</dt>
            <dd><strong>{mergeLong === null ? "—" : t(`duration.${mergeLong.unit}`, { n: mergeLong.n })}</strong>
              {merge !== null && <span>{t(mergeLong === null ? "pulls.toMerge.few" : "pulls.toMerge.note", { n: merge.measured })}</span>}</dd>
          </div>
          <div>
            <dt>{t("pulls.stillOpen")}</dt>
            <dd><strong>{open === null ? "—" : open.count}</strong>
              {openFor !== null && <span>{openFor > 0 ? t("pulls.stillOpen.since", { n: openFor }) : t("pulls.stillOpen.today")}</span>}</dd>
          </div>
          <div>
            <dt>{t("stage.time")}</dt>
            <dd><strong>{fixLong === null ? "—" : t(`duration.${fixLong.unit}`, { n: fixLong.n })}</strong>
              {fix !== null && <span>{t(fixLong === null ? "stage.time.few" : "stage.time.note", { n: fix.measured })}</span>}</dd>
          </div>
        </dl>
        <div className="stage-key">
          {KEY_ALWAYS.map((ending) => (
            <span key={ending}><i className={`mark ${KIND[ending]}`} />{t(`pulls.key.${ending}`, { n: by[ending] })}</span>
          ))}
          {KEY_RARE.some((ending) => by[ending] > 0) && (
            <span title={KEY_RARE.filter((ending) => by[ending] > 0).map((ending) => t(`pulls.key.${ending}`, { n: by[ending] })).join(", ")}>
              <i className={`mark ${KIND.closed}`} />{t("pulls.key.rest", { n: KEY_RARE.reduce((n, ending) => n + by[ending], 0) })}
            </span>
          )}
        </div>
        <Chart cols={cols} each={each} />
      </div>
    </section>
  );
}
