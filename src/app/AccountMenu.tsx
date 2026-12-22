import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useMeta } from "../api/queries";
import type { Installation } from "../api/types";
import { signOut } from "../auth/signOut";
import { t } from "../i18n";
import { LANGUAGE_NAMES, LANGUAGES, language, type Language } from "../i18n/language";
import { useLanguageChoice } from "../i18n/LanguageRoot";
import { homeOf } from "../pages/AccountsPage";
import { CheckIcon, OutIcon, RightIcon, SignOutIcon, UpDownIcon } from "./icons";
import { useServices } from "./services";
import { chosenTheme, drawsDark, keepTheme, stamp, THEMES, type Theme } from "./theme";

/** The site's own pages the menu and the door point at, in the page's language. They live on the console's origin,
 *  outside the console. THE SITE WRITES ENGLISH AT ITS ROOT AND EVERY OTHER LANGUAGE UNDER ITS CODE (`/help`,
 *  `/de/help`; its home page is `/` and `/de/`). */
export function siteOf(spoken: Language = language()) {
  const under = spoken === "en" ? "" : `/${spoken}`;
  return { home: `${under}/`, help: `${under}/help`, privacy: `${under}/privacy`, terms: `${under}/terms` } as const;
}

type SitePage = keyof ReturnType<typeof siteOf>;

/** The site's pages this server has, in the page's language; the others are `null`, and a link to one is not drawn. A
 *  SERVER ONE INSTALLS FOR ONESELF HAS NO SITE, and a link to its `/help` would open a page that is not there. A server
 *  that did not say (an older one, or one that has not answered) has them all, as every server had before it could say. */
export function useSite(spoken: Language): Record<SitePage, string | null> {
  const said = useMeta().data?.site_pages;
  const at = siteOf(spoken), known = siteOf("en");
  const page = (one: SitePage) => (!Array.isArray(said) || said.includes(known[one]) ? at[one] : null);
  return { home: page("home"), help: page("help"), privacy: page("privacy"), terms: page("terms") };
}

/** Where a release's notes are: the public repository's release of the same name. */
export const RELEASE_NOTES = "https://github.com/diffoxai/diffox/releases/tag/";
/** The one shape a release is named in. Anything else the server says is drawn as nothing, since it ends up in a link. */
const RELEASE = /^v\d{1,6}\.\d{1,6}$/;

/** The release this server is, or nothing where the server named none (or has not answered yet). */
function useRelease(): string | null {
  const release = useMeta().data?.release;
  return typeof release === "string" && RELEASE.test(release) ? release : null;
}

/** The letter an account is known by where there is no room for its name. */
function letter(login: string): string {
  return login.slice(0, 1).toUpperCase();
}

/** The person's theme: read once from their stored choice, stamped on the page, and kept in step with the system
 *  for as long as "system" is the choice. */
function useTheme(): [Theme, (next: Theme) => void] {
  const { choices, system } = useServices();
  const [theme, setTheme] = useState(() => chosenTheme(choices));
  useEffect(() => {
    const draw = () => stamp(document.documentElement, drawsDark(theme, system));
    draw();
    return theme === "system" ? system.watch(draw) : undefined;
  }, [theme, system]);
  return [theme, (next) => {
    keepTheme(choices, next);
    setTheme(next);
  }];
}

/**
 * The chip at the foot of the side menu, and what it opens: WHICH ACCOUNT, then what is the person's alone (the
 * theme), the site's help and terms, and the way out. Nothing in it changes how an account works: that is the
 * account's settings, which the side menu names once the screen exists.
 */
