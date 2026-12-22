import { useState, type KeyboardEvent, type ReactNode } from "react";
import type { Product, RepositorySettings, RepositorySettingsList } from "../api/types";
import { CloseIcon, OutIcon } from "../app/icons";
import { githubAddress } from "../home/FindingBlock";
import { t } from "../i18n";
import { dayOf } from "../i18n/numbers";
import { saveRepository, type Run } from "./saves";
import { Switch } from "./Switch";

/** The names a branch field offers as its reader types. */
export const USUAL_BRANCHES = ["main", "staging", "develop", "release/*"];

/** The branch names typed into a field: split on commas and blanks, each once, in the order typed. */
export function namesOf(typed: string): string[] {
  return [...new Set(typed.split(/[\s,]+/).filter((name) => name !== ""))];
}

/** `held` with the names of `more` it does not hold yet, after it. */
export function withBranches(held: string[], more: string[]): string[] {
  return [...held, ...more.filter((name) => !held.includes(name))];
}

export function productName(product: Product): string {
  return t(product === "ultra" ? "settings.product.ultra" : "settings.product.diffox");
}

/** A field that takes branch names and hands them over at Enter, then empties. */
function BranchField({ label, id, disabled, add }: { label?: string; id?: string; disabled: boolean; add: (names: string[]) => void }) {
  const [typed, setTyped] = useState("");
  const entered = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const names = namesOf(typed);
    if (names.length === 0) return;
    setTyped("");
    add(names);
  };
  return <input className="field branch-field mono" type="text" id={id} list="usual-branches" aria-label={label}
                placeholder={t("settings.repos.skip.add")} value={typed} disabled={disabled}
                onChange={(event) => setTyped(event.target.value)} onKeyDown={entered} />;
}

/** One control of a repository's line. On a wide screen the list's head names its column. On a narrow one the list is
 *  no table: a repository is its name and a line a control, and the line says the column's name itself, which the
 *  stylesheet draws from `data-label`. */
function Cell({ label, children }: { label: string; children: ReactNode }) {
  return <span className="repo-set-cell" data-label={label}>{children}</span>;
}

function Row({ item, writes, scans, products, accountRuns, run }: {
  item: RepositorySettings; writes: boolean; scans: boolean; products: Product[]; accountRuns: Product; run: Run;
}) {
  const repo = item.repository.full_name;
  const id = item.repository.id;
  const open = writes && item.accessible !== false;
  const kept = t("settings.said.saved", { what: repo });
  const save = (change: Parameters<typeof saveRepository>[2]) =>
    void run(async (desk) => ((await saveRepository(desk, id, change)) === null ? t("settings.said.same") : kept));
  return (
    <li className="repo-set">
      <div className="repo-set-line">
        <div className="repo-set-name">
          <span className="mono">{repo}</span>
          {item.accessible === false && <span className="tag">{t("settings.repos.gone")}</span>}
          <span className="quiet-3">
            {item.last_review_at === null ? t("settings.repos.never")
              : t("settings.repos.last", { day: dayOf(item.last_review_at.slice(0, 10)) })}
          </span>
        </div>
        <Cell label={t("settings.repos.col.review")}>
          <Switch on={item.effective.reviews_automatically} label={t("settings.repos.review.label", { repo })} disabled={!open}
                  flip={() => save((held) => ({ mode: held.effective.reviews_automatically ? "manual" : "automatic" }))} />
        </Cell>
        {scans && (
          <Cell label={t("settings.repos.col.scan")}>
            <Switch on={item.effective.code_scan} label={t("settings.repos.scan.label", { repo })}
                    disabled={!open || !item.code_scan_offered}
                    note={item.code_scan_offered ? undefined : t("settings.repos.scan.closed")}
                    flip={() => save((held) => ({ code_scan: !held.effective.code_scan }))} />
          </Cell>
        )}
        {products.length > 0 && (
          <Cell label={t("settings.repos.col.product")}>
            {item.effective.product_source === "deployment"
              ? <span className="quiet-3">{productName(item.effective.product)}</span>
              : (
                <select className="field select" aria-label={t("settings.repos.product.label", { repo })} disabled={!open}
                        value={item.stored.product ?? ""}
                        onChange={(event) => {
                          const chosen = event.target.value;
                          save(() => ({ product: chosen === "" ? null : (chosen as Product) }));
                        }}>
                  <option value="">{t("settings.repos.product.account", { product: productName(accountRuns) })}</option>
                  <option value="diffox">{productName("diffox")}</option>
                  {products.map((one) => <option key={one} value={one}>{productName(one)}</option>)}
                </select>
              )}
          </Cell>
        )}
      </div>
      <div className="repo-set-skip">
        <span className="quiet-3">{t("settings.repos.skip")}</span>
        {item.stored.skip_branches.map((branch) => (
          <span key={branch} className="tag branch">
            <span className="mono">{branch}</span>
            {open && (
              <button type="button" aria-label={t("settings.repos.skip.remove", { repo, branch })}
                      onClick={() => save((held) => ({ skip_branches: held.stored.skip_branches.filter((one) => one !== branch) }))}>
                <CloseIcon />
              </button>
            )}
          </span>
        ))}
        {!open && item.stored.skip_branches.length === 0 && <span className="quiet-3">{t("settings.repos.skip.none")}</span>}
        {open && (
          <BranchField label={t("settings.repos.skip.label", { repo })} disabled={false}
                       add={(names) => save((held) => {
                         const next = withBranches(held.stored.skip_branches, names);
                         return next.length === held.stored.skip_branches.length ? null : { skip_branches: next };
                       })} />
        )}
      </div>
    </li>
  );
}

