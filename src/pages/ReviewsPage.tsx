import { Link, useNavigate, useSearchParams } from "react-router";
import { pullKey, usePulls, usePullSummary, usePullTitles } from "../api/queries";
import type { PullTab } from "../api/types";
import { useAccount } from "../app/Frame";
import { addressed, pageOf, Pager, RepositoryPicker, SearchBox } from "../app/listing";
import { Failed } from "../app/Load";
import { Period, periodOf } from "../app/Period";
import { useServices } from "../app/services";
import { ExportButton } from "../exports/Export";
import { browserSave, reviewsSheet, SHEET_NAME } from "../exports/exports";
import { ScreenShape, ShapeRows } from "../app/Shapes";
import { t } from "../i18n";
import { dayOf } from "../i18n/numbers";
import { PullRows } from "../reviews/PullRows";
import { PullStage } from "../reviews/PullStage";

/** The tabs the list offers, in the order it draws them, and how many pull requests a page holds. */
export const TABS: readonly PullTab[] = ["all", "open", "critical", "unchanged", "partial"];
export const PAGE_SIZE = 10;

export { addressed, pageOf };

/** The tab the address asks for, or every pull request for anything else it says. */
export function tabOf(asked: string | null): PullTab {
  return TABS.find((one) => one === asked) ?? "all";
}

/**
 * The account's reviews, one row a pull request: the period and the repository above, the stage over them, and the
 * list under its tabs and its search. EVERYTHING ASKED FOR IS IN THE ADDRESS (`?days=&repo=&tab=&q=&page=`), so a link
 * to this screen is a link to what it showed.
 */
export function ReviewsPage() {
  const account = useAccount();
  const { api, save } = useServices();
  const navigate = useNavigate();
  const [asked] = useSearchParams();
  const days = periodOf(asked.get("days"));
  const repository = asked.get("repo") ?? "";
  const tab = tabOf(asked.get("tab"));
  const q = asked.get("q") ?? "";
  const page = pageOf(asked.get("page"));
  const summary = usePullSummary(account.installation_id, days, repository);
  const list = usePulls(account.installation_id, { days, repository, tab, q, page, pageSize: PAGE_SIZE });
  const pulls = list.data?.items ?? [];
  const titles = usePullTitles(account.installation_id, pulls.map((one) => ({ repository: one.repository.full_name, pr: one.pr })));
  const titleOf = new Map((titles.data?.items ?? []).map((one) => [pullKey(one), one.title]));
  const drawn = summary.data?.by_day;
  const today = drawn === null || drawn === undefined ? undefined : drawn[drawn.length - 1]?.day;
  const range = drawn !== null && drawn !== undefined && drawn.length > 0
    ? `${dayOf(drawn[0]?.day ?? "")} – ${dayOf(today ?? "")}, ` : "";
  const offered = list.data?.repositories ?? null;
  const total = list.data?.total ?? null;
  const pages = list.data?.pages ?? null;
  const at = list.data?.page ?? page;
  const go = (changes: Record<string, string>) => void navigate({ search: addressed(asked, changes) });
  return (
    <>
      <header className="page-head">
        <div>
          <h1>{t("reviews.title")}</h1>
          <p className="page-sub">
            {range}{account.login}{offered !== null && `, ${t("reviews.repos", { n: offered.length })}`}
          </p>
        </div>
        <div className="page-tools">
          <RepositoryPicker offered={offered} chosen={repository} choose={(repo) => go({ repo })} />
          <Period days={days} to={(one) => addressed(asked, { days: String(one) })} />
          <ExportButton label={t("export.csv")} working={t("export.csv.working")} make={async () => {
            // THE SERVER'S OWN SHEET of the period's reviews, under the repository and the search asked, handed over as it came
            const sheet = await reviewsSheet(api, account.installation_id, { days, repository, q });
            (save ?? browserSave)(sheet.name ?? SHEET_NAME, sheet.text, sheet.type);
            // A SHEET OF A LIST GITHUB CUT SHORT lacks the reviews of the repositories that were not read: handed over, and said
            return sheet.scope === "cut" ? { partial: t("export.csv.cut") } : t("export.csv.done");
          }} />
        </div>
      </header>
      {summary.isPending ? <ScreenShape of="stage" />
        : summary.isError ? <Failed error={summary.error} retry={() => void summary.refetch()} />
          : <PullStage summary={summary.data} />}
      <section className="card below" aria-label={t("pulls.list")}>
        <div className="list-tools">
          <nav className="tabs" aria-label={t("pulls.tabs")}>
            {TABS.map((one) => (
              <Link key={one} className="tab" to={{ search: addressed(asked, { tab: one === "all" ? "" : one }) }}
                    aria-current={one === tab ? "true" : undefined}>
                {t(`pulls.tab.${one}`)}
                {list.data?.tabs !== null && list.data?.tabs !== undefined && <span>{list.data.tabs[one]}</span>}
              </Link>
            ))}
          </nav>
          <SearchBox label={t("pulls.search")} q={q} search={(said) => go({ q: said })} />
        </div>
        {list.isPending ? <ShapeRows n={8} />
          : list.isError ? <Failed error={list.error} retry={() => void list.refetch()} />
            : total === null ? <p className="quiet-3 card-empty" role="status">{t("pulls.unread")}</p>
              : pulls.length === 0
                ? <p className="quiet-3 card-empty">{t(tab === "all" && q === "" ? "pulls.empty" : "pulls.empty.filtered", { days })}</p>
                : (
                  <>
                    <div className="pull-head quiet-3" aria-hidden="true">
                      <span className="grow">{t("pulls.col.pull")}</span>
                      <span className="pull-meta">
                        <span>{t("pulls.col.found")}</span><span>{t("pulls.col.end")}</span>
                        <span className="row-date">{t("pulls.col.last")}</span><span />
                      </span>
                    </div>
                    <PullRows pulls={pulls} titles={titleOf} today={today}
                              to={(reviewId) => `/a/${account.installation_id}/reviews/${encodeURIComponent(reviewId)}`} />
                    <Pager at={at} pages={pages} shown={pulls.length} total={total} size={PAGE_SIZE}
                           to={(one) => addressed(asked, { page: one === 1 ? "" : String(one) })} />
                  </>
                )}
      </section>
    </>
  );
}
