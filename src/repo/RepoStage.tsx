import type { DiaryRepositories, RepositoryDiary, Timeline } from "../api/types";
import { middle } from "../chart/Dates";
import { t } from "../i18n";
import { dayOf, ofThem, percent, toThem } from "../i18n/numbers";
import { percentOf } from "../repos/figures";
import { moved } from "../repos/ReposStage";
import { LaneChart } from "./LaneChart";
import { changesPerLaneSquare, LANES, lanesOf, releasesOf, type LaneRow } from "./lanes";

function Lanes({ rows, each, releases }: { rows: LaneRow[]; each: number; releases: { from: string; to: string; tags: string[] }[] }) {
  const attention = rows.reduce((n, row) => n + row.cols.reduce((m, col) => m + col.attention, 0), 0);
  const total = rows.reduce((n, row) => n + row.total, 0);
  const shipped = releases.reduce((n, col) => n + col.tags.length, 0);
  return (
    <LaneChart label={t("repo.chart.label", { plain: total - attention, attention })} each={each}
               lanes={rows.map((row) => ({ key: row.lane, name: t(`repo.lane.${row.lane}`), total: row.total, cols: row.cols }))}
               foot={shipped > 0 && (
                 <div className="lane releases">
                   <span className="lane-name"><span>{t("repo.lane.releases")}</span><span>{shipped}</span></span>
                   <div className="lane-tags">
                     {releases.map((col, at) => col.tags.length > 0 && (
                       <i key={col.from} className="tag-mark" style={{ left: middle(at, releases.length) }}
                          title={`${col.from === col.to ? dayOf(col.from) : `${dayOf(col.from)} – ${dayOf(col.to)}`}, ${col.tags.join(", ")}`} />
                     ))}
                   </div>
                 </div>
               )} />
  );
}

/**
 * The repository screen's stage: how many changes merged in the period and how that stands against the period before,
 * its fix share, the share of its code that came with a test, and who made the changes; and a square a change on its
 * day, in three lanes by the kind of work, the ones that want a look in orange and nearest the line, with a mark on a
 * day a release shipped. THE FIGURES ARE THE REPOSITORY'S OWN ROW of the diary, and the squares the repository log's
 * own dots: `timeline` is `undefined` while that read is on its way or where it failed, and then no lane is drawn.
 */
export function RepoStage({ whole, row, timeline }: { whole: DiaryRepositories; row: RepositoryDiary; timeline: Timeline | undefined }) {
  const days = whole.days ?? [];
  const window = whole.window;
  const dots = timeline?.dots ?? null;
  const rows = dots === null ? null : lanesOf(dots, days);
  const attention = rows === null ? 0 : rows.reduce((n, lane) => n + lane.cols.reduce((m, col) => m + col.attention, 0), 0);
  const each = rows === null ? 1 : changesPerLaneSquare(rows);
  const fix = percentOf(row.fix_share);
  const tested = percentOf(row.test_share);
  return (
    <section className="stage" aria-label={t("repo.stage.label")}>
      <div className="stage-lead">
        <div className="stage-label">{t("repos.stage.figure")}</div>
        <div className="stage-figure">{row.records.current}</div>
        <div className="stage-lines">
          <p>{moved(window?.days ?? days.length, row.records.current, row.records.previous)}</p>
          {row.kinds.fix > 0 && <p>{t("repo.fixes", { n: row.kinds.fix })}</p>}
          {attention > 0 && <p>{t("repolog.attention", { n: toThem(attention) })}</p>}
          <p>{each === 1 ? t("repolog.note") : t("repolog.note.each", { n: each })}</p>
          {whole.rows?.cut === true && <p>{t("repos.cut", { n: whole.rows.read })}</p>}
          {!row.history.read && <p>{t("repo.unread")}</p>}
        </div>
      </div>
      <div className="stage-side">
        <dl className="stage-stats">
          <div>
            <dt>{t("repos.col.fix")}</dt>
            <dd><strong>{fix === null ? "—" : percent(fix)}</strong>{fix !== null && <span>{row.fix_share.part} / {row.fix_share.whole}</span>}</dd>
          </div>
          <div>
            <dt>{t("repos.col.test")}</dt>
            <dd><strong>{tested === null ? "—" : percent(tested)}</strong>{tested !== null && <span>{row.test_share.part} / {row.test_share.whole}</span>}</dd>
          </div>
          <div>
            <dt>{t("repos.stat.accounts")}</dt>
            <dd><strong>{t("repos.stat.people", { n: row.accounts })}</strong>
              {row.automatic > 0 && <span>{t("repo.automatic", { n: ofThem(row.automatic) })}</span>}</dd>
          </div>
        </dl>
        {rows !== null && rows.some((lane) => lane.total > 0) && (
          <>
            <div className="stage-key">
              <span><i className="mark fixed" />{t("repolog.key.plain", { n: rows.reduce((n, lane) => n + lane.total, 0) - attention })}</span>
              {attention > 0 && <span><i className="mark critical" />{t("repolog.key.attention", { n: attention })}</span>}
            </div>
            <Lanes rows={LANES.map((lane) => rows.find((one) => one.lane === lane)).filter((one): one is LaneRow => one !== undefined)} each={each}
                   releases={releasesOf(timeline?.releases ?? [], days)} />
          </>
        )}
        {rows !== null && rows.every((lane) => lane.total === 0) && <p className="stage-empty">{t("repolog.empty", { days: window?.days ?? days.length })}</p>}
      </div>
    </section>
  );
}
