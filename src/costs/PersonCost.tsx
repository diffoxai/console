import { Link } from "react-router";
import { ApiProblem } from "../api/problem";
import { useCosts } from "../api/queries";
import { t } from "../i18n";
import { KINDS } from "./chart";
import { sumOf } from "./money";

/**
 * What one person's work cost on the account's key over the period, on their own page: the reviews of their pull requests, the questions they asked and the scans they started. The server
 * answers it to whoever may open the page; to anybody else it is a page that does not exist, and the card is not drawn.
 * The way to the whole account's costs is offered only to a reader who reads them.
 */
export function PersonCost({ installationId, login, days, oversees }: {
  installationId: number; login: string; days: number; oversees: boolean;
}) {
  const costs = useCosts(installationId, days, "", login);
  if (costs.isPending || (costs.error instanceof ApiProblem && costs.error.status === 404)) return null;
  const total = costs.data?.total ?? null;
  const kinds = costs.data?.kinds ?? null;
  return (
    <section className="card person-cost" aria-labelledby="person-cost-h">
      <div className="card-head">
        <h2 id="person-cost-h">{t("costs.person.title")}</h2>
        {oversees && <Link className="quiet-3 text-link" to={`/a/${installationId}/costs?days=${days}`}>{t("costs.person.all")}</Link>}
      </div>
      {costs.isError || total === null || kinds === null ? <p className="quiet-3 card-empty">{t("costs.person.unread")}</p>
        : total.n === 0 ? <p className="quiet-3 card-empty">{t("costs.person.none", { days })}</p>
          : (
            <>
              <p className="cost-person-sum"><span className="cost-person-figure">{sumOf(total)}</span>
                <span className="quiet-3">{t("costs.person.sub", { days })}</span></p>
              <ul className="rows">
                {KINDS.filter((kind) => kinds[kind].n > 0).map((kind) => (
                  <li key={kind} className="cost-person-row">
                    <span>{t(`costs.col.${kind}`)}</span>
                    <span className="quiet-3">{t(`costs.count.${kind}`, { n: kinds[kind].n })}</span>
                    <span className="cost-amount">{sumOf(kinds[kind])}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
    </section>
  );
}
