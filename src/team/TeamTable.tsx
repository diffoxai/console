import { Link } from "react-router";
import type { DiaryPeople, PersonRow } from "../api/types";
import { RightIcon } from "../app/icons";
import { t } from "../i18n";
import { byName, personAddress } from "./team";

type People = NonNullable<DiaryPeople["people"]>;

/** What kind of work an account's changes were, in words: the kinds that hold any. */
function work(kinds: NonNullable<PersonRow["kinds"]>): string {
  return (["fix", "feat", "rest"] as const).filter((kind) => kinds[kind] > 0).map((kind) => t(`team.kind.${kind}`, { n: kinds[kind] })).join(", ");
}

function Name({ account, installationId, days }: { account: PersonRow; installationId: number; days: number }) {
  const name = account.login ?? t("repo.people.nobody");
  const shown = <><span className="tile big" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span><span className="person-name" title={name}>{name}</span></>;
  // A NAME IS A DOOR ONLY WHERE THE SERVER SAYS THIS READER MAY OPEN THE PAGE: whoever manages the account, and the person
  return account.page === true && account.login !== null
    ? <Link className="person team-person" to={personAddress(installationId, account.login, days)}>{shown}<RightIcon /></Link>
    : <span className="person team-person">{shown}</span>;
}

/**
 * Everybody who made a change in the period, BY NAME: how many changes and what part of the work that is, what kind of
 * work they were, and where most of it was. No rank is drawn and nothing diffox wrote is counted against a person. The
 * automatic accounts stand in one row under them. What the server does not say of an account (a server from before the
 * kinds were said) is a dash.
 */
export function TeamTable({ people, installationId, days }: { people: People; installationId: number; days: number }) {
  const rows = byName(people.accounts);
  if (rows.length === 0) return null;
  const most = Math.max(...rows.map((row) => row.changes));
  const automatic = people.automatic ?? 0;
  return (
    <section className="card" aria-labelledby="team-h">
      <div className="card-head">
        <h2 id="team-h">{t("team.table.title")}</h2>
        <span className="quiet-3 kinds-key">
          <span>{t("team.table.sub")}</span>
          <span><i className="mark kind-fix" />{t("repos.kinds.fix")}</span>
          <span><i className="mark kind-feat" />{t("repos.kinds.feat")}</span>
          <span><i className="mark kind-rest" />{t("repos.kinds.rest")}</span>
        </span>
      </div>
      <div className="wide-box">
        <table className="repo-table team-table">
          <thead>
            <tr>
              <th scope="col">{t("team.col.person")}</th>
              <th scope="col">{t("repos.col.changes")}</th>
              <th scope="col">{t("repos.kinds.title")}</th>
              <th scope="col">{t("team.col.areas")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.login ?? ""}>
                <th scope="row"><Name account={row} installationId={installationId} days={days} /></th>
                <td>
                  <span className="repo-big">{row.changes}</span>
                  <span className="share-line" aria-hidden="true"><i style={{ width: `${people.over === 0 ? 0 : (row.changes / people.over) * 100}%` }} /></span>
                </td>
                <td>
                  {row.kinds === undefined ? "—" : (
                    <>
                      <span className="kinds-bar" aria-hidden="true" style={{ width: `${(row.changes / most) * 100}%` }}>
                        {row.kinds.fix > 0 && <i className="kind-fix" style={{ flexGrow: row.kinds.fix }} />}
                        {row.kinds.feat > 0 && <i className="kind-feat" style={{ flexGrow: row.kinds.feat }} />}
                        {row.kinds.rest > 0 && <i className="kind-rest" style={{ flexGrow: row.kinds.rest }} />}
                      </span>
                      <span className="quiet-3 repo-small">{work(row.kinds)}</span>
                    </>
                  )}
                </td>
                <td className="mono team-areas">{row.areas.length === 0 ? "—" : row.areas.join(", ")}</td>
              </tr>
            ))}
          </tbody>
          {automatic > 0 && (
            <tfoot><tr><th scope="row">{t("team.row.automatic")}</th><td>{automatic}</td><td /><td /></tr></tfoot>
          )}
        </table>
      </div>
      {rows.some((row) => row.page !== undefined) && <p className="quiet-3 repo-quiet">{t("person.rule")}</p>}
    </section>
  );
}
