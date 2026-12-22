import type { DiaryHealth, DiaryShare } from "../api/types";
import { t } from "../i18n";
import { dayOf, percent } from "../i18n/numbers";
import { percentOf } from "../repos/figures";
import { countBars, endsOf, percentBars, type WeekBar } from "./weeks";

/** Thirteen weeks as bars on a scale that is written down, the newest in full ink. A week with no share draws no bar. */
function Trend({ bars, top, unit, label }: { bars: WeekBar[]; top: number; unit: string; label: string }) {
  const { first, last } = endsOf(bars);
  return (
    <figure className="trend" role="img" aria-label={label}>
      <div className="trend-plot">
        {[0, top / 2, top].map((line) => (
          <i key={line} className="trend-line" style={{ bottom: `${(line / top) * 100}%` }}><span>{Math.round(line)}</span></i>
        ))}
        <div className="trend-bars">
          {bars.map((bar, at) => (bar.value === null
            ? <i key={bar.week} className="trend-bar off" data-off-record="" />
            : <i key={bar.week} className={`trend-bar${at === bars.length - 1 ? " now" : ""}`} title={`${dayOf(bar.week)}, ${unit}${bar.value}`}
                 style={{ height: `max(2px, ${(Math.min(bar.value, top) / top) * 100}%)` }} />))}
        </div>
      </div>
      <div className="trend-ends quiet-3" aria-hidden="true">
        <span>{first === null ? "" : `${dayOf(first.week)}, ${unit}${first.value}`}</span>
        <span>{last === null ? "" : `${dayOf(last.week)}, ${unit}${last.value}`}</span>
      </div>
    </figure>
  );
}

function Measure({ name, what, share, bars, top, unit }: { name: string; what: string; share: DiaryShare | null; bars: WeekBar[]; top: number; unit: string }) {
  const rate = share === null ? null : percentOf(share);
  const drawn = bars.some((bar) => bar.value !== null);
  return (
    <div className="measure">
      <div className="measure-name">{name}</div>
      <div className="quiet-3">{what}</div>
      <div className="measure-figure">
        <strong>{rate === null ? "—" : percent(rate)}</strong>
        {share !== null && rate !== null && <span className="quiet-3">{share.part} / {share.whole}</span>}
      </div>
      {drawn ? <Trend bars={bars} top={top} unit={unit} label={t("repo.health.chart", { name })} />
        : <p className="quiet-3 measure-none">{t("repo.health.none")}</p>}
    </div>
  );
}

/**
 * How the work is going, in the server's own three measures over thirteen weeks, and how much of it there was: the
 * changes people made a week, the share of them that was a fix, the share of code changes that came with a test, and
 * the share of diffox's findings that was fixed before the merge. THE BIG FIGURE OF EACH IS THE THIRTEEN WEEKS POOLED,
 * the server's own pooling, and says what it is over; a week the server gives no share draws no bar, and a measure with
 * no bar at all says so. `fix`, `tested` are the repository's shares over the chosen period, said beside the title.
 */
export function Health({ answer }: { answer: DiaryHealth }) {
  const health = answer.health;
  if (health === null) return null;
  const counts = countBars(health.fix_share);
  const most = Math.max(1, ...counts.map((bar) => bar.value ?? 0));
  const { last } = endsOf(counts);
  return (
    <section className="card" aria-labelledby="health-h">
      <div className="card-head">
        <h2 id="health-h">{t("repo.health.title")}</h2>
        <span className="quiet-3">{t("repo.health.sub")}</span>
      </div>
      <div className="measures">
        <div className="measure">
          <div className="measure-name">{t("repo.health.changes")}</div>
          <div className="quiet-3">{t("repo.health.changes.what")}</div>
          <div className="measure-figure"><strong>{last === null ? "—" : last.value}</strong>{last !== null && <span className="quiet-3">{t("repo.health.thisWeek")}</span>}</div>
          {last === null ? <p className="quiet-3 measure-none">{t("repo.health.none")}</p>
            : <Trend bars={counts} top={most} unit="" label={t("repo.health.chart", { name: t("repo.health.changes") })} />}
        </div>
        <Measure name={t("repos.col.fix")} what={t("repo.health.fix.what")} share={health.fix_share.pooled} bars={percentBars(health.fix_share)} top={100} unit="%" />
        <Measure name={t("repos.col.test")} what={t("repo.health.test.what")} share={health.test_share.pooled} bars={percentBars(health.test_share)} top={100} unit="%" />
        <Measure name={t("repo.health.findings")} what={t("repo.health.findings.what")} share={health.warnings_fixed.pooled} bars={percentBars(health.warnings_fixed)} top={100} unit="%" />
      </div>
    </section>
  );
}
