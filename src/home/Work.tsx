import { Link } from "react-router";
import { useRepositories } from "../api/queries";
import { RightIcon } from "../app/icons";
import { t } from "../i18n";
import { percent } from "../i18n/numbers";
import { percentOf, pooled } from "../repos/figures";

/** One thing the account's own work says, whoever wrote it: the figure, what it is, and what it was counted over. */
function Fact({ big, label, note, to }: { big: string; label: string; note: string; to: string }) {
  return (
    <li>
      <Link className="fact" to={to}>
        <span className="fact-big">{big}</span>
        <span className="grow"><span className="fact-label">{label}</span><span className="quiet-3 fact-note">{note}</span></span>
        <RightIcon />
      </Link>
    </li>
  );
}

/**
 * How the account's repositories are doing, in three figures of the period, each a door to the repositories screen:
 * the changes that merged, whoever wrote them; how much of what people made was a fix; and how much of the code they
 * changed came with a test. THE FIGURES ARE THE REPOSITORIES SCREEN'S OWN, read from the same answer, so the two never
 * disagree. The card is not drawn while that answer is on its way, where it failed, or where it has nothing to count:
 * the page does not wait on it and does not say a zero nobody counted.
 */
export function Work({ installationId, days }: { installationId: number; days: number }) {
  const whole = useRepositories(installationId, days);
  const total = whole.data?.total ?? null;
  const rows = whole.data?.repositories ?? null;
  if (total === null || rows === null || total.records.current === 0) return null;
  const fix = pooled(rows.map((row) => row.fix_share));
  const tested = pooled(rows.map((row) => row.test_share));
  const releases = rows.reduce((n, row) => n + row.releases.count, 0);
  const to = `/a/${installationId}/repos?days=${days}`;
  const said = (share: { part: number; whole: number }) => {
    const rate = percentOf(share);
    return rate === null ? "—" : percent(rate);
  };
  return (
    <section className="card" aria-labelledby="work-h">
      <div className="card-head">
        <h2 id="work-h">{t("work.title")}</h2>
        <span className="quiet-3">{t("work.sub")}</span>
      </div>
      <ul className="rows facts">
        <Fact big={String(total.records.current)} label={t("work.changes")} to={to}
              note={[t("repos.sub.count", { n: whole.data?.repositories_offered.length ?? rows.length }), t("repos.stat.people", { n: total.accounts }),
                     ...(releases > 0 ? [t("work.releases", { n: releases })] : [])].join(", ")} />
        <Fact big={said(fix)} label={t("work.fix")} note={t("work.over", { part: fix.part, whole: fix.whole })} to={to} />
        <Fact big={said(tested)} label={t("work.test")} note={t("work.over.code", { part: tested.part, whole: tested.whole })} to={to} />
      </ul>
    </section>
  );
}