export function AccountMenu({ account, accounts, login }: {
  account: Installation; accounts: Installation[]; login: string | undefined;
}) {
  const { revoke, session } = useServices();
  const release = useRelease();
  const [open, setOpen] = useState(false);
  const [theme, choose] = useTheme();
  const spoken = useLanguageChoice();
  const site = useSite(spoken.now);
  const foot = useRef<HTMLDivElement>(null);
  const chip = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const away = (event: PointerEvent) => {
      if (event.target instanceof Node && foot.current?.contains(event.target) !== true) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      chip.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const external = (to: string | null, words: string) => to !== null && (
    <a className="menu-row" href={to} target="_blank" rel="noreferrer">
      <span className="grow">{words}{" "}<span className="sr">{t("menu.newTab")}</span></span><OutIcon />
    </a>
  );

  return (
    <div className="foot" ref={foot}>
      {/* THE MENU IS PLACED FROM THE CHIP, NOT FROM THE FOOT: the release line under the chip makes the foot taller, and
          a menu measured from the foot's bottom edge would sit over the chip it opened from */}
      <div className="foot-anchor">
        {open && (
          <div className="menu" id="account-menu" role="group" aria-label={t("menu.label")}>
            <p className="menu-label">{t("frame.account")}</p>
            <ul className="menu-list">
              {accounts.map((one) => {
                const current = one.installation_id === account.installation_id;
                return (
                  <li key={one.installation_id}>
                    <Link className="menu-row tall" to={homeOf(one)} aria-current={current ? "true" : undefined}
                          aria-label={t("menu.account", { login: one.login, role: t(`role.${one.role}`) })}
                          onClick={() => setOpen(false)}>
                      <span className={current ? "tile on" : "tile"} aria-hidden="true">{letter(one.login)}</span>
                      <span className="grow">
                        <span className="menu-name">{one.login}</span>
                        <span className="menu-sub">{t(`role.${one.role}`)}</span>
                      </span>
                      {current && <CheckIcon />}
                    </Link>
                  </li>
                );
              })}
            </ul>
            <Link className="menu-row quiet" to="/" onClick={() => setOpen(false)}>{t("menu.allAccounts")}<RightIcon /></Link>
            <hr />
            <div className="menu-line">
              <span id="theme-label">{t("menu.theme")}</span>
              <div className="seg" role="group" aria-labelledby="theme-label">
                {THEMES.map((one) => (
                  <button key={one} type="button" aria-pressed={theme === one} onClick={() => choose(one)}>
                    {t(`theme.${one}`)}
                  </button>
                ))}
              </div>
            </div>
            <div className="menu-line">
              <label htmlFor="language-choice">{t("menu.language")}</label>
              {/* EACH LANGUAGE BY ITS OWN NAME, in every language: a reader looking for theirs reads that */}
              <select id="language-choice" className="select menu-select" value={spoken.now}
                      onChange={(event) => spoken.choose(event.target.value as Language)}>
                {LANGUAGES.map((one) => <option key={one} value={one} lang={one}>{LANGUAGE_NAMES[one]}</option>)}
              </select>
            </div>
            <hr />
            {external(site.help, t("menu.help"))}
            {external(site.privacy, t("menu.privacy"))}
            {external(site.terms, t("menu.terms"))}
            {(site.help ?? site.privacy ?? site.terms) !== null && <hr />}
            <button type="button" className="menu-row tall" aria-label={t("frame.signOut")}
                    aria-describedby={login !== undefined ? "signed-in-as" : undefined}
                    onClick={() => void signOut(revoke, session)}>
              <SignOutIcon />
              <span className="grow">
                <span className="menu-name plain">{t("frame.signOut")}</span>
                {login !== undefined && <span className="menu-sub" id="signed-in-as">{t("menu.signedInAs", { login })}</span>}
              </span>
            </button>
          </div>
        )}
        <button ref={chip} type="button" className="chip" aria-expanded={open} aria-controls="account-menu"
                aria-label={login !== undefined ? t("menu.chip", { account: account.login, login })
                                                : t("menu.chipAlone", { account: account.login })}
                onClick={() => setOpen(!open)}>
          <span className="tile on big" aria-hidden="true">{letter(account.login)}</span>
          <span className="grow">
            <span className="menu-name">{account.login}</span>
            {login !== undefined && <span className="menu-sub">{login}</span>}
          </span>
          <UpDownIcon />
        </button>
      </div>
      {/* WHICH RELEASE THIS SERVER IS, under the chip and quieter than it: a line to quote when asking for help, and the
          way to that release's notes. Nothing at all where the server named none. */}
      {release !== null && (
        <a className="foot-release" href={`${RELEASE_NOTES}${release}`} target="_blank" rel="noreferrer">
          {t("brand")} {release}{" "}<span className="sr">{t("frame.releaseNotes")} {t("menu.newTab")}</span>
        </a>
      )}
    </div>
  );
}
