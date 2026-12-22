import { useEffect } from "react";
import { useLocation } from "react-router";
import { useAccount } from "../app/Frame";
import { CheckIcon } from "../app/icons";
import { Failed } from "../app/Load";
import { ScreenShape, ShapeRows } from "../app/Shapes";
import { t } from "../i18n";
import { KeyCard } from "../settings/KeyCard";
import { LimitsCard } from "../settings/LimitsCard";
import { PeopleCard } from "../settings/PeopleCard";
import { RepositoriesCard } from "../settings/RepositoriesCard";
import { ReviewCard } from "../settings/ReviewCard";
import { useAccountSettings, useKey, useRepositorySettings, useSaves } from "../settings/saves";

/** The screen's sections, in the order it draws them: the anchor of each and what the side list calls it. */
export const SECTIONS = [
  ["repositories", "settings.repos.title"], ["review", "settings.review.title"], ["limits", "settings.limits.title"],
  ["key", "settings.key.title"],
] as const;

/**
 * How the account works: its repositories' own settings, how its reviews are made, its limits, its Anthropic key, and
 * (for its owner) who else may open a person's page.
 * EVERY CHANGE SAVES ITSELF, and the line at the head of the screen says what was kept or why it was not. Every role
 * reads this screen and ONLY AN OWNER CHANGES ANYTHING ON IT: a member is shown the same settings with nothing to press.
 * The server asks GitHub again at each save, so the role the console holds is only what decides what is drawn.
 * Each of the three reads fails on its own: one that could not be read says so in its place, and the others stand.
 */
export function SettingsPage() {
  const account = useAccount();
  const writes = account.role === "owner";
  const repositories = useRepositorySettings(account.installation_id);
  const settings = useAccountSettings(account.installation_id);
  const key = useKey(account.installation_id);
  const { said, run } = useSaves(account.installation_id);
  // WHO ELSE MAY OPEN A PERSON'S PAGE is an owner's to read and to change, and only where the server says the list at all
  const people = writes ? settings.data?.value.person_pages ?? null : null;
  // AN ADDRESS THAT NAMES A CARD (`…/settings#key`, where an install lands its owner) IS BROUGHT TO THAT CARD. The
  // browser does this itself for a page it loads; this screen is drawn after the address is already there, and each
  // card only once its own read answers, so it is done here, again as each read lands.
  const { hash } = useLocation();
  const drawn = `${repositories.status} ${settings.status} ${key.status}`;
  useEffect(() => {
    if (hash.length > 1) document.getElementById(hash.slice(1))?.scrollIntoView?.();
  }, [hash, drawn]);
  return (
    <>
      <header className="page-head">
        <div>
          <h1>{t("settings.title")}</h1>
          <p className="page-sub">{t(writes ? "settings.sub.owner" : "settings.sub.member", { login: account.login })}</p>
        </div>
        {writes && (
          <p className="settings-said" role="status" data-tone={said.tone}>
            {said.tone === "saved" && <CheckIcon />}{said.text}
          </p>
        )}
      </header>
      <div className="settings">
        <nav className="settings-nav" aria-label={t("settings.nav")}>
          {SECTIONS.map(([anchor, name]) => <a key={anchor} className="tab" href={`#${anchor}`}>{t(name)}</a>)}
          {people !== null && <a className="tab" href="#people">{t("settings.people.title")}</a>}
        </nav>
        <div className="settings-cards">
          {repositories.isPending || settings.isPending ? <ScreenShape of="cards" />
            : repositories.isError ? <Failed error={repositories.error} retry={() => void repositories.refetch()} />
            : settings.isError ? <Failed error={settings.error} retry={() => void settings.refetch()} />
            : (
              <>
                <RepositoriesCard list={repositories.data.value} writes={writes} products={settings.data.value.product.offered}
                                  accountRuns={settings.data.value.product.runs} mention={settings.data.value.mention} run={run} />
                <ReviewCard settings={settings.data.value} writes={writes} run={run} />
                <LimitsCard settings={settings.data.value} writes={writes} run={run} />
              </>
            )}
          {key.isPending ? <ShapeRows n={2} />
            : key.isError ? <Failed error={key.error} retry={() => void key.refetch()} />
            : <KeyCard stored={key.data.value} writes={writes} run={run} />}
          {people !== null && <PeopleCard pages={people} run={run} />}
        </div>
      </div>
    </>
  );
}
