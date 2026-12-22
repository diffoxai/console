import type { FindingSummary } from "../api/types";
import { categoryOf } from "../home/FindingBlock";
import { classes } from "../home/words";
import { t } from "../i18n";
import { ofThem } from "../i18n/numbers";
import { drawnKinds, findingsPerBarSquare, kindsOf, ROW, totalsOf, type FindingKind } from "./bars";

const KEY: Record<FindingKind, (n: number) => string> = {
  fixed: (n) => t("key.fixed", { n }),
  unchanged: (n) => t("key.same", { n }),
  critical: (n) => t("key.critical", { n }),
  open: (n) => t("pulls.key.open", { n }),
  other: (n) => t("findings.key.other", { n }),
};

/**
 * The findings screen's stage: how many findings were written on pull requests, of which classes and how the team
 * answered them, and a row a category with a square a finding, painted by what became of it. A finding with no
 * outcome is drawn too, so a row is as long as what was caught. A figure the server could not count is not a zero.
 * Where a row would not fit its line a square stands for more than one (`findingsPerBarSquare`), said under the figure;
 * the count beside a row and its label still count every finding.
 */
export function FindingStage({ summary }: { summary: FindingSummary }) {
  const categories = summary.by_category;
  if (summary.scope.state === "unreadable" || categories === null) {
    return <section className="stage unread" aria-label={t("stage.findings")}><p role="status">{t("stage.unread")}</p></section>;
  }
  const found = summary.findings_on_prs;
  const reacted = summary.positive_reaction;
  const totals = totalsOf(categories);
  const none = found !== null && found.current === 0;
  const each = findingsPerBarSquare(categories);
  return (
    <section className="stage" aria-label={t("stage.findings")}>
      <div className="stage-lead">
        <div className="stage-label">{t("stage.findings")}</div>
        <div className="stage-figure">{found === null ? "—" : found.current}</div>
        <div className="stage-lines">
          {none ? <p>{t("findings.empty", { days: summary.days })}</p> : (
            <>
              {summary.by_class !== null && <p>{classes(summary.by_class)}</p>}
              {reacted !== null && <p>{t("findings.reacted", { of: reacted.denominator, n: ofThem(reacted.numerator) })}</p>}
            </>
          )}
          {found !== null && found.previous !== null && <p>{t("stage.before", { days: summary.days, n: found.previous })}</p>}
          {!none && <p>{each === 1 ? t("stage.note") : t("stage.note.each", { n: each })}</p>}
        </div>
      </div>
      <div className="stage-side">
        <div className="stage-key">
          {ROW.filter((kind) => kind !== "other" || totals.other > 0).map((kind) => (
            <span key={kind}><i className={`mark ${kind}`} />{KEY[kind](totals[kind])}</span>
          ))}
        </div>
        <ul className="bars" aria-label={t("findings.bars")}>
          {categories.map((one) => {
            const kinds = kindsOf(one);
            const drawn = drawnKinds(kinds, each);
            const name = categoryOf(one.category);
            return (
              <li key={one.category} aria-label={t("findings.bar", {
                name, caught: one.caught, fixed: kinds.fixed, same: kinds.unchanged, critical: kinds.critical,
                open: kinds.open, other: kinds.other,
              })}>
                <span className="bar-name" aria-hidden="true">{name}</span>
                <span className="bar-squares" aria-hidden="true">
                  {ROW.flatMap((kind) => Array.from({ length: drawn[kind] }, (_, at) => <i key={`${kind}-${at}`} className={`mark bar ${kind}`} />))}
                  <span className="bar-count">{one.caught}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
