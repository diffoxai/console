import type { CSSProperties } from "react";
import type { DiaryRepositories } from "../api/types";
import { ChartDates } from "../chart/Dates";
import { t } from "../i18n";
import { dayOf, ofThem } from "../i18n/numbers";
import { cellsOf, STAGE_ROWS, stepsOf, strengthOf, type HeatCell } from "./figures";

/** The words under the figure that say how the period's changes stand against the period before. */
export function moved(days: number, now: number, before: number | null): string {
  if (before === null) return t("repos.delta.none", { days });
  if (now === before) return t("repos.delta.same", { days });
  return t(now > before ? "repos.delta.up" : "repos.delta.down", { days, n: Math.abs(now - before) });
}

/** A repository's name where room is short: whole to a pointer and to a reader of the page's text, and on a narrow
 *  screen without its owner, which every repository of one account shares. */
export function RepositoryName({ name }: { name: string }) {
  const cut = name.indexOf("/") + 1;
  return <span className="mono" title={name}><span className="repo-owner">{name.slice(0, cut)}</span>{name.slice(cut)}</span>;
}

/** What a cell says to a pointer and to a reader of the page's text: its day, or its week, and what it holds. */
function said(name: string, cell: HeatCell): string {
  const when = cell.from === cell.to ? dayOf(cell.from) : `${dayOf(cell.from)} – ${dayOf(cell.to)}`;
  return cell.changes === null ? t("repos.cell.off", { name, when }) : t("repos.cell", { name, when, n: cell.changes });
}

/**
 * The repositories screen's stage: how many changes merged in the period, in every repository in sight, and a row of
 * days a repository, a square a day (a week, past a month), stronger the more merged in it. THE STRENGTHS ARE READ OFF
 * THE BUSIEST SQUARE DRAWN, so two periods are not compared by eye. A day the diary does not hold of a repository draws
 * no square: it is not a day with no change. The stage draws the busiest repositories; the table under it lists all.
 */
export function ReposStage({ whole }: { whole: DiaryRepositories }) {
  const rows = whole.repositories;
  const days = whole.days;
  const total = whole.total;
  const window = whole.window;
  // NOTHING TO DRAW: the server answers none of these whenever it says a state that is not `ok`.
  if (rows === null || days === null || total === null || window === null) {
    return <section className="stage unread" aria-label={t("repos.stage.label")}><p role="status">{t(`repos.state.${whole.state === "ok" ? "unreadable" : whole.state}`)}</p></section>;
  }
  // A ROW OF DAYS IS DRAWN FOR A REPOSITORY THAT HAS A CHANGE IN THE PERIOD: one with none would be an empty line, and the
  // table under the stage says it by name.
  const active = rows.filter((row) => row.records.current > 0);
  const drawn = active.slice(0, STAGE_ROWS).map((row) => ({ row, cells: cellsOf(days, row.by_day) }));
  const steps = stepsOf(Math.max(0, ...drawn.flatMap((one) => one.cells.map((cell) => cell.changes ?? 0))));
  const columns = drawn[0]?.cells ?? [];
  const weekly = columns.some((cell) => cell.from !== cell.to);
  const offered = whole.repositories_offered.length;
  const shipped = rows.filter((row) => row.releases.count > 0);
  const releases = shipped.reduce((n, row) => n + row.releases.count, 0);
  return (
    <section className="stage" aria-label={t("repos.stage.label")}>
      <div className="stage-lead">
        <div className="stage-label">{t("repos.stage.figure")}</div>
        <div className="stage-figure">{total.records.current}</div>
        <div className="stage-lines">
          <p>{moved(window.days, total.records.current, total.records.previous)}</p>
          {total.automatic > 0 && <p>{t("repos.automatic", { n: ofThem(total.automatic) })}</p>}
          <p>{t("repos.note")}</p>
          {whole.rows?.cut === true && <p>{t("repos.cut", { n: whole.rows.read })}</p>}
        </div>
      </div>
      <div className="stage-side">
        <dl className="stage-stats">
          <div>
            <dt>{t("repos.stat.repositories")}</dt>
            <dd><strong>{offered}</strong>
              <span>{active.length === offered ? t("repos.stat.active.all") : t("repos.stat.active", { n: active.length })}</span></dd>
          </div>
          <div>
            <dt>{t("repos.stat.accounts")}</dt>
            <dd><strong>{t("repos.stat.people", { n: total.accounts })}</strong></dd>
          </div>
          <div>
            <dt>{t("repos.stat.releases")}</dt>
            <dd><strong>{releases}</strong>
              {shipped.length === 1 && <span className="mono">{shipped[0]?.repository.full_name}</span>}
              {shipped.length > 1 && <span>{t("repos.stat.shipped", { n: shipped.length })}</span>}</dd>
          </div>
        </dl>
        {drawn.length === 0 ? <p className="stage-empty">{t("repos.empty", { days: window.days })}</p> : (
          <>
            <div className="stage-key">
              <span>{t(weekly ? "repos.key.week" : "repos.key.day")}</span>
              <span className="heat-key" aria-hidden="true">
                {t("repos.key.few")}{[0, 1, 2, 3, 4].map((level) => <i key={level} className={`heat h${level}`} />)}{t("repos.key.many")}
              </span>
            </div>
            <figure className="heat-rows" role="img" style={{ "--n": columns.length } as CSSProperties}
                    aria-label={t("repos.chart.label", { days: window.days, n: drawn.length })}>
              {drawn.map(({ row, cells }) => (
                <div key={row.repository.repository_id} className="heat-row">
                  <span className="heat-name"><RepositoryName name={row.repository.full_name} /><span>{row.records.current}</span></span>
                  {cells.map((cell) => (cell.changes === null
                    ? <i key={cell.from} className="heat off" data-off-record="" title={said(row.repository.full_name, cell)} />
                    : <i key={cell.from} className={`heat h${strengthOf(cell.changes, steps)}`} title={said(row.repository.full_name, cell)} />))}
                </div>
              ))}
              <div className="heat-row dates"><span /><div className="heat-dates"><ChartDates cols={columns} /></div></div>
            </figure>
            {active.length > drawn.length && <p className="stage-more">{t("repos.more", { n: active.length - drawn.length })}</p>}
          </>
        )}
      </div>
    </section>
  );
}
