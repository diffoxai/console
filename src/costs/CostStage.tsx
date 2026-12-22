import type { CSSProperties } from "react";
import type { CostKind, Costs, CostSum } from "../api/types";
import { ChartDates, middle } from "../chart/Dates";
import { t } from "../i18n";
import { dayOf, percent } from "../i18n/numbers";
import { barsOf, columnTotal, costColumns, KINDS, scaleOf, type CostColumn } from "./chart";
import { dollars, eachOf, figureParts, stepDollars, sumOf } from "./money";

/** The room the bars rise in, in pixels. */
export const ROOM = 132;

/** A kind's jobs as the stage's first line counts them: "96 PR incelemesi". */
function jobsOf(kind: CostKind, n: number): string {
  return t(`costs.jobs.${kind}`, { n });
}

/** A column's bars (`barsOf`), each kind on the one under it, with the page's surface between them. */
function Bars({ col, top }: { col: CostColumn; top: number }) {
  return (
    <>
      {barsOf(col, top, ROOM).map((bar) => (
        <i key={bar.kind} className={`cost-bar ${bar.kind}`} style={{ bottom: bar.bottom, height: bar.height }} />
      ))}
    </>
  );
}

function Chart({ cols }: { cols: CostColumn[] }) {
  const most = Math.max(0, ...cols.map(columnTotal));
  const { step, top } = scaleOf(most);
  // A CHART OF NOTHING DRAWS NO SCALE: a line at one cent would put a figure on a chart nothing was drawn on
  const lines = most > 0 ? Array.from({ length: Math.round(top / step) }, (_, at) => Number(((at + 1) * step).toPrecision(12))) : [];
  const week = cols.some((col) => col.from !== col.to);
  return (
    <figure className="chart cost-chart" role="img" style={{ "--n": cols.length } as CSSProperties}
            aria-label={t(week ? "costs.chart.label.week" : "costs.chart.label", { n: cols.length, most: dollars(most) })}>
      <div className="cost-up" style={{ height: ROOM }}>
        {lines.map((at) => (
          <div key={at} className="cost-line" style={{ bottom: (at / top) * ROOM }} aria-hidden="true">
            <span>{stepDollars(at)}</span>
          </div>
        ))}
        {cols.map((col, at) => (
          <div key={col.from} className="cost-col" style={{ left: middle(at, cols.length) }}>
            <Bars col={col} top={top} />
          </div>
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

/** The figure, with the currency's sign and the cents set smaller than the dollars, as the stage writes a large sum. */
function Figure({ sum }: { sum: CostSum }) {
  if (sum.usd === null) return <div className="stage-figure cost-figure"><span className="cost-sum">—</span></div>;
  return (
    <div className="stage-figure cost-figure">
      {sum.at_least && <span className="cost-least">{t("costs.figure.atLeast")} </span>}
      <span className="cost-sum">
        {figureParts(sum.usd).map((one, at) => (one.small ? <small key={at}>{one.part}</small> : <span key={at}>{one.part}</span>))}
      </span>
    </div>
  );
}

/** How the period stands against the one before: "%12 daha az", "%8 daha fazla", "aynı". */
function against(now: number, before: number): string {
  if (before <= 0) return now > 0 ? t("costs.before.fromNothing") : t("costs.before.same");
  const change = Math.round(((now - before) / before) * 100);
  if (change === 0) return t("costs.before.same");
  return t(change < 0 ? "costs.before.less" : "costs.before.more", { share: percent(Math.abs(change)) });
}

/**
 * The cost screen's stage: what the period's work cost on the account's own key, how many jobs that was, three small
 * figures, and the period's days as bars on a scale of dollars. A DAY BEFORE THE ACCOUNT'S WORK FIRST RAN ON ITS KEY IS NOT
 * DRAWN AS A DAY OF NOTHING: its column is off the record, as on every other chart of days.
 */
export function CostStage({ costs }: { costs: Costs }) {
  const total = costs.total;
  const kinds = costs.kinds;
  const days = costs.by_day;
  const products = costs.products;
  if (total === null || kinds === null || days === null || products === null) {
    return <section className="stage unread" aria-label={t("costs.stage.label")}><p role="status">{t("costs.state.unreadable")}</p></section>;
  }
  const cols = costColumns(days);
  const onKey = days.filter((day) => KINDS.some((kind) => day[kind] !== null)).length;
  const counted = KINDS.filter((kind) => kinds[kind].n > 0 || kind !== "summaries");
  const reviews = kinds.reviews;
  const ultra = products.ultra;
  const first = costs.on_key_since?.slice(0, 10) ?? null;
  const since = costs.since;
  const week = cols.some((col) => col.from !== col.to);
  return (
    <section className="stage" aria-label={t("costs.stage.label")}>
      <div className="stage-lead cost-lead">
        <div className="stage-label">{t("costs.stage.label")}</div>
        <Figure sum={total} />
        <div className="stage-lines">
          {total.n === 0
            ? <p>{first === null ? t("costs.noKey") : t("costs.empty", { days: costs.days })}</p>
            : <p>{t("costs.jobs", { n: total.n, list: counted.map((kind) => jobsOf(kind, kinds[kind].n)).join(", ") })}</p>}
          {total.n > 0 && onKey > 0 && total.usd !== null && <p>{t("costs.perDay", { usd: dollars(total.usd / onKey) })}</p>}
          {first !== null && since !== null && first > since && <p>{t("costs.since", { date: dayOf(first) })}</p>}
          {total.at_least && <p>{t("costs.atLeast.note")}</p>}
          {total.n > 0 && <p>{t(week ? "costs.note.week" : "costs.note.day")}</p>}
        </div>
      </div>
      <div className="stage-side">
        <dl className="stage-stats">
          <div>
            <dt>{t("costs.stat.perReview")}</dt>
            <dd><strong>{sumOf({ ...reviews, usd: eachOf(reviews) })}</strong>
              <span>{t("costs.stat.reviews", { n: reviews.n })}</span></dd>
          </div>
          <div>
            <dt>{t("costs.product.ultra")}</dt>
            <dd><strong>{ultra.n === 0 ? "—" : sumOf(ultra)}</strong>
              <span>{ultra.n === 0 ? t("costs.stat.ultra.none") : t("costs.stat.ultra", { n: ultra.n })}</span></dd>
          </div>
          <div>
            <dt>{t("costs.stat.before", { days: costs.days })}</dt>
            <dd><strong>{costs.before === null ? "—" : sumOf(costs.before)}</strong>
              {costs.before !== null && costs.before.usd !== null && total.usd !== null
                ? <span>{against(total.usd, costs.before.usd)}</span>
                : costs.before === null && first !== null && <span>{t("costs.stat.before.none")}</span>}</dd>
          </div>
        </dl>
        <div className="stage-key">
          {counted.map((kind) => (
            <span key={kind}><i className={`mark cost-mark ${kind}`} />{t(`costs.key.${kind}`, { usd: sumOf(kinds[kind]) })}</span>
          ))}
        </div>
        <Chart cols={cols} />
      </div>
    </section>
  );
}
