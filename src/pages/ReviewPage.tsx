import { Link, useParams } from "react-router";
import { pullKey, useFindingLines, useFindingSentences, usePullTitles, useReview, useReviewFindings } from "../api/queries";
import { ApiProblem } from "../api/problem";
import type { ReviewDetail, ReviewFinding } from "../api/types";
import { useAccount } from "../app/Frame";
import { OutIcon } from "../app/icons";
import { Failed } from "../app/Load";
import type { FindingKind } from "../findings/bars";
import { endOf } from "../findings/FindingRows";
import { FindingBlock, githubAddress } from "../home/FindingBlock";
import { ScreenShape, ShapeRows } from "../app/Shapes";
import { t } from "../i18n";
import type { tr } from "../i18n/tr";
import { dayOf, duration } from "../i18n/numbers";

/** As many files as one read of a review's lines asks for: the most the server reads in one call. */
export const LINES_FILES_MOST = 25;

/** Why a review ended without running, in the console's words; one the console does not know says only that it did. */
const STOPPED: Record<string, keyof typeof tr> = {
  paused: "review.stopped.paused", limit_reached: "review.stopped.limit_reached", newer_commit: "review.stopped.newer_commit",
  nothing_to_review: "review.stopped.nothing_to_review", did_not_finish: "review.stopped.did_not_finish",
  account_not_enabled: "review.stopped.account_not_enabled", already_reviewed: "review.stopped.already_reviewed",
  key_refused: "review.stopped.key_refused", key_no_credit: "review.stopped.key_no_credit", no_key: "review.stopped.no_key",
  could_not_publish: "review.stopped.could_not_publish", nothing_posted: "review.stopped.nothing_posted",
};

/** The findings whose lines are asked for: every one, while their files are no more than one read takes. */
export function linesAsked(findings: ReviewFinding[]): string[] {
  const files: string[] = [];
  const refs: string[] = [];
  for (const finding of findings) {
    if (!files.includes(finding.file)) {
      if (files.length === LINES_FILES_MOST) continue;
      files.push(finding.file);
    }
    refs.push(finding.finding_ref);
  }
  return refs;
}

/** What a finding's reactions say, as the reaction scan last read them; nothing where no scan has read the comment. */
function reactionsOf(finding: ReviewFinding): string {
  const { up, down } = finding.reactions;
  if (up === null && down === null) return "";
  const said = [(up ?? 0) > 0 ? t("findings.up", { n: up ?? 0 }) : "", (down ?? 0) > 0 ? t("findings.down", { n: down ?? 0 }) : ""]
    .filter((words) => words !== "");
  return said.length > 0 ? said.join(", ") : t("findings.noReaction");
}

/** The review in a line, and what stands behind the line. */
function Stage({ review, findings }: { review: ReviewDetail; findings: ReviewFinding[] }) {
  const kinds = findings.map((one) => endOf(one).kind);
  const count = (kind: FindingKind) => kinds.filter((one) => one === kind).length;
  const unchanged = count("critical") + count("unchanged");
  const head = review.state === "stopped" ? t("review.head.stopped")
    : review.state === "running" ? t("review.head.running")
      : findings.length === 0 ? t("review.head.none")
        : count("critical") > 0 ? t("review.head.critical", { n: count("critical") })
          : unchanged > 0 ? t("review.head.unchanged", { n: unchanged })
            : t("review.head.posted", { n: findings.length });
  const because = review.stopped_because === null ? "" : t(STOPPED[review.stopped_because] ?? "review.stopped.nothing_posted");
  const parts = [
    review.state === "stopped" ? because : "",
    review.state === "partial" ? t("review.partial") : "",
    count("fixed") > 0 ? t("review.part.fixed", { n: count("fixed") }) : "",
    findings.length > 0 && unchanged > 0 && count("critical") > 0 && count("unchanged") > 0 ? t("review.part.unchanged", { n: unchanged }) : "",
    count("open") > 0 ? t("review.part.open", { n: count("open") }) : "",
    count("other") > 0 ? t("review.part.other", { n: count("other") }) : "",
    review.posted.positive_reactions !== null && review.posted.positive_reactions > 0 ? t("review.reactions", { n: review.posted.positive_reactions }) : "",
    findings.length > 0 ? t("review.note") : "",
  ].filter((words) => words !== "");
  return (
    <section className="stage review-stage" aria-label={t("review.stage")}>
      {findings.length > 0 && (
        <span className="review-squares" aria-hidden="true">{kinds.map((kind, at) => <i key={at} className={`mark bar ${kind}`} />)}</span>
      )}
      <div>
        <div className="review-head">{head}</div>
        {parts.length > 0 && <div className="review-parts">{parts.join(", ")}</div>}
      </div>
    </section>
  );
}

