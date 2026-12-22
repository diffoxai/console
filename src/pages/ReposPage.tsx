import { useSearchParams } from "react-router";
import { useDashboard, useRepositories, useSecurity } from "../api/queries";
import { useAccount } from "../app/Frame";
import { Failed } from "../app/Load";
import { Period, periodOf } from "../app/Period";
import { ScreenShape } from "../app/Shapes";
import { t } from "../i18n";
import { dayOf } from "../i18n/numbers";
import { Kinds } from "../repos/Kinds";
import { ReposStage } from "../repos/ReposStage";
import { ReposTable } from "../repos/ReposTable";

/**
 * The repositories screen: the period's merged changes in every repository the reader sees, whoever wrote them, and how
 * each repository is doing, side by side. THREE ANSWERS, EACH THE SERVER'S OWN: the diary's figures repository by
 * repository, the dashboard's findings by repository, and the security screen's checks by repository. The screen is
 * drawn from the first; the other two fill one column each of the table, and a column whose answer has not come or could
 * not be read says a dash and not a zero. The period is in the address (`?days=`).
 */
export function ReposPage() {
  const account = useAccount();
  const [asked] = useSearchParams();
  const days = periodOf(asked.get("days"));
  const whole = useRepositories(account.installation_id, days);
  const board = useDashboard(account.installation_id, days);
  const security = useSecurity(account.installation_id, "", "");
  const window = whole.data?.window ?? null;
  const offered = whole.data?.repositories_offered.length ?? null;
  return (
    <>
      <header className="page-head">
        <div>
          <h1>{t("repos.title")}</h1>
          <p className="page-sub">
            {window !== null && `${dayOf(window.from)} – ${dayOf(window.to)}, `}{account.login}
            {offered !== null && offered > 0 && `, ${t("repos.sub.count", { n: offered })}`}
          </p>
        </div>
        <Period days={days} to={(one) => `?days=${one}`} />
      </header>
      {whole.isPending ? <ScreenShape of="stage-rows-table" />
        : whole.isError ? <Failed error={whole.error} retry={() => void whole.refetch()} />
          : (
            <>
              {whole.data.scope.state === "cut" && <p className="notice" role="status">{t("repos.scope.cut", { n: whole.data.repositories_offered.length })}</p>}
              <ReposStage whole={whole.data} />
              <div className="below"><ReposTable whole={whole.data} board={board.data} security={security.data} installationId={account.installation_id} /></div>
              <div className="below"><Kinds whole={whole.data} /></div>
            </>
          )}
    </>
  );
}
