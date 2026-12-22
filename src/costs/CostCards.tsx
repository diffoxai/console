import type { ReactNode } from "react";
import { Link } from "react-router";
import { pullKey, usePullTitles } from "../api/queries";
import type { CostKind, CostRow, Costs, CostSum, Product } from "../api/types";
import { RightIcon } from "../app/icons";
import { t } from "../i18n";
import { percent } from "../i18n/numbers";
import { repoAddress } from "../repo/address";
import { personAddress } from "../team/team";
import { KINDS } from "./chart";
import { dollars, eachOf, shareOf, sumOf } from "./money";

/** A sum and, under it, how many jobs it is; a dash where the line has none of that kind. */
function Cell({ sum, kind }: { sum: CostSum; kind: CostKind }) {
  if (sum.n === 0) return <span className="repo-big quiet-3">—</span>;
  return <><span className="repo-big">{sumOf(sum)}</span><span className="quiet-3 repo-small">{t(`costs.count.${kind}`, { n: sum.n })}</span></>;
}

/** A share of the whole as a bar and its percent; none of a sum that is not known. */
function Share({ part, whole }: { part: number | null; whole: number | null }) {
  const share = part === null || whole === null ? null : shareOf(part, whole);
  return (
    <span className="cost-share">
      <span className="cost-track" aria-hidden="true"><i style={{ width: `${share ?? 0}%` }} /></span>
      <span className="quiet-3">{share === null ? "—" : percent(share)}</span>
    </span>
  );
}

/** The kinds a table gives a column: the change summaries only where the period has one. */
function columnsOf(costs: Costs): CostKind[] {
  return KINDS.filter((kind) => kind !== "summaries" || (costs.kinds?.summaries.n ?? 0) > 0);
}

/**
 * Repository by repository: each kind of work's cost where it was done, the repository's whole and its share of the
 * period. THE DEAREST FIRST, because this table is about where the money went; the line under them is the period's
 * whole, so the column above adds up to it.
 */
