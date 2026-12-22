import { useState, type KeyboardEvent } from "react";
import { CloseIcon } from "../app/icons";
import { t } from "../i18n";
import { namesOf } from "./RepositoriesCard";
import { saveViewers, type Run } from "./saves";

/** The GitHub logins typed into the field: split on commas and blanks, each without a leading `@`, each once. */
export function loginsOf(typed: string): string[] {
  return namesOf(namesOf(typed).map((name) => name.replace(/^@/, "")).join(" "));
}

/** `held` with the logins of `more` it does not name yet, after it. GitHub compares logins without case, so one typed
 *  in another case is one already there. `null` when there is nobody to add. */
export function withLogins(held: string[], more: string[]): string[] | null {
  const there = new Set(held.map((login) => login.toLowerCase()));
  const added = more.filter((login) => !there.has(login.toLowerCase()));
  return added.length === 0 ? null : [...held, ...added];
}

/**
 * Who else may open a person's own page: the GitHub logins the account's owner names beside themselves. A person's page
 * is for whoever manages the account and for the person; whoever is named here opens every person's page of this
 * account too, and changes nothing. THE SERVER KEEPS THE LIST AND DECIDES WHO OPENS A PAGE: this card only names people.
 * It is drawn for an owner, where the server says the list at all. Each change saves itself, as every setting does, and
 * the card draws what the server answered it stored.
 */
export function PeopleCard({ pages, run }: { pages: { viewers: string[]; most: number }; run: Run }) {
  const [typed, setTyped] = useState("");
  const full = pages.viewers.length >= pages.most;
  const said = (saved: unknown) => (saved === null ? t("settings.said.same") : t("settings.said.saved", { what: t("settings.people.what") }));
  const entered = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const logins = loginsOf(typed);
    if (logins.length === 0) return;
    setTyped("");
    void run(async (desk) => said(await saveViewers(desk, (held) => withLogins(held, logins))));
  };
  const remove = (login: string) =>
    void run(async (desk) => said(await saveViewers(desk, (held) => (held.includes(login) ? held.filter((one) => one !== login) : null))));
  return (
    <section className="card settings-card" id="people" aria-labelledby="people-h">
      <div className="card-head">
        <div className="card-title">
          <h2 id="people-h">{t("settings.people.title")}</h2>
          <span className="quiet-3">{t("settings.people.sub")}</span>
        </div>
      </div>
      <div className="setting-block">
        <div className="setting-name" id="people-name">{t("settings.people.name")}</div>
        <div className="quiet-3 setting-help">{t("settings.people.help")}</div>
        <div className="people-set" role="group" aria-labelledby="people-name">
          {pages.viewers.map((login) => (
            <span key={login} className="tag branch">
              <span className="mono">{login}</span>
              <button type="button" aria-label={t("settings.people.remove", { login })} onClick={() => remove(login)}><CloseIcon /></button>
            </span>
          ))}
          {pages.viewers.length === 0 && <span className="quiet-3">{t("settings.people.none")}</span>}
        </div>
        {full ? <p className="quiet-3 people-full">{t("settings.people.full", { most: pages.most })}</p> : (
          <input className="field branch-field mono people-field" type="text" aria-label={t("settings.people.add")}
                 placeholder={t("settings.people.add")} value={typed} autoComplete="off" spellCheck={false}
                 onChange={(event) => setTyped(event.target.value)} onKeyDown={entered} />
        )}
      </div>
    </section>
  );
}
