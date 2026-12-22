import { Link, Navigate, useSearchParams } from "react-router";
import { useCarriedInstall, useInstallations } from "../api/queries";
import type { Installation } from "../api/types";
import { Entry, Stopped, Waiting } from "../app/Door";
import { OutIcon, RightIcon } from "../app/icons";
import { githubAddress } from "../home/FindingBlock";
import { t } from "../i18n";

/** The console address of an account's home. */
export function homeOf(account: Pick<Installation, "installation_id">): string {
  return `/a/${account.installation_id}/home`;
}

/** The states an account can be in that are not "it reviews": said on its row, so nobody opens a quiet account
 *  wondering why. */
const STATES = {
  pending: "accounts.state.pending",
  blocked: "accounts.state.blocked",
  setting_up: "accounts.state.setting_up",
  arriving: "accounts.state.arriving",
} as const;

/** One account to open: its letter, its name, what kind of account it is and the person's role in it, how much it was
 *  reviewed lately, and its state where it does not review. */
function AccountRow({ account }: { account: Installation }) {
  const kind = account.type === "User" ? "accounts.kind.user" : "accounts.kind.org";
  const state = account.state in STATES ? STATES[account.state as keyof typeof STATES] : null;
  const recent = account.recent_reviews.count;
  return (
    <li>
      <Link to={homeOf(account)} className="account-row" aria-label={t("accounts.open", { login: account.login })}>
        <span className="tile big" aria-hidden="true">{account.login.slice(0, 1).toUpperCase()}</span>
        <span className="account-says">
          <span className="account-login">{account.login}</span>
          <span className="account-meta">
            {t(kind)} · {t(`role.${account.role}`)}
            {recent !== null && recent > 0 && <> · {t("recent.total", { n: recent, days: account.recent_reviews.days })}</>}
          </span>
        </span>
        {state !== null && <span className="account-state">{t(state)}</span>}
        <span className="account-go" aria-hidden="true"><RightIcon /></span>
      </Link>
    </li>
  );
}

/** The accounts the person reads, in the sign-in's own frame: the stage that says what diffox is, and beside it the
 *  accounts to choose from. Somebody with exactly one goes straight to it. Somebody with none is shown where diffox is
 *  installed: the address the server answers, and for a visit that arrived by a counted channel the one that carries
 *  the channel (`useCarriedInstall`), which is waited for so the link pressed is the one that is counted. */
export function AccountsPage() {
  const accounts = useInstallations();
  const [asked] = useSearchParams();
  const carried = useCarriedInstall(asked.get("ref"), asked.get("rs"));
  if (accounts.isPending || carried.isLoading) return <Waiting />;
  if (accounts.isError) return <Stopped error={accounts.error} retry={() => void accounts.refetch()} />;
  const { items } = accounts.data;
  // THE CARRYING ADDRESS WHERE THERE IS ONE; the plain one where the channel was not asked for or could not be read
  const install = githubAddress(carried.data ?? accounts.data.install_url);
  const [only] = items;
  if (items.length === 1 && only !== undefined) return <Navigate to={homeOf(only)} replace />;
  if (items.length === 0) {
    return (
      <Entry>
        <h1>{t("accounts.title")}</h1>
        <p className="lead">{t("accounts.none")}</p>
        {install !== null && <a className="button primary github" href={install}>{t("accounts.install")}</a>}
      </Entry>
    );
  }
  return (
    <Entry>
      <h1>{t("accounts.title")}</h1>
      <p className="lead">{t("accounts.lead")}</p>
      <ul className="accounts">
        {items.map((account) => <AccountRow key={account.installation_id} account={account} />)}
      </ul>
      {install !== null && (
        <a className="accounts-another" href={install}>{t("accounts.another")}<OutIcon /></a>
      )}
    </Entry>
  );
}