export function CostRepos({ costs, installationId }: { costs: Costs; installationId: number }) {
  const rows = costs.repositories;
  const total = costs.total;
  const kinds = costs.kinds;
  if (rows === null || total === null || kinds === null || rows.length === 0) return null;
  const columns = columnsOf(costs);
  return (
    <section className="card" aria-labelledby="cost-repos-h">
      <div className="card-head">
        <h2 id="cost-repos-h">{t("costs.repos.title")}</h2>
        <span className="quiet-3">{t("costs.repos.sub")}</span>
      </div>
      <div className="wide-box">
        <table className="repo-table cost-table">
          <thead>
            <tr>
              <th scope="col">{t("costs.col.repository")}</th>
              {columns.map((kind) => <th key={kind} scope="col">{t(`costs.col.${kind}`)}</th>)}
              <th scope="col">{t("costs.col.total")}</th>
              <th scope="col">{t("costs.col.share")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.repository.full_name}>
                <th scope="row">
                  <Link className="repo-name" to={repoAddress(installationId, row.repository.full_name, costs.days)}>
                    <span className="mono">{row.repository.full_name}</span>
                  </Link>
                </th>
                {columns.map((kind) => <td key={kind}><Cell sum={row[kind]} kind={kind} /></td>)}
                <td><span className="repo-big">{sumOf(row.total)}</span></td>
                <td><Share part={row.total.usd} whole={total.usd} /></td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">{t("costs.row.all")}</th>
              {columns.map((kind) => <td key={kind}>{sumOf(kinds[kind])}</td>)}
              <td>{sumOf(total)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

/** What a line of the people's table did, in words: "3 inceleme, 2 soru". */
function workOf(row: CostRow): string {
  return KINDS.filter((kind) => row[kind].n > 0).map((kind) => t(`costs.count.${kind}`, { n: row[kind].n })).join(", ");
}

/** The work that is not a review: questions, scans and the diary's sentences, as one sum. */
function restOf(row: CostRow): CostSum {
  const parts = KINDS.filter((kind) => kind !== "reviews").map((kind) => row[kind]);
  // UNKNOWN WHERE NOT ONE JOB OF THEM WAS PRICED, as the server says a sum: a kind with no job is a measured nothing and
  // says nothing about the others
  const priced = parts.filter((one) => one.n > 0 && one.usd !== null);
  const n = parts.reduce((count, one) => count + one.n, 0);
  return { usd: n > 0 && priced.length === 0 ? null : priced.reduce((sum, one) => sum + (one.usd ?? 0), 0), n,
           at_least: parts.some((one) => one.at_least) };
}

function PersonLine({ name, row, sub }: { name: ReactNode; row: CostRow; sub?: string }) {
  const rest = restOf(row);
  return (
    <tr>
      <th scope="row">{name}{sub !== undefined && <span className="quiet-3 repo-small">{sub}</span>}</th>
      <td><span className="cost-work">{workOf(row)}</span></td>
      <td>{row.reviews.n === 0 ? <span className="quiet-3">—</span> : sumOf(row.reviews)}</td>
      <td>{rest.n === 0 ? <span className="quiet-3">—</span> : sumOf(rest)}</td>
      <td><span className="repo-big">{sumOf(row.total)}</span></td>
    </tr>
  );
}

/**
 * Person by person, BY NAME AND NEVER BY WHAT THEY COST: this is where the money went,
 * not a table of who spent it. A job is its pull request's author's, its asker's, or its requester's. Under the people,
 * what is nobody's by name, each said as what it is: automatic accounts, the account's own work, and reviews whose author
 * the diary could not read.
 */
export function CostPeople({ costs, installationId }: { costs: Costs; installationId: number }) {
  const people = costs.people;
  if (people === null) return null;
  const others = (["automatic", "account", "unnamed"] as const).filter((word) => costs[word] !== null);
  if (people.length === 0 && others.length === 0) return null;
  const named = [...people].sort((a, b) => a.login.localeCompare(b.login, "en", { sensitivity: "base", numeric: true }));
  return (
    <section className="card" aria-labelledby="cost-people-h">
      <div className="card-head">
        <h2 id="cost-people-h">{t("costs.people.title")}</h2>
        <span className="quiet-3">{t("costs.people.sub")}</span>
      </div>
      <div className="wide-box">
        <table className="repo-table cost-table people">
          <thead>
            <tr>
              <th scope="col">{t("costs.col.person")}</th>
              <th scope="col">{t("costs.col.work")}</th>
              <th scope="col">{t("costs.col.reviews")}</th>
              <th scope="col">{t("costs.col.rest")}</th>
              <th scope="col">{t("costs.col.total")}</th>
            </tr>
          </thead>
          <tbody>
            {named.map((row) => (
              <PersonLine key={row.login} row={row}
                          name={<Link className="repo-name" to={personAddress(installationId, row.login, costs.days)}><span className="mono">{row.login}</span></Link>} />
            ))}
            {others.map((word) => {
              const row = costs[word];
              return row === null ? null
                : <PersonLine key={word} row={row} name={<span className="cost-other">{t(`costs.row.${word}`)}</span>} sub={t(`costs.row.${word}.sub`)} />;
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** A product's name as the customer chooses between them. */
function productName(product: Product): string {
  return t(`costs.product.${product}`);
}

/**
 * The period's dearest reviews, the dearest first: the ones a team asks about first. A row opens the review. Its title
 * is read live from GitHub as the person reading, as every list of pull requests reads one; until then, or where GitHub
 * gives none, it stands on the pull request's own name.
 */
export function CostDearest({ costs, installationId }: { costs: Costs; installationId: number }) {
  const dear = costs.dearest ?? [];
  const titles = usePullTitles(installationId, dear.map((one) => ({ repository: one.repository.full_name, pr: one.pr })));
  const titleOf = new Map((titles.data?.items ?? []).map((one) => [pullKey(one), one.title]));
  if (dear.length === 0) return null;
  return (
    <section className="card" aria-labelledby="cost-dear-h">
      <div className="card-head">
        <h2 id="cost-dear-h">{t("costs.dear.title")}</h2>
        <span className="quiet-3">{t("costs.dear.sub", { n: dear.length })}</span>
      </div>
      <ul className="rows">
        {dear.map((one) => {
          const name = pullKey({ repository: one.repository.full_name, pr: one.pr });
          const title = titleOf.get(name);
          const size = [one.lines === null ? "" : t("costs.dear.lines", { n: one.lines }),
                        one.files === null ? "" : t("costs.dear.files", { n: one.files })].filter((words) => words !== "").join(", ");
          return (
            <li key={one.review_id}>
              <Link className="t recent-row" to={`/a/${installationId}/reviews/${encodeURIComponent(one.review_id)}`}>
                <span className="grow">
                  <span className="row-title">{title ?? name}</span>
                  <span className="row-sub">
                    {title !== null && title !== undefined && <><span className="mono">{name}</span>{", "}</>}
                    {productName(one.product)}{size !== "" && `, ${size}`}
                  </span>
                </span>
                <span className="cost-meta">
                  <span className="cost-amount">{sumOf(one)}</span>
                  <RightIcon />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The reviews by the product they ran as: each one's cost, its share of the reviews', and what one cost on average. */
export function CostProducts({ costs }: { costs: Costs }) {
  const products = costs.products;
  const reviews = costs.kinds?.reviews;
  if (products === null || reviews === undefined || reviews.n === 0) return null;
  return (
    <section className="card" aria-labelledby="cost-products-h">
      <div className="card-head">
        <h2 id="cost-products-h">{t("costs.products.title")}</h2>
        <span className="quiet-3">{t("costs.products.sub")}</span>
      </div>
      <ul className="rows">
        {(["diffox", "ultra"] as const).map((product) => {
          const sum = products[product];
          return (
            <li key={product} className="cost-product">
              <div className="cost-product-head"><span className="row-title">{productName(product)}</span><span className="cost-amount">{sumOf(sum)}</span></div>
              <Share part={sum.usd} whole={reviews.usd} />
              <span className="row-sub">{sum.n === 0 ? t("costs.products.none")
                : eachOf(sum) === null ? t("costs.count.reviews", { n: sum.n })
                  : t("costs.products.each", { n: sum.n, usd: dollars(eachOf(sum) ?? 0) })}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
