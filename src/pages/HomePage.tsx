import { Navigate, useSearchParams } from "react-router";
import { useDashboard, useHome, useReviews } from "../api/queries";
import { useAccount } from "../app/Frame";
import { Failed } from "../app/Load";
import { Period, periodOf } from "../app/Period";
import { askedAt } from "../ask/asks";
import { FirstDay } from "../home/FirstDay";
import { HomeSkeleton } from "../home/HomeSkeleton";
import { Notes } from "../home/Notes";
import { Recent } from "../home/Recent";
import { Stage } from "../home/Stage";
import { Where } from "../home/Where";
import { Work } from "../home/Work";
import { t } from "../i18n";
import { dayOf } from "../i18n/numbers";

export { periodOf };

/** The mark the server puts on the address an install lands on (`/welcome`). */
export const WELCOME_MARK = "welcome";

/**
 * The account's home: the period, the stage over it, what diffox would point at, where the findings landed, how the
 * repositories are doing, and the last reviews. UNTIL A REVIEW OF THE ACCOUNT HAS FINISHED IT IS THE FIRST DAY'S PAGE (`FirstDay`): there is nothing to
 * chart, so it says what is in place and what comes next. Which of the two it is is the server's word: it answers a
 * first day (`first_day`) only while no review has finished. Where that word could not be read the page is drawn as
 * every other day's, and each part says of itself what it could not read. WHILE THAT WORD IS ON ITS WAY the page is
 * every other day's too, its title and period in place over the shape of what it will draw, and asks the server
 * for nothing more until the word has come.
 */
export function HomePage() {
  const account = useAccount();
  const [asked] = useSearchParams();
  const days = periodOf(asked.get("days"));
  const home = useHome(account.installation_id, days);
  const first = home.data?.first_day ?? null;
  // WHERE AN INSTALL LANDS (the server marks that address, `welcome=1`): whoever manages an account that stores no key
  // is taken to the key's card, the one step before any review can run. Anybody else, and an account that stores one,
  // stays on its home.
  if (asked.get(WELCOME_MARK) === "1" && account.role === "owner" && !account.key_present) {
    return <Navigate to={`/a/${account.installation_id}/settings#key`} replace />;
  }
  if (home.data !== undefined && first !== null) {
    return (
      <>
        <header className="page-head">
          <div>
            <h1>{t("home.title")}</h1>
            <p className="page-sub">
              {first.installed_at === null ? t("first.sub.plain", { login: account.login })
                : t("first.sub", { login: account.login, installed: askedAt(first.installed_at, dayOf) })}
            </p>
          </div>
        </header>
        <FirstDay account={account} home={home.data} day={first} />
      </>
    );
  }
  return <EveryDay days={days} waiting={home.isPending} />;
}

function EveryDay({ days, waiting }: { days: number; waiting: boolean }) {
  const account = useAccount();
  const board = useDashboard(account.installation_id, days, !waiting);
  // A SERVER THAT ANSWERS NOTHING IS SAID ONCE: where the page's two own readings both failed, one notice stands for
  // both and its button asks for both again. One of them failing alone is said where it would have been drawn.
  const reviews = useReviews(account.installation_id, days, !waiting);
  const both = board.isError && reviews.isError;
  const drawn = board.data?.by_day;
  const range = drawn !== null && drawn !== undefined && drawn.length > 0
    ? `${dayOf(drawn[0]?.day ?? "")} – ${dayOf(drawn[drawn.length - 1]?.day ?? "")}, ` : "";
  return (
    <>
      <header className="page-head">
        <div>
          <h1>{t("home.title")}</h1>
          <p className="page-sub">{range}{account.login}</p>
        </div>
        <Period days={days} to={(one) => `?days=${one}`} />
      </header>
      {board.isPending ? <HomeSkeleton />
        : board.isError ? <Failed error={board.error} retry={() => { void board.refetch(); if (both) void reviews.refetch(); }} />
          : <Stage board={board.data} />}
      {board.data !== undefined && (
        <div className="two">
          <div className="wide"><Notes installationId={account.installation_id} days={days} board={board.data} /></div>
          <div className="narrow stack">
            <Where board={board.data} installationId={account.installation_id} />
            <Work installationId={account.installation_id} days={days} />
          </div>
        </div>
      )}
      {!board.isPending && !both && <div className="below"><Recent installationId={account.installation_id} days={days} /></div>}
    </>
  );
}
