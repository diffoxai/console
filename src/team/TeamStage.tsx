import type { CSSProperties } from "react";
import type { DiaryPeople } from "../api/types";
import { ChartDates } from "../chart/Dates";
import { t } from "../i18n";
import { dayOf, ofThem } from "../i18n/numbers";
import { cellsOf, percentOf, stepsOf, strengthOf, type HeatCell } from "../repos/figures";
import { byName } from "./team";

type People = NonNullable<DiaryPeople["people"]>;

function said(name: string, cell: HeatCell): string {
  const when = cell.from === cell.to ? dayOf(cell.from) : `${dayOf(cell.from)} – ${dayOf(cell.to)}`;
  return t("repos.cell", { name, when, n: cell.changes ?? 0 });
}

/**
 * The team screen's stage: how much of the work the busiest few accounts made (the server's own figure, and only where
 * more accounts than that made any), or else how many people made a change; how many changes people made and how many
 * automatic accounts made; and a row of days a person, a square a day, stronger the more they merged in it. THE ROWS
 * STAND BY NAME, never by who made the most, and are the server's own lanes: the busiest few accounts, and one row the
 * rest are folded into.
 */
export function TeamStage({ people }: { people: People }) {
  const focus = people.concentration ?? null;
  const share = focus === null ? null : percentOf(focus.share);
  const daily = people.daily ?? null;
  // BY NAME; the row the rest are folded into names nobody, and nobody stands last (`byName`)
  const lanes = daily === null ? [] : byName(daily.accounts).map((one) => ({ name: one.rest ? t("team.rest") : one.login ?? t("repo.people.nobody"), cells: cellsOf(daily.days, one.by_day), total: one.by_day.reduce((n, day) => n + day, 0) }));
  const steps = stepsOf(Math.max(0, ...lanes.flatMap((lane) => lane.cells.map((cell) => cell.changes ?? 0))));
  const columns = lanes[0]?.cells ?? [];
  const weekly = columns.some((cell) => cell.from !== cell.to);
  return (
    <section className="stage" aria-label={t("team.stage.label")}>
      <div className="stage-lead">
        {focus !== null && share !== null ? (
          <>
            <div className="stage-label">{t("team.figure.share", { n: focus.accounts })}</div>
            <div className="stage-figure"><small>%</small>{share}</div>
            <div className="stage-lines">
              <p>{t("team.share.over", { whole: focus.share.whole, part: ofThem(focus.share.part) })}</p>
              <p>{t("repos.stat.people", { n: people.accounts.length })}</p>
              <p>{t("team.note")}</p>
            </div>
          </>
        ) : (
          <>
            <div className="stage-label">{t("repos.stat.accounts")}</div>
            <div className="stage-figure">{people.accounts.length}</div>
            <div className="stage-lines"><p>{t("team.people.over", { n: people.over })}</p><p>{t("team.note")}</p></div>
          </>
        )}
      </div>
      <div className="stage-side">
        <dl className="stage-stats">
          <div><dt>{t("repos.col.changes")}</dt><dd><strong>{people.over}</strong><span>{t("team.stat.human")}</span></dd></div>
          <div><dt>{t("team.stat.automatic")}</dt><dd><strong>{people.automatic ?? "—"}</strong></dd></div>
          <div><dt>{t("team.stat.people")}</dt><dd><strong>{people.accounts.length}</strong></dd></div>
        </dl>
        {lanes.length > 0 && (
          <>
            <div className="stage-key">
              <span>{t(weekly ? "team.key.week" : "team.key.day")}</span>
              <span className="heat-key" aria-hidden="true">
                {t("repos.key.few")}{[0, 1, 2, 3, 4].map((level) => <i key={level} className={`heat h${level}`} />)}{t("repos.key.many")}
              </span>
            </div>
            <figure className="heat-rows" role="img" style={{ "--n": columns.length } as CSSProperties} aria-label={t("team.chart.label", { n: lanes.length })}>
              {lanes.map((lane) => (
                <div key={lane.name} className="heat-row">
                  <span className="heat-name"><span className="person-name" title={lane.name}>{lane.name}</span><span>{lane.total}</span></span>
                  {lane.cells.map((cell) => <i key={cell.from} className={`heat h${strengthOf(cell.changes ?? 0, steps)}`} title={said(lane.name, cell)} />)}
                </div>
              ))}
              <div className="heat-row dates"><span /><div className="heat-dates"><ChartDates cols={columns} /></div></div>
            </figure>
          </>
        )}
      </div>
    </section>
  );
}
