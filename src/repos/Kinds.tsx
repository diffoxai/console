import type { DiaryRepositories } from "../api/types";
import { t } from "../i18n";
import { kindsOf, STAGE_ROWS } from "./figures";
import { RepositoryName } from "./ReposStage";

/**
 * What kind of work each repository's changes were: one bar a repository, as long as its changes against the busiest
 * one's, in three steps of ink — the fixes darkest, then what is new, then the rest. The kinds are the server's own
 * sorting of each change; a change it has not sorted yet is in the rest.
 */
export function Kinds({ whole }: { whole: DiaryRepositories }) {
  const active = (whole.repositories ?? []).filter((row) => row.records.current > 0);
  if (active.length === 0) return null;
  // THE BUSIEST ARE DRAWN, as on the stage; the sentence under them is over every one
  const rows = active.slice(0, STAGE_ROWS);
  const most = Math.max(...rows.map((row) => row.records.current));
  const all = active.map(kindsOf).reduce((sum, one) => ({ fix: sum.fix + one.fix, feat: sum.feat + one.feat, rest: sum.rest + one.rest }),
    { fix: 0, feat: 0, rest: 0 });
  return (
    <section className="card" aria-labelledby="kinds-h">
      <div className="card-head">
        <h2 id="kinds-h">{t("repos.kinds.title")}</h2>
        <span className="quiet-3 kinds-key">
          <span><i className="mark kind-fix" />{t("repos.kinds.fix")}</span>
          <span><i className="mark kind-feat" />{t("repos.kinds.feat")}</span>
          <span><i className="mark kind-rest" />{t("repos.kinds.rest")}</span>
        </span>
      </div>
      <ul className="rows kinds">
        {rows.map((row) => {
          const kinds = kindsOf(row);
          return (
            <li key={row.repository.repository_id}>
              <span className="kinds-name"><RepositoryName name={row.repository.full_name} /></span>
              <span className="kinds-track">
                <span className="kinds-bar" aria-hidden="true" style={{ width: `${(row.records.current / most) * 100}%` }}>
                  {kinds.fix > 0 && <i className="kind-fix" style={{ flexGrow: kinds.fix }} />}
                  {kinds.feat > 0 && <i className="kind-feat" style={{ flexGrow: kinds.feat }} />}
                  {kinds.rest > 0 && <i className="kind-rest" style={{ flexGrow: kinds.rest }} />}
                </span>
              </span>
              <span className="quiet-3 kinds-count">{t("repos.kinds.count", kinds)}</span>
            </li>
          );
        })}
      </ul>
      <p className="quiet-3 kinds-sum">
        {active.length > rows.length && `${t("repos.kinds.more", { n: rows.length, all: active.length })} `}{t("repos.kinds.sum", all)}
      </p>
    </section>
  );
}
