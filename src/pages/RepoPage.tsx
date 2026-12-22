import { Link, useParams, useSearchParams } from "react-router";
import { ApiProblem } from "../api/problem";
import { useDiarySummary, useInsight, useRepositoryRow, useShipped, useTimeline } from "../api/queries";
import { useAccount } from "../app/Frame";
import { OutIcon } from "../app/icons";
import { Failed } from "../app/Load";
import { Period, periodOf } from "../app/Period";
import { ScreenShape } from "../app/Shapes";
import { t } from "../i18n";
import { dayOf } from "../i18n/numbers";
import { Health } from "../repo/Health";
import { AreasCard, FilesCard, PeopleCard } from "../repo/Places";
import { RepoNotes } from "../repo/RepoNotes";
import { RepoStage } from "../repo/RepoStage";
import { Shipped } from "../repo/Shipped";
import { PAGE_SIZE } from "./RepoLogPage";

/**
 * One repository: what merged in the period and of what kind, how the work is going, where it landed and who made it.
 * EVERY PART IS AN ANSWER THE SERVER ALREADY GIVES OF ONE REPOSITORY: its own row of the diary, the repository log's
 * dots, the summary's notes, what each release carried out, and Analiz's health, areas, files and people. The row decides the page: a repository the reader's list does
 * not offer is said to be none of theirs, and one with nothing in the period and the one before says so. Each card
 * under the stage is its own read, and one that is on its way or failed is simply not there yet.
 */
export function RepoPage() {
  const account = useAccount();
  const { owner = "", name = "" } = useParams();
  const [asked] = useSearchParams();
  const days = periodOf(asked.get("days"));
  const repository = `${owner}/${name}`;
  const whole = useRepositoryRow(account.installation_id, days, repository);
  const timeline = useTimeline(account.installation_id, { days, repository, kind: "", rule: "", q: "", page: 1, pageSize: PAGE_SIZE });
  const health = useInsight(account.installation_id, "health", days, repository);
  const areas = useInsight(account.installation_id, "areas", days, repository);
  const files = useInsight(account.installation_id, "files", days, repository);
  const people = useInsight(account.installation_id, "people", days, repository);
  const summary = useDiarySummary(account.installation_id, days, repository);
  const shipped = useShipped(account.installation_id, days, repository);
  const back = <Link className="back quiet-3" to={`/a/${account.installation_id}/repos?days=${days}`}>{t("repo.back")}</Link>;
  const row = whole.data?.repositories?.[0];
  const window = whole.data?.window ?? null;
  // A REPOSITORY THE READER'S LIST DOES NOT OFFER: the server refuses its name as it refuses one that does not exist.
  const unknown = whole.error instanceof ApiProblem && whole.error.status === 400;
  return (
    <>
      {back}
      <header className="page-head">
        <div>
          <h1 className="mono-title">{repository}</h1>
          <p className="page-sub">
            {window !== null && `${dayOf(window.from)} – ${dayOf(window.to)}`}
            {row !== undefined && row.releases.newest !== null && `, ${t(row.releases.newest.tag === null ? "repos.row.release.plain" : "repos.row.release", {
              tag: row.releases.newest.tag ?? "", date: dayOf(row.releases.newest.at.slice(0, 10)),
            })}`}
          </p>
        </div>
        <div className="head-acts">
          <Period days={days} to={(one) => `?days=${one}`} />
          <Link className="button" to={`/a/${account.installation_id}/log?days=${days}&repo=${encodeURIComponent(repository)}`}>{t("nav.repolog")}</Link>
          <a className="button" href={`https://github.com/${owner}/${name}`} target="_blank" rel="noreferrer">
            {t("repo.github")}{" "}<span className="sr">{t("menu.newTab")}</span><OutIcon />
          </a>
        </div>
      </header>
      {whole.isPending ? <ScreenShape of="stage-rows-list" />
        : unknown ? <p className="notice" role="status">{t("repo.unknown")}</p>
          : whole.isError ? <Failed error={whole.error} retry={() => void whole.refetch()} />
            : whole.data.state !== "ok" ? <section className="stage unread" aria-label={t("repo.stage.label")}><p role="status">{t(`repos.state.${whole.data.state}`)}</p></section>
              : row === undefined ? <p className="notice" role="status">{t("repo.quiet", { days })}</p>
                : (
                  <>
                    <RepoStage whole={whole.data} row={row} timeline={timeline.isError ? undefined : timeline.data} />
                    {summary.data !== undefined && (summary.data.attention ?? []).length > 0 && (
                      <div className="below"><RepoNotes answer={summary.data} installationId={account.installation_id} repository={repository} days={days} /></div>
                    )}
                    {shipped.data !== undefined && <div className="below"><Shipped answer={shipped.data} installationId={account.installation_id} repository={repository} days={days} /></div>}
                    {health.data !== undefined && <div className="below"><Health answer={health.data} /></div>}
                    <div className="two">
                      {areas.data !== undefined && <div className="wide"><AreasCard answer={areas.data} /></div>}
                      {people.data !== undefined && <div className="narrow"><PeopleCard answer={people.data} /></div>}
                    </div>
                    {files.data !== undefined && <div className="below"><FilesCard answer={files.data} /></div>}
                  </>
                )}
    </>
  );
}