/**
 * The account's repositories, each with its own settings: whether its pull requests are reviewed without being asked,
 * whether its code is scanned, which product reviews it, and the branches to skip. NOTHING WAITS FOR A SAVE BUTTON: a
 * switch, a choice, a branch entered or taken off is saved as it is made. A COLUMN IS DRAWN ONLY WHERE THERE IS A CHOICE:
 * code scans where the server offers them to a repository here, products where the account is offered more than one.
 * A reader who may not write sees the same settings with nothing to press.
 */
export function RepositoriesCard({ list, writes, products, accountRuns, mention, run }: {
  list: RepositorySettingsList; writes: boolean; products: Product[]; accountRuns: Product; mention: string | null; run: Run;
}) {
  const add = githubAddress(list.add_repository_url);
  const scans = list.items.some((item) => item.code_scan_offered);
  const reached = list.items.filter((item) => item.accessible !== false);
  const everywhere = (names: string[]) => void run(async (desk) => {
    let touched = 0;
    for (const item of reached) {
      const saved = await saveRepository(desk, item.repository.id, (held) => {
        const next = withBranches(held.stored.skip_branches, names);
        return next.length === held.stored.skip_branches.length ? null : { skip_branches: next };
      });
      if (saved !== null) touched += 1;
    }
    const branches = names.join(", ");
    return touched === 0 ? t("settings.repos.saved.everyNone", { branches }) : t("settings.repos.saved.every", { branches, n: touched });
  });
  return (
    <section className="card settings-card" id="repositories" aria-labelledby="repositories-h">
      <div className="card-head">
        <div className="card-title">
          <h2 id="repositories-h">{t("settings.repos.title")}</h2>
          <span className="quiet-3">{t("settings.repos.count", { n: list.items.length })}</span>
        </div>
        {writes && add !== null && (
          <a className="button" href={add} target="_blank" rel="noreferrer">{t("settings.repos.add")}<OutIcon /></a>
        )}
      </div>
      <p className="quiet-3 settings-lead">
        {t("settings.repos.lead")}{mention !== null && ` ${t("settings.repos.lead.mention", { mention })}`}
        {" "}<span className="mono">release/*</span> {t("settings.repos.lead.star")}
      </p>
      {list.list_state !== "complete" && (
        <p className="notice" role="status">{t(list.list_state === "unreadable" ? "settings.repos.unreadable" : "settings.repos.cut")}</p>
      )}
      {list.items.length === 0 ? <p className="quiet card-empty">{t("settings.repos.none")}</p> : (
        <>
          <div className="repo-sets" data-scans={scans ? "" : undefined} data-products={products.length > 0 ? "" : undefined}>
            <div className="repo-sets-in">
              <div className="repo-set-line repo-set-head quiet-3" aria-hidden="true">
                <span>{t("settings.repos.col.repo")}</span>
                <span>{t("settings.repos.col.review")}</span>
                {scans && <span>{t("settings.repos.col.scan")}</span>}
                {products.length > 0 && <span>{t("settings.repos.col.product")}</span>}
              </div>
              <ul>
                {list.items.map((item) => (
                  <Row key={item.repository.id} item={item} writes={writes} scans={scans} products={products}
                       accountRuns={accountRuns} run={run} />
                ))}
              </ul>
            </div>
          </div>
          {writes && reached.length > 1 && (
            <div className="repo-set-every">
              <label htmlFor="every-branch">{t("settings.repos.every")}</label>
              <BranchField id="every-branch" disabled={false} add={everywhere} />
              <span className="quiet-3">{t("settings.repos.every.note", { n: reached.length })}</span>
            </div>
          )}
          <datalist id="usual-branches">{USUAL_BRANCHES.map((name) => <option key={name} value={name} />)}</datalist>
        </>
      )}
    </section>
  );
}
