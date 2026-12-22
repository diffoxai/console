import { Link } from "react-router";
import { pullKey, usePullTitles, useReviews } from "../api/queries";
import type { ReviewItem } from "../api/types";
import { RightIcon } from "../app/icons";
import { Failed } from "../app/Load";
import { ShapeRows } from "../app/Shapes";
import { t } from "../i18n";
import { dayOf, ofThem } from "../i18n/numbers";
import { classes } from "./words";

/** How many reviews the home page lists; the rest are the reviews screen's. */
export const RECENT_MOST = 4;
/** How many marks a row draws before it only says the count. */
export const MARKS_MOST = 8;

function Found({ review }: { review: ReviewItem }) {
  // `null` WHERE NO REVIEW OF IT RAN (`ReviewItem.findings`): nothing was counted, so nothing is said, never "no findings".
  if (review.findings === null) return <span className="quiet-3">—</span>;
  const { blocking, minor, suggestion, total } = review.findings;
  if (total === 0) return <span className="quiet-3">{t("recent.none")}</span>;
  const marks = [...Array.from({ length: blocking }, () => "critical"), ...Array.from({ length: minor + suggestion }, () => "warn")];
  return (
    <span className="found">
      {marks.slice(0, MARKS_MOST).map((kind, at) => <i key={at} className={`mark big ${kind}`} />)}
      <span>{classes(review.findings)}</span>
    </span>
  );
}

function ended(review: ReviewItem): string {
  if (review.state === "running") return t("recent.state.running");
  if (review.state === "stopped") return t("recent.state.stopped");
  const partial = review.state === "partial" ? t("recent.state.partial") : "";
  const unchanged = review.merged_unchanged > 0 ? t("recent.unchanged", { n: ofThem(review.merged_unchanged) }) : "";
  return [partial, unchanged].filter((words) => words !== "").join(", ");
}

/**
 * The account's last reviews. A row's title is the pull request's, READ LIVE FROM GITHUB as the person reading (the
 * server keeps none); until it is read, or where GitHub gives none, the row stands on the pull request's own name.
 * A row opens the review in the console. The count in the card's head is the way to the reviews screen, over the
 * same period.
 */
export function Recent({ installationId, days }: { installationId: number; days: number }) {
  const reviews = useReviews(installationId, days);
  const shown = (reviews.data?.items ?? []).slice(0, RECENT_MOST);
  const titles = usePullTitles(installationId, shown.map((one) => ({ repository: one.repository.full_name, pr: one.pr })));
  const titleOf = new Map((titles.data?.items ?? []).map((one) => [pullKey(one), one.title]));
  return (
    <section className="card" aria-labelledby="recent-h">
      <div className="card-head">
        <h2 id="recent-h">{t("recent.title")}</h2>
        {reviews.data !== undefined && (
          <Link className="quiet-3 text-link" to={`/a/${installationId}/reviews?days=${days}`}>
            {t("recent.total", { n: reviews.data.total, days })}
          </Link>
        )}
      </div>
      {reviews.isPending ? <ShapeRows n={5} />
        : reviews.isError ? <Failed error={reviews.error} retry={() => void reviews.refetch()} />
          : shown.length === 0 ? <p className="quiet-3 card-empty">{t("recent.empty", { days })}</p>
            : (
              <ul className="rows">
                {shown.map((review) => {
                  const name = pullKey({ repository: review.repository.full_name, pr: review.pr });
                  const title = titleOf.get(name);
                  return (
                    <li key={review.review_id}>
                      <Link className="t recent-row" to={`/a/${installationId}/reviews/${encodeURIComponent(review.review_id)}`}>
                        <span className="grow">
                          <span className="row-title">{title ?? name}</span>
                          {title !== null && title !== undefined && <span className="row-sub mono">{name}</span>}
                        </span>
                        <span className="recent-meta">
                          <Found review={review} />
                          <span className="row-end">{ended(review)}</span>
                          <span className="row-date">{dayOf(review.created_at.slice(0, 10))}</span>
                          <RightIcon />
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
    </section>
  );
}
