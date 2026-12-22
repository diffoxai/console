import { Link, useNavigate, useSearchParams } from "react-router";
import { useFindings, useFindingSentences, useFindingSummary } from "../api/queries";
import type { FindingClass, FindingOutcome } from "../api/types";
import { useAccount } from "../app/Frame";
import { addressed, pageOf, Pager, RepositoryPicker, SearchBox } from "../app/listing";
import { Failed } from "../app/Load";
import { Period, periodOf } from "../app/Period";
import { FindingRows } from "../findings/FindingRows";
import { FindingStage } from "../findings/FindingStage";
import { Unfixed } from "../findings/Unfixed";
import { categoryOf } from "../home/FindingBlock";
import { ScreenShape, ShapeRows } from "../app/Shapes";
import { t } from "../i18n";

/** The class tabs and the outcomes the list offers, in the order it draws them, and how many findings a page holds. */
export const CLASSES: readonly ("all" | FindingClass)[] = ["all", "blocking", "minor", "suggestion"];
export const OUTCOMES: readonly FindingOutcome[] = ["unchanged", "changed", "open"];
export const PAGE_SIZE = 10;

/** The class the address asks for, or every class for anything else it says. */
export function classOf(asked: string | null): "" | FindingClass {
  return CLASSES.find((one): one is FindingClass => one !== "all" && one === asked) ?? "";
}

/** The outcome the address asks for, or every outcome for anything else it says. */
export function outcomeOf(asked: string | null): "" | FindingOutcome {
  return OUTCOMES.find((one) => one === asked) ?? "";
}

/**
 * The account's findings: the period and the repository above, the stage over them, what the team answered to the
 * ones that merged unchanged, and the list under its class tabs, its two pickers and its search. Everything asked for
 * is in the address (`?days=&repo=&class=&outcome=&category=&q=&page=&open=`), the finding that is open too: a link
 * to this screen can point at one finding. Whatever changes what is listed closes it.
 */
export function FindingsPage() {
  const account = useAccount();
  const navigate = useNavigate();
  const [asked] = useSearchParams();
  const days = periodOf(asked.get("days"));
  const repository = asked.get("repo") ?? "";
  const cls = classOf(asked.get("class"));
  const outcome = outcomeOf(asked.get("outcome"));
  const category = asked.get("category") ?? "";
  const q = asked.get("q") ?? "";
  const page = pageOf(asked.get("page"));
  const open = asked.get("open") ?? "";
  const summary = useFindingSummary(account.installation_id, days, repository);
  const list = useFindings(account.installation_id, { days, repository, cls, outcome, category, q, page, pageSize: PAGE_SIZE });
  const findings = list.data?.items ?? [];
  const sentences = useFindingSentences(account.installation_id, findings.map((one) => one.finding_ref));
  const sentenceOf = new Map((sentences.data?.items ?? []).map((one) => [one.finding_ref, one.sentence]));
  const counts = list.data?.counts ?? null;
  const offered = list.data?.repositories ?? null;
  const total = list.data?.total ?? null;
  const at = list.data?.page ?? page;
  const go = (changes: Record<string, string>) => void navigate({ search: addressed(asked, { open: "", ...changes }) });
  /** Opens a finding, or closes the one that is open: the page it is on stays, and the step is not one to go back over. */
  const toggle = (ref: string) => void navigate(
    { search: addressed(asked, { open: ref === open ? "" : ref, page: page === 1 ? "" : String(page) }) }, { replace: true });
  // THE CATEGORY THE ADDRESS NAMES IS ALWAYS A CHOICE, as the repository is, so the picker shows what the list reads.
  const categories = [...(counts?.categories ?? [])];
  if (category !== "" && !categories.some((one) => one.category === category)) categories.push({ category, count: 0 });
  const filtered = cls !== "" || outcome !== "" || category !== "" || q !== "";
  return (
    <>
      <header className="page-head">
        <div>
          <h1>{t("findings.title")}</h1>
          <p className="page-sub">{account.login}{offered !== null && `, ${t("reviews.repos", { n: offered.length })}`}</p>
        </div>
        <div className="page-tools">
          <RepositoryPicker offered={offered} chosen={repository} choose={(repo) => go({ repo })} />
          <Period days={days} to={(one) => addressed(asked, { open: "", days: String(one) })} />
        </div>
      </header>
      {summary.isPending ? <ScreenShape of="stage" />
        : summary.isError ? <Failed error={summary.error} retry={() => void summary.refetch()} />
          : <FindingStage summary={summary.data} />}
      {summary.data !== undefined && <div className="below"><Unfixed summary={summary.data} /></div>}
      <section className="card below" aria-label={t("findings.list")}>
        <div className="list-tools">
          <nav className="tabs" aria-label={t("findings.tabs")}>
            {CLASSES.map((one) => (
              <Link key={one} className="tab" to={{ search: addressed(asked, { open: "", class: one === "all" ? "" : one }) }}
                    aria-current={(one === "all" ? "" : one) === cls ? "true" : undefined}>
                {t(`findings.tab.${one}`)}
                {counts !== null && <span>{counts.classes[one]}</span>}
              </Link>
            ))}
          </nav>
          <div className="list-pickers">
            <select className="select" aria-label={t("findings.outcome.label")} value={outcome}
                    onChange={(changed) => go({ outcome: changed.target.value })}>
              <option value="">{t("findings.outcome.all")}</option>
              {OUTCOMES.map((one) => (
                <option key={one} value={one}>
                  {counts === null ? t(`findings.outcome.${one}`) : t("findings.option", { name: t(`findings.outcome.${one}`), n: counts.outcomes[one] })}
                </option>
              ))}
            </select>
            <select className="select" aria-label={t("findings.category.label")} value={category}
                    onChange={(changed) => go({ category: changed.target.value })}>
              <option value="">{t("findings.category.all")}</option>
              {categories.map((one) => (
                <option key={one.category} value={one.category}>
                  {t("findings.option", { name: categoryOf(one.category), n: one.count })}
                </option>
              ))}
            </select>
            <SearchBox label={t("findings.search")} q={q} search={(said) => go({ q: said })} />
          </div>
        </div>
        {list.isPending ? <ShapeRows n={8} />
          : list.isError ? <Failed error={list.error} retry={() => void list.refetch()} />
            : total === null ? <p className="quiet-3 card-empty" role="status">{t("findings.unread")}</p>
              : findings.length === 0
                ? <p className="quiet-3 card-empty">{t(filtered ? "findings.empty.filtered" : "findings.empty", { days })}</p>
                : (
                  <>
                    <div className="finding-head quiet-3" aria-hidden="true">
                      <span className="sev">{t("findings.col.class")}</span>
                      <span className="grow">{t("findings.col.finding")}</span>
                      <span className="finding-meta">
                        <span>{t("findings.col.category")}</span><span>{t("findings.col.pull")}</span>
                        <span>{t("findings.col.end")}</span><span className="row-date">{t("findings.col.date")}</span><span />
                      </span>
                    </div>
                    <FindingRows installationId={account.installation_id} findings={findings} sentences={sentenceOf}
                                 open={open} toggle={toggle} />
                    <Pager at={at} pages={list.data?.pages ?? null} shown={findings.length} total={total} size={PAGE_SIZE}
                           to={(one) => addressed(asked, { open: "", page: one === 1 ? "" : String(one) })} />
                  </>
                )}
      </section>
    </>
  );
}
