import { Link } from "react-router";
import type { Dashboard } from "../api/types";
import { t } from "../i18n";

/**
 * Where the period's findings landed, a repository a row: a bar as long as its findings, of which the part fixed
 * before the merge, the part that merged as it was, and what has not merged yet. The server names the repositories
 * with the most; it says nothing here of which were critical, so the bar does not either.
 */
export function Where({ board, installationId }: { board: Dashboard; installationId: number }) {
  const rows = board.by_repository;
  if (rows === null || rows.length === 0) return null;
  const most = Math.max(...rows.map((row) => row.caught));
  const total = board.findings_on_prs?.current ?? null;
  return (
    <section className="card" aria-labelledby="where-h">
      <div className="card-head">
        <h2 id="where-h">{t("where.title")}</h2>
        {total !== null && <span className="quiet-3">{t("where.total", { n: total })}</span>}
      </div>
      <ul className="rows where">
        {rows.map((row) => {
          const fixed = row.fixed_before_merge?.numerator ?? 0;
          const same = (row.fixed_before_merge?.denominator ?? 0) - fixed;
          const rest = row.caught - fixed - same;
          return (
            <li key={row.repository.full_name}>
              <Link className="where-name" to={`/a/${installationId}/findings?days=${board.days}&repo=${encodeURIComponent(row.repository.full_name)}`}>
                {row.repository.full_name}
              </Link>
              <span className="where-bar" aria-hidden="true" style={{ width: `${(row.caught / most) * 100}%` }}>
                {fixed > 0 && <i className="fixed" style={{ flexGrow: fixed }} />}
                {same > 0 && <i className="same" style={{ flexGrow: same }} />}
                {rest > 0 && <i className="open" style={{ flexGrow: rest }} />}
              </span>
              <span className="where-count">{t("where.count", { fixed, caught: row.caught })}</span>
            </li>
          );
        })}
      </ul>
      <p className="where-key quiet-3">
        <span><i className="mark fixed" />{t("where.key.fixed")}</span>
        <span><i className="mark same" />{t("where.key.same")}</span>
        <span><i className="mark open" />{t("where.key.open")}</span>
      </p>
    </section>
  );
}
