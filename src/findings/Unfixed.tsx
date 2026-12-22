import type { FindingSummary, Reaction } from "../api/types";
import { t } from "../i18n";

/** The reactions in the order the card says them: the one that wants a look first. `unread` is said only when there is one. */
export const SAID: readonly Reaction[] = ["up", "down", "none", "unread"];

/**
 * The findings that merged as they were written, by the one word the team left about each: right and let through,
 * wrong, or not looked at. A comment no reaction scan has read yet is its own row and never counted as "no reaction".
 * Not drawn where nothing merged unchanged.
 */
export function Unfixed({ summary }: { summary: FindingSummary }) {
  const by = summary.unchanged_by_reaction;
  if (by === null) return null;
  const total = SAID.reduce((sum, key) => sum + by[key].count, 0);
  if (total === 0) return null;
  return (
    <section className="card" aria-labelledby="unfixed-h">
      <div className="card-head">
        <h2 id="unfixed-h">{t("unfixed.title", { n: total })}</h2>
        <span className="quiet-3">{t("unfixed.sub")}</span>
      </div>
      <ul className="rows said">
        {SAID.filter((key) => key !== "unread" || by.unread.count > 0).map((key) => (
          <li key={key}>
            <div className="grow">
              <div className="row-title wrap">{t(`unfixed.${key}`)}</div>
              <div className="share" aria-hidden="true"><i style={{ width: `${(by[key].count / total) * 100}%` }} /></div>
              <div className="quiet-3">
                {t(`unfixed.${key}.note`)}
                {by[key].blocking > 0 && <>, <span className="flagged"><i className="mark critical" aria-hidden="true" />{t("unfixed.critical", { n: by[key].blocking })}</span></>}
              </div>
            </div>
            <div className="said-n">{by[key].count}</div>
          </li>
        ))}
      </ul>
    </section>
  );
}
