import { useSearchParams } from "react-router";
import { useInsight } from "../api/queries";
import { useAccount } from "../app/Frame";
import { Failed } from "../app/Load";
import { Period, periodOf } from "../app/Period";
import { ScreenShape } from "../app/Shapes";
import { t } from "../i18n";
import { dayOf } from "../i18n/numbers";
import { Hours } from "../team/Hours";
import { TeamStage } from "../team/TeamStage";
import { TeamTable } from "../team/TeamTable";

/**
 * The team screen: who merged what, when and where, read as load and focus and never as a ranking. Two answers the
 * server already gives of every repository the reader sees: the people view (who made the period's changes, what kind
 * of work, where, and a count a day) and the hours. A NAME LEADS TO THE PERSON'S OWN PAGE ONLY WHERE THE SERVER SAYS THIS
 * READER MAY OPEN IT. The period is in the address (`?days=`).
 */
export function TeamPage() {
  const account = useAccount();
  const [asked] = useSearchParams();
  const days = periodOf(asked.get("days"));
  const whole = useInsight(account.installation_id, "people", days, "");
  const hours = useInsight(account.installation_id, "hours", days, "");
  const window = whole.data?.window ?? null;
  const people = whole.data?.people ?? null;
  return (
    <>
      <header className="page-head">
        <div>
          <h1>{t("team.title")}</h1>
          <p className="page-sub">
            {window !== null && `${dayOf(window.from)} – ${dayOf(window.to)}, `}{account.login}
            {people !== null && people.accounts.length > 0 && `, ${t("repos.stat.people", { n: people.accounts.length })}`}
          </p>
        </div>
        <Period days={days} to={(one) => `?days=${one}`} />
      </header>
      {whole.isPending ? <ScreenShape of="stage-rows-table" />
        : whole.isError ? <Failed error={whole.error} retry={() => void whole.refetch()} />
          : people === null ? <section className="stage unread" aria-label={t("team.stage.label")}><p role="status">{t(`team.state.${whole.data.state === "ok" ? "unreadable" : whole.data.state}`)}</p></section>
            : people.accounts.length === 0 ? <p className="notice" role="status">{t("team.empty", { days })}</p>
              : (
                <>
                  <TeamStage people={people} />
                  <div className="below"><TeamTable people={people} installationId={account.installation_id} days={days} /></div>
                  {hours.data !== undefined && <div className="below"><Hours answer={hours.data} /></div>}
                </>
              )}
    </>
  );
}
