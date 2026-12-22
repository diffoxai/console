import { Link, useNavigate, useSearchParams } from "react-router";
import { useSecurity } from "../api/queries";
import type { SecurityKind } from "../api/types";
import { useAccount } from "../app/Frame";
import { addressed, RepositoryPicker } from "../app/listing";
import { Failed } from "../app/Load";
import { ScreenShape, ShapeRows } from "../app/Shapes";
import { t } from "../i18n";
import { dayOf } from "../i18n/numbers";
import { SecurityActions } from "../security/Actions";
import { KINDS, lastChecked } from "../security/cells";
import { ProblemPane } from "../security/ProblemPane";
import { SecurityStage } from "../security/SecurityStage";
import { kindOf, placeOf, severityOf, titleOf } from "../security/words";

/** The kind the address asks for, or every kind for anything else it says. */
export function kindAsked(asked: string | null): "" | SecurityKind {
  return KINDS.find((one) => one === asked) ?? "";
}

/**
 * The account's security checks: each repository's checks as a table on the stage, the open problems with the gravest
 * first under a tab a kind, and beside them the one that is chosen, whole. THE STAGE IS ALWAYS THE WHOLE PICTURE of
 * the repository asked: a kind's tab narrows the list alone, so the list is read apart from it. What is asked for is
 * in the address (`?repo=&kind=&problem=`). A CHECK OR A SCAN IS STARTED FOR THE ONE REPOSITORY THE SCREEN IS NARROWED
 * TO (`SecurityActions`), and a code scan's issue is closed from its own pane.
 */
export function SecurityPage() {
  const account = useAccount();
  const navigate = useNavigate();
  const [asked] = useSearchParams();
  const repository = asked.get("repo") ?? "";
  const kind = kindAsked(asked.get("kind"));
  const whole = useSecurity(account.installation_id, repository, "");
  const narrowed = useSecurity(account.installation_id, repository, kind);
  const list = kind === "" ? whole : narrowed;
  const security = whole.data;
  const problems = list.data?.problems ?? null;
  const items = problems?.items ?? [];
  const chosen = asked.get("problem") ?? "";
  // THE FIRST OF THE LIST IS OPEN WHERE THE ADDRESS NAMES NONE, so the pane is never empty beside a list of problems.
  const shown = chosen !== "" ? chosen : (items[0]?.problem_id ?? "");
  // EVERY OPEN PROBLEM IS IN HAND only where the whole list fits the one page the stage asked for.
  const known = security?.problems !== null && security?.problems !== undefined && security.problems.total <= security.problems.items.length
    ? security.problems.items : null;
  const last = security === undefined ? null : lastChecked(security.repositories);
  const go = (changes: Record<string, string>) => void navigate({ search: addressed(asked, { problem: "", ...changes }) });
  const row = security?.repositories.find((one) => one.repository.full_name === repository) ?? null;
  return (
    <>
      <header className="page-head">
        <div>
          <h1>{t("security.title")}</h1>
          <p className="page-sub">
            {account.login}
            {security !== undefined && security.state === "ok" && `, ${t("reviews.repos", { n: security.repositories.length })}`}
            {last !== null && `, ${t("security.lastChecked", { date: dayOf(last.slice(0, 10)) })}`}
          </p>
        </div>
        <div className="page-tools">
          <RepositoryPicker offered={security?.repositories_offered ?? null} chosen={repository} choose={(repo) => go({ repo })} />
        </div>
      </header>
      {whole.isPending ? <ScreenShape of="stage-two" />
        : whole.isError ? <Failed error={whole.error} retry={() => void whole.refetch()} />
          : whole.data.state !== "ok"
            ? <section className="stage unread" aria-label={t("security.label")}><p role="status">{t(`security.state.${whole.data.state}`)}</p></section>
            : (
              <>
                <SecurityActions key={repository} installationId={account.installation_id} row={row} />
                <SecurityStage security={whole.data} known={known} />
                <div className="two">
                  <section className="card wide" aria-labelledby="problems-h">
                    <div className="card-head">
                      <div className="card-title"><h2 id="problems-h">{t("security.problems")}</h2><span className="quiet-3">{t("security.problems.sub")}</span></div>
                      <nav className="tabs" aria-label={t("security.tabs")}>
                        {(["", ...KINDS] as const).filter((one) => one === "" || whole.data.tabs?.[one] !== undefined).map((one) => (
                          <Link key={one} className="tab" to={{ search: addressed(asked, { problem: "", kind: one }) }}
                                aria-current={one === kind ? "true" : undefined}>
                            {one === "" ? t("security.tab.all") : kindOf(one)}
                            <span>{one === "" ? whole.data.tabs?.all : whole.data.tabs?.[one]}</span>
                          </Link>
                        ))}
                      </nav>
                    </div>
                    {list.isPending ? <ShapeRows n={6} />
                      : list.isError ? <Failed error={list.error} retry={() => void list.refetch()} />
                        : items.length === 0 ? <p className="quiet-3 card-empty">{t(kind === "" ? "security.none" : "security.none.filtered")}</p>
                          : (
                            <>
                              <ul className="rows">
                                {items.map((one) => {
                                  const title = titleOf(one.title);
                                  return (
                                    <li key={one.problem_id}>
                                      <Link className="t problem-row" to={{ search: addressed(asked, { problem: one.problem_id }) }} replace
                                            aria-current={one.problem_id === shown ? "true" : undefined} aria-label={t("security.row", { title })}>
                                        <i className={`mark ${one.severity === "critical" ? "critical" : "warn"}`} aria-hidden="true" />
                                        <span className="grow">
                                          <span className="row-title wrap">{title}</span>
                                          <span className="row-sub">
                                            <span className="mono">{placeOf(one.place)}</span>, <span className="mono">{one.repository.full_name}</span>
                                            {", "}{kindOf(one.kind)}, {severityOf(one.severity)}
                                          </span>
                                        </span>
                                        <span className="row-date">{one.seen_at === null ? "" : dayOf(one.seen_at.slice(0, 10))}</span>
                                      </Link>
                                    </li>
                                  );
                                })}
                              </ul>
                              {problems !== null && problems.total > items.length
                                && <p className="quiet-3 card-empty">{t("security.more", { shown: items.length, total: problems.total })}</p>}
                            </>
                          )}
                  </section>
                  <section className="card narrow" aria-label={t("security.selected")}>
                    <ProblemPane installationId={account.installation_id} problemId={shown} closed={() => go({})} />
                  </section>
                </div>
              </>
            )}
    </>
  );
}
