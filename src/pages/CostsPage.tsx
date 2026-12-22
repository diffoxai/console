import { useSearchParams } from "react-router";
import { ApiProblem } from "../api/problem";
import { useCosts } from "../api/queries";
import { useAccount } from "../app/Frame";
import { Failed } from "../app/Load";
import { Period, periodOf } from "../app/Period";
import { CostDearest, CostPeople, CostProducts, CostRepos } from "../costs/CostCards";
import { CostStage } from "../costs/CostStage";
import { CostsSkeleton } from "../costs/CostsSkeleton";
import { t } from "../i18n";
import { dayOf } from "../i18n/numbers";

/**
 * The cost screen: what the account's work cost on its own Anthropic key over the period, day by day, repository by
 * repository and person by person, its dearest reviews and the two products. ONE ANSWER, AND THE SERVER DECIDES WHO GETS
 * IT: whoever manages the account and whoever its owner named. Anybody else is answered as a page that does not exist is,
 * and this page says who reads it and asks for nothing more. The period is in the address (`?days=`).
 */
export function CostsPage() {
  const account = useAccount();
  const [asked] = useSearchParams();
  const days = periodOf(asked.get("days"));
  const costs = useCosts(account.installation_id, days, "");
  const answer = costs.data;
  const none = costs.error instanceof ApiProblem && costs.error.status === 404;
  const since = answer?.since ?? null;
  const until = answer?.until ?? null;
  return (
    <>
      <header className="page-head">
        <div>
          <h1>{t("costs.title")}</h1>
          <p className="page-sub">{since !== null && until !== null && `${dayOf(since)} – ${dayOf(until)}, `}{account.login}</p>
        </div>
        <Period days={days} to={(one) => `?days=${one}`} />
      </header>
      {costs.isPending ? <CostsSkeleton />
        : none ? <p className="notice" role="status">{t("costs.forbidden")}</p>
          : costs.isError ? <Failed error={costs.error} retry={() => void costs.refetch()} />
            : (
              <>
                <CostStage costs={costs.data} />
                {(costs.data.total?.n ?? 0) > 0 && (
                  <>
                    <div className="below"><CostRepos costs={costs.data} installationId={account.installation_id} /></div>
                    <div className="below"><CostPeople costs={costs.data} installationId={account.installation_id} /></div>
                    <div className="two">
                      <div className="wide"><CostDearest costs={costs.data} installationId={account.installation_id} /></div>
                      <div className="narrow"><CostProducts costs={costs.data} /></div>
                    </div>
                  </>
                )}
                {costs.data.total !== null && <p className="quiet-3 cost-note">{t("costs.note")}</p>}
              </>
            )}
    </>
  );
}
