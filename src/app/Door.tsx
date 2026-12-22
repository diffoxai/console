import type { ReactNode } from "react";
import { Link } from "react-router";
import { Unreachable } from "../api/problem";
import mark from "../assets/diffox-mark.png";
import { t } from "../i18n";
import { LANGUAGE_NAMES, LANGUAGES, type Language } from "../i18n/language";
import { useLanguageChoice } from "../i18n/LanguageRoot";
import { useSite } from "./AccountMenu";
import { LeftIcon } from "./icons";

/**
 * The screens outside an account's frame, drawn as one family: the sign-in with the green stage beside it (`Entry`),
 * a read in progress (`Waiting`) and one that failed (`Stopped`). NONE OF THEM IS EVER A LINE OF TEXT ON AN EMPTY
 * PAGE: in the dark theme that was a black screen with a sentence on it, which read as a page that had broken.
 */

/** The fox and the name, as the side menu draws them. */
export function Brand({ size = 28 }: { size?: number }) {
  return (
    <span className="entry-brand">
      <img src={mark} width={size} height={size} alt="" />
      {t("brand")}
    </span>
  );
}

/** The language a reader reads the door in, and the site's help and terms in that language, where the server has them. */
export function DoorFoot() {
  const spoken = useLanguageChoice();
  const site = useSite(spoken.now);
  return (
    <div className="entry-foot">
      <label className="entry-lang">
        <span className="sr">{t("menu.language")}</span>
        <select className="select entry-select" value={spoken.now} onChange={(event) => spoken.choose(event.target.value as Language)}>
          {LANGUAGES.map((one) => <option key={one} value={one} lang={one}>{LANGUAGE_NAMES[one]}</option>)}
        </select>
      </label>
      {(site.help ?? site.privacy ?? site.terms) !== null && (
        <nav className="entry-links" aria-label={t("door.links")}>
          {site.help !== null && <a href={site.help}>{t("menu.help")}</a>}
          {site.privacy !== null && <a href={site.privacy}>{t("menu.privacy")}</a>}
          {site.terms !== null && <a href={site.terms}>{t("menu.terms")}</a>}
        </nav>
      )}
    </div>
  );
}

/** The squares the stage draws findings with: a quiet echo of the console's own chart, drawn and never read. */
function Squares() {
  const rows = ["cccco", "ccccc", "cocc", "ccc", "cc"];
  return (
    <div className="entry-squares" aria-hidden="true">
      {rows.map((row, at) => (
        <div key={at}>{[...row].map((one, i) => <i key={i} className={one === "o" ? "look" : undefined} />)}</div>
      ))}
    </div>
  );
}

/** The sign-in's page: the green stage that says what diffox is, and the door beside it. Whoever came from the site
 *  goes back to it from the stage: by the mark, as on the site, and by the button across from it. On a server with no
 *  home page of its own there is nowhere to go back to, and the mark is only a mark. */
export function Entry({ children }: { children: ReactNode }) {
  const { home } = useSite(useLanguageChoice().now);
  return (
    <div className="entry">
      <section className="entry-stage" aria-label={t("brand")}>
        <div className="entry-top">
          {home === null ? <Brand /> : <a className="entry-home" href={home}><Brand /></a>}
          {home !== null && <a className="button entry-back" href={home}><LeftIcon />{t("door.back")}</a>}
        </div>
        <div>
          <p className="entry-line">{t("door.line")}</p>
          <p className="entry-sub">{t("door.sub")}</p>
        </div>
        <Squares />
      </section>
      <main className="entry-main">
        <div className="entry-door">{children}</div>
        <DoorFoot />
      </main>
    </div>
  );
}

/** A read the whole screen waits on: the fox, breathing, and what is being waited for. */
export function Waiting({ words }: { words?: string }) {
  return (
    <main className="wait">
      <img src={mark} width={40} height={40} alt="" />
      <p role="status">{words ?? t("load.working")}</p>
    </main>
  );
}

/** A read the whole screen needed, which failed: said as a failure, with the way to try again and the way out. */
export function Stopped({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="door">
      <div className="door-card stopped" role="alert">
        <Brand size={24} />
        <h1>{t(error instanceof Unreachable ? "stopped.unreachable.title" : "stopped.failed.title")}</h1>
        <p className="quiet">{t(error instanceof Unreachable ? "load.unreachable" : "load.failed")}</p>
        <div className="door-acts">
          <button type="button" className="button primary" onClick={retry}>{t("load.retry")}</button>
          <Link className="button" to="/">{t("account.missing.back")}</Link>
        </div>
      </div>
    </main>
  );
}
