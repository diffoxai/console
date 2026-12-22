import { Link } from "react-router";
import { pullKey } from "../api/queries";
import type { PullItem } from "../api/types";
import { RightIcon } from "../app/icons";
import { MARKS_MOST } from "../home/Recent";
import { classes } from "../home/words";
import { t } from "../i18n";
import { dayOf } from "../i18n/numbers";
import { daysBetween, KIND, type PullKind } from "./days";

/** A pull request as a row names it under its title: the repository's own name and the number (`api#1471`). */
export function shortName(pull: Pick<PullItem, "repository" | "pr">): string {
  const name = pull.repository.full_name;
  return `${name.slice(name.lastIndexOf("/") + 1)}#${pull.pr}`;
}

/**
 * A square a finding, PAINTED BY HOW EACH ENDED, the chart's own code: the critical ones that merged as they were,
 * the others that did, the ones changed before the merge, and last the ones nothing is said of yet (the pull request
 * is open, or the merge check has no word).
 */
export function marksOf(pull: PullItem): PullKind[] {
  if (pull.findings === null) return [];
  const said = pull.at_merge;
  const critical = said?.unchanged_blocking ?? 0;
  const same = (said?.unchanged ?? 0) - critical;
  const rest = Math.max(0, pull.findings.total - (said?.judged ?? 0));
  const fill = (n: number, kind: PullKind) => Array.from({ length: n }, () => kind);
  return [...fill(critical, "critical"), ...fill(same, "unchanged"), ...fill(said?.changed ?? 0, "fixed"), ...fill(rest, "open")];
}

function Found({ pull }: { pull: PullItem }) {
  if (pull.findings === null) return <span className="quiet-3">{t("pulls.found.notRun")}</span>;
  if (pull.findings.total === 0) return <span className="quiet-3">{t("pulls.found.none")}</span>;
  return (
    <span className="found">
      {marksOf(pull).slice(0, MARKS_MOST).map((kind, at) => <i key={at} className={`mark big ${kind}`} />)}
      <span>{classes(pull.findings)}</span>
    </span>
  );
}

/** What a row says under its name, beside it: since when an open one is open, and a review that could not read it all. */
function noteOf(pull: PullItem, today: string | undefined): string {
  const said: string[] = [];
  if (pull.ending === "open") {
    said.push(t("pulls.note.first", { date: dayOf(pull.first_review_at.slice(0, 10)) }));
    const openFor = today === undefined ? 0 : daysBetween(pull.first_review_at, today);
    if (openFor > 0) said.push(t("pulls.note.openFor", { n: openFor }));
  }
  if (pull.partial) said.push(t("pulls.note.partial"));
  return said.join(", ");
}

/**
 * The rows of the reviews list, one a pull request. A row's title is the pull request's, READ LIVE FROM GITHUB as the
 * person reading, with its short name under it; until it is read, or where GitHub gives none, the row stands on the
 * pull request's whole name and says it once. A ROW OPENS THE PULL REQUEST'S NEWEST REVIEW IN THE CONSOLE (`to`, the
 * review's address), and the way to GitHub is on that page. `today` is the server's day (the summary's last), which
 * "open for n days" is counted to; without it that is not said.
 */
export function PullRows({ pulls, titles, today, to }: {
  pulls: PullItem[]; titles: Map<string, string | null>; today: string | undefined; to: (reviewId: string) => string;
}) {
  return (
    <ul className="rows">
      {pulls.map((pull) => {
        const key = pullKey({ repository: pull.repository.full_name, pr: pull.pr });
        const title = titles.get(key) ?? null;
        const note = noteOf(pull, today);
        return (
          <li key={key}>
            <Link className="t pull-row" to={to(pull.review_id)}>
              <span className="grow">
                <span className="row-title">{title ?? key}</span>
                {(title !== null || note !== "") && (
                  <span className="row-sub">
                    {title !== null && <span className="mono">{shortName(pull)}</span>}
                    {note !== "" && <span className="pull-note">{note}</span>}
                  </span>
                )}
              </span>
              <span className="pull-meta">
                <Found pull={pull} />
                <span className="pull-end"><i className={`mark ${KIND[pull.ending]}`} />{t(`pulls.end.${pull.ending}`)}</span>
                <span className="row-date">{dayOf(pull.last_review_at.slice(0, 10))}</span>
                <RightIcon />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
