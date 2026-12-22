import type { AttentionRule, TimelineItem } from "../api/types";
import { OutIcon } from "../app/icons";
import { t } from "../i18n";
import { dayOf } from "../i18n/numbers";
import { byDay } from "./days";

/** A change as a row names it: the repository's own name and the pull request's number, or the commit where there is none. */
export function refOf(item: Pick<TimelineItem, "repository" | "pr" | "sha">): string {
  const name = item.repository.full_name;
  const short = name.slice(name.lastIndexOf("/") + 1);
  return item.pr === null ? `${short}@${item.sha.slice(0, 7)}` : `${short}#${item.pr}`;
}

/** GitHub's address of a change: its pull request, or its commit where it has none. */
export function addressOf(item: Pick<TimelineItem, "repository" | "pr" | "sha">): string {
  const base = `https://github.com/${item.repository.full_name}`;
  return item.pr === null ? `${base}/commit/${item.sha}` : `${base}/pull/${item.pr}`;
}

function sizeOf(item: TimelineItem): string {
  if (item.additions === null || item.deletions === null || item.files_changed === null) return "";
  return t("repolog.size", { add: item.additions, del: item.deletions });
}

/**
 * The changes of a page, day by day, newest first. A row says what the change is in a line, what kind of work it is,
 * who made it and where, how large it is, and THE RULES IT TRIPPED, in orange, where it wants a look (`rules`, by
 * repository and commit; a change the map does not hold says none). A row opens the change on GitHub.
 */
export function ChangeRows({ items, rules, offsetMinutes }: {
  items: TimelineItem[]; rules: Map<string, AttentionRule[]>; offsetMinutes: number;
}) {
  return (
    <>
      <div className="change-row change-head quiet-3" aria-hidden="true">
        <i /><span>{t("repolog.col.change")}</span>
        <span className="change-cols">
          <span>{t("repolog.col.ref")}</span><span>{t("repolog.col.who")}</span><span className="change-size">{t("repolog.col.size")}</span>
          <span className="change-files">{t("repolog.col.files")}</span><span>{t("repolog.col.kind")}</span>
        </span><i />
      </div>
      {byDay(items, offsetMinutes).map((day) => (
        <section key={day.day} className="log-day" aria-label={dayOf(day.day)}>
          <div className="log-day-head"><h3>{dayOf(day.day)}</h3><span className="quiet-3">{t("repolog.day.count", { n: day.items.length })}</span></div>
          <ul className="rows">
            {day.items.map((item) => {
              const tripped = rules.get(`${item.repository.repository_id}:${item.sha}`) ?? [];
              const found = item.review?.finding_count ?? null;
              return (
                <li key={`${item.repository.repository_id}:${item.sha}`}>
                  <a className="t change-row" href={addressOf(item)} target="_blank" rel="noreferrer">
                    <i className={`mark ${tripped.length > 0 ? "critical" : "plain"}`} aria-hidden="true" />
                    <span className="grow">
                      <span className="row-title">{item.headline}</span>
                      {(tripped.length > 0 || (found !== null && found > 0)) && (
                        <span className="row-sub">
                          {tripped.length > 0 && <span className="change-rules">{tripped.map((rule) => t(`repolog.rule.${rule}`)).join(", ")}</span>}
                          {tripped.length > 0 && found !== null && found > 0 && ", "}
                          {found !== null && found > 0 && t("repolog.findings", { n: found })}
                        </span>
                      )}
                    </span>
                    {" "}
                    <span className="change-cols">
                      <span className="mono">{refOf(item)}</span>{" "}
                      <span className="change-who">{item.author ?? ""}</span>{" "}
                      <span className="change-size">{sizeOf(item)}</span>{" "}
                      <span className="change-files">{item.files_changed ?? ""}</span>{" "}
                      <span className="change-kind">{t(`repolog.kind.${item.kind}`)}</span>
                    </span>{" "}
                    <span className="sr">{t("menu.newTab")}</span><OutIcon />
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}
