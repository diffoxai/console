import type { FormEvent } from "react";
import { Link } from "react-router";
import { t } from "../i18n";
import { SearchIcon } from "./icons";

/**
 * What every list screen shares: its address, its pages, its repository picker and its search box.
 * EVERYTHING A LIST IS ASKED FOR IS IN ITS ADDRESS, so a link to the screen is a link to what it showed.
 */

/** The longest search the server reads. */
export const SEARCH_MOST = 200;

/** The page the address asks for, or the first for anything that is not a page. */
export function pageOf(asked: string | null): number {
  const page = Number(asked);
  return Number.isInteger(page) && page >= 1 ? page : 1;
}

/**
 * The address with `changes` made to what it asks for: a value of `""` takes its name out. ANY CHANGE BUT THE PAGE'S
 * OWN GOES BACK TO THE FIRST PAGE, because page three of one list is not page three of another.
 */
export function addressed(now: URLSearchParams, changes: Record<string, string>): string {
  const next = new URLSearchParams(now);
  if (!Object.hasOwn(changes, "page")) next.delete("page");
  for (const [name, value] of Object.entries(changes)) {
    if (value === "") next.delete(name);
    else next.set(name, value);
  }
  const said = next.toString();
  return said === "" ? "" : `?${said}`;
}

/** The repositories a list can be narrowed to. THE ONE THE ADDRESS NAMES IS ALWAYS A CHOICE, so the picker shows what
 *  the page is reading even where the period holds nothing of it. */
export function RepositoryPicker({ offered, chosen, choose }: {
  offered: string[] | null; chosen: string; choose: (repository: string) => void;
}) {
  const choices = [...new Set([...(offered ?? []), ...(chosen === "" ? [] : [chosen])])].sort();
  return (
    <select className="select" aria-label={t("repo.label")} value={chosen} onChange={(changed) => choose(changed.target.value)}>
      <option value="">{t("repo.all")}</option>
      {choices.map((name) => <option key={name} value={name}>{name}</option>)}
    </select>
  );
}

/** A list's search box: it searches when it is sent, with the spaces around the words taken off. */
export function SearchBox({ label, q, search }: { label: string; q: string; search: (q: string) => void }) {
  const sent = (form: FormEvent<HTMLFormElement>) => {
    form.preventDefault();
    search(String(new FormData(form.currentTarget).get("q") ?? "").trim());
  };
  return (
    <form className="search" role="search" onSubmit={sent}>
      <label>
        <span className="sr">{label}</span>
        <SearchIcon />
        <input key={q} className="field" type="search" name="q" defaultValue={q} maxLength={SEARCH_MOST} placeholder={label} />
      </label>
    </form>
  );
}

/** Which rows a page shows of how many, and the way to the page before and after. `to` is the list's address for a page. */
export function Pager({ at, pages, shown, total, size, to }: {
  at: number; pages: number | null; shown: number; total: number; size: number; to: (page: number) => string;
}) {
  return (
    <nav className="pager" aria-label={t("pager.label")}>
      <span className="quiet-3">{t("pager.shown", { from: (at - 1) * size + 1, to: (at - 1) * size + shown, total })}</span>
      <span className="pager-links">
        {at > 1
          ? <Link className="button" to={{ search: to(at - 1) }}>{t("pager.prev")}</Link>
          : <span className="button off" aria-disabled="true">{t("pager.prev")}</span>}
        {pages !== null && at < pages
          ? <Link className="button" to={{ search: to(at + 1) }}>{t("pager.next")}</Link>
          : <span className="button off" aria-disabled="true">{t("pager.next")}</span>}
      </span>
    </nav>
  );
}
