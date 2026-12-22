import type { CSSProperties } from "react";
import type { Timeline } from "../api/types";
import { ChartDates, middle } from "../chart/Dates";
import { SQUARE_GAP } from "../chart/grid";
import { t } from "../i18n";
import { dayOf, ofThem, toThem } from "../i18n/numbers";
import { attentionOf, attentionSaid, changeColumns, changesPerSquare, changeSquareSize, dayBefore, drawnChanges, STACK, tallestStack, type ChangeColumn } from "./days";

/** The least room the chart keeps above its line, however short its stacks. */
export const ROOM_LEAST = 72;

function Chart({ cols: counted, each, plain, attention }: { cols: ChangeColumn[]; each: number; plain: number; attention: number }) {
  // DRAWN AT ONE SQUARE FOR `each` CHANGES (`changesPerSquare`), said under the figure; the label counts every change
  const cols = drawnChanges(counted, each);
  const tall = tallestStack(cols);
  const size = changeSquareSize(tall);
  const measures = { "--most": `${size}px`, "--n": cols.length } as CSSProperties;
  return (
    <figure className="chart" role="img" style={measures} aria-label={t("repolog.chart.label", { plain, attention })}>
      <div className="chart-up" style={{ height: Math.max(ROOM_LEAST, tall * (size + SQUARE_GAP) + SQUARE_GAP) }}>
        {cols.flatMap((col, column) => {
          let row = 0;
          return STACK.flatMap((mark) => Array.from({ length: col.marks[mark] }, () => {
            const at = row++;
            return <i key={`${column}-${at}`} className={`sq ${mark === "attention" ? "critical" : "fixed"}`}
                      style={{ left: middle(column, cols.length), "--row": at } as CSSProperties} />;
          }));
        })}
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
 * The repository log's stage: how many changes the period holds, how many releases went out, how many changes want a
 * look and why, and a square a change on its day, the ones that want a look in orange and nearest the line. A day the
 * diary does not hold draws no tick: it is not a day with no change.
 */
export function LogStage({ whole }: { whole: Timeline }) {
  const dots = whole.dots;
  const window = whole.window;
  // NOTHING TO DRAW: the server answers no dots and no window whenever it says a state that is not `ok`.
  if (dots === null || window === null) {
    return <section className="stage unread" aria-label={t("repolog.label")}><p role="status">{t(`repolog.state.${whole.state === "ok" ? "unreadable" : whole.state}`)}</p></section>;
  }
  const marked = attentionOf(dots);
  const said = attentionSaid(dots);
  const since = whole.history?.since ?? null;
  const from = dayBefore(window.to, window.days);
  const releases = (whole.releases ?? []).filter((one) => one.day >= from && one.day <= window.to).length;
  const cols = changeColumns(dots, window.to, window.days, since === null ? null : since.slice(0, 10));
  const each = changesPerSquare(cols);
  const why = [marked.rules > 0 ? t("repolog.key.rules", { n: ofThem(marked.rules) }) : "",
               marked.critical > 0 ? t("repolog.key.critical", { n: ofThem(marked.critical) }) : ""].filter((words) => words !== "").join(", ");
  return (
    <section className="stage" aria-label={t("repolog.label")}>
      <div className="stage-lead">
        <div className="stage-label">{t("repolog.label")}</div>
        <div className="stage-figure">{dots.length}</div>
        <div className="stage-lines">
          {dots.length === 0 ? <p>{t("repolog.empty", { days: window.days })}</p> : (
            <>
              {releases > 0 && <p>{t("repolog.releases", { n: releases })}</p>}
              {marked.attention > 0 && <p>{t("repolog.attention", { n: toThem(marked.attention) })}</p>}
              <p>{each === 1 ? t("repolog.note") : t("repolog.note.each", { n: each })}</p>
            </>
          )}
          {whole.history?.reading === true ? <p>{t("repolog.reading")}</p>
            : since !== null && since.slice(0, 10) > from && <p>{t("repolog.since", { date: dayOf(since.slice(0, 10)) })}</p>}
        </div>
      </div>
      <div className="stage-side">
        <div className="stage-key">
          <span><i className="mark fixed" />{t("repolog.key.plain", { n: dots.length - marked.attention })}</span>
          {said && <span><i className="mark critical" />{t("repolog.key.attention", { n: marked.attention })}{why !== "" && `: ${why}`}</span>}
        </div>
        <Chart cols={cols} each={each} plain={dots.length - marked.attention} attention={marked.attention} />
      </div>
    </section>
  );
}