/**
 * One review: which pull request, how it ended in a line with a square a finding, and each finding as it is drawn
 * everywhere, with its sentence and its lines read live from GitHub. A review that ended without running says why,
 * and says nothing about findings. A review that is not there for the reader is said as that, with the way back.
 */
export function ReviewPage() {
  const account = useAccount();
  const { reviewId = "" } = useParams();
  const review = useReview(account.installation_id, reviewId);
  const found = useReviewFindings(account.installation_id, reviewId);
  const findings = found.data?.items ?? [];
  const refs = findings.map((one) => one.finding_ref);
  const sentences = useFindingSentences(account.installation_id, refs);
  const lines = useFindingLines(account.installation_id, linesAsked(findings));
  const pull = review.data === undefined ? [] : [{ repository: review.data.repository.full_name, pr: review.data.pr }];
  const titles = usePullTitles(account.installation_id, pull);
  const back = <Link className="back" to={`/a/${account.installation_id}/reviews`}>{t("review.back")}</Link>;
  if (review.isPending) return <>{back}<ScreenShape of="review" /></>;
  if (review.isError) {
    if (review.error instanceof ApiProblem && review.error.status === 404) {
      return (
        <>
          {back}
          <header className="page-head"><div><h1>{t("review.missing.title")}</h1><p className="page-sub">{t("review.missing.lead")}</p></div></header>
        </>
      );
    }
    return <>{back}<Failed error={review.error} retry={() => void review.refetch()} /></>;
  }
  const one = review.data;
  const name = `${one.repository.full_name}#${one.pr}`;
  // THE TITLE OF THIS PULL REQUEST, found by its repository and number: an answer that names another one is not its title.
  const title = titles.data?.items.find((item) => pullKey(item) === name)?.title ?? null;
  const address = githubAddress(one.pr_url);
  const took = one.took_s === null ? null : duration(one.took_s);
  const calls = one.details.model_calls;
  const details = [
    one.product,
    took === null ? "" : t(`duration.${took.unit}`, { n: took.n }),
    calls === null ? "" : t(calls.at_least ? "review.calls.atLeast" : "review.calls", { n: calls.count }),
  ].filter((words) => words !== "");
  return (
    <>
      {back}
      <header className="page-head">
        <div>
          <h1>{title ?? name}</h1>
          <dl className="review-meta">
            <div><dt>{t("review.repository")}</dt><dd className="mono">{one.repository.full_name}</dd></div>
            <div><dt>{t("review.pr")}</dt><dd className="mono">#{one.pr}</dd></div>
            <div><dt>{t("review.date")}</dt><dd>{dayOf(one.created_at.slice(0, 10))}</dd></div>
            {one.head_sha !== null && <div><dt>{t("review.commit")}</dt><dd className="mono">{one.head_sha.slice(0, 7)}</dd></div>}
          </dl>
        </div>
        {address !== null && (
          <a className="button" href={address} target="_blank" rel="noreferrer">
            {t("review.pull")}{" "}<span className="sr">{t("menu.newTab")}</span><OutIcon />
          </a>
        )}
      </header>
      {found.isPending ? <ShapeRows n={4} />
        : found.isError ? <Failed error={found.error} retry={() => void found.refetch()} />
          : (
            <>
              <Stage review={one} findings={findings} />
              {findings.length > 0 && (
                <section className="card below" aria-label={t("review.findings")}>
                  {findings.map((finding) => {
                    const reactions = reactionsOf(finding);
                    return (
                      <article key={finding.finding_ref} className="review-finding">
                        <FindingBlock severity={finding.severity} category={finding.category} path={finding.file} line={finding.line}
                                      commentUrl={finding.comment_url}
                                      sentence={sentences.data?.items.find((item) => item.finding_ref === finding.finding_ref)?.sentence ?? null}
                                      excerpt={lines.data?.items.find((item) => item.finding_ref === finding.finding_ref)?.excerpt ?? null} />
                        <div className="finding-foot">
                          <span className="pull-end"><i className={`mark ${endOf(finding).kind}`} />{endOf(finding).words}</span>
                          {reactions !== "" && <span className="quiet-3">{reactions}</span>}
                        </div>
                      </article>
                    );
                  })}
                </section>
              )}
              <p className="quiet-3 review-details">{t("review.details", { parts: details.join(", ") })}</p>
            </>
          )}
    </>
  );
}
