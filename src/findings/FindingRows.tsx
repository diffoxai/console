import { Link } from "react-router";
import { useFindingLines } from "../api/queries";
import type { FindingItem } from "../api/types";
import { DownIcon, OutIcon, RightIcon } from "../app/icons";
import { categoryOf, FindingBlock, SeverityWord } from "../home/FindingBlock";
import { t } from "../i18n";
import { dayOf } from "../i18n/numbers";
import type { FindingKind } from "./bars";

/** Where a finding is: its file, and its line where it has one. */
export function placeOf(finding: Pick<FindingItem, "file" | "line">): string {
  return finding.line === null ? finding.file : `${finding.file}:${finding.line}`;
}

/** How a finding is drawn and worded by what became of it. One with no outcome says so, and is never drawn as fixed. */
export function endOf(finding: Pick<FindingItem, "outcome" | "severity">): { kind: FindingKind; words: string } {
  if (finding.outcome === "changed") return { kind: "fixed", words: t("pulls.end.fixed") };
  if (finding.outcome === "open") return { kind: "open", words: t("pulls.end.open") };
  if (finding.outcome === "unchanged") {
    return finding.severity === "blocking" ? { kind: "critical", words: t("findings.end.critical") }
      : { kind: "unchanged", words: t("pulls.end.unchanged") };
  }
  return { kind: "other", words: t("findings.end.none") };
}

/** What the team answered, as the reaction scan last read it; nothing at all where no scan has read the comment. */
function reactionsOf(finding: FindingItem): string {
  const { up, down } = finding.reactions;
  if (up === null && down === null) return "";
  const said = [(up ?? 0) > 0 ? t("findings.up", { n: up ?? 0 }) : "", (down ?? 0) > 0 ? t("findings.down", { n: down ?? 0 }) : ""]
    .filter((words) => words !== "");
  return said.length > 0 ? said.join(", ") : t("findings.noReaction");
}

function Opened({ installationId, finding, sentence }: { installationId: number; finding: FindingItem; sentence: string | null }) {
  const lines = useFindingLines(installationId, [finding.finding_ref]);
  const reactions = reactionsOf(finding);
  return (
    <div className="finding-open">
      <FindingBlock severity={finding.severity} category={finding.category} sentence={sentence} path={finding.file}
                    line={finding.line} commentUrl={finding.comment_url}
                    excerpt={lines.data?.items.find((one) => one.finding_ref === finding.finding_ref)?.excerpt ?? null} />
      <div className="finding-foot">
        {reactions !== "" && <span className="quiet-3">{reactions}</span>}
        <span className="finding-ways">
          <a className="button" href={`https://github.com/${finding.repository.full_name}/pull/${finding.pr}`}
             target="_blank" rel="noreferrer">
            {t("findings.pull")}{" "}<span className="sr">{t("menu.newTab")}</span><OutIcon />
          </a>
          <Link className="button" to={`/a/${installationId}/reviews/${encodeURIComponent(finding.review_id)}`}>
            {t("findings.review")}<RightIcon />
          </Link>
        </span>
      </div>
    </div>
  );
}

/**
 * The rows of the findings list. A row's title is the sentence diffox wrote, READ LIVE FROM GITHUB as the person
 * reading; until it is read, or where GitHub gives none, the row stands on the finding's place and says it once.
 * A ROW OPENS IN PLACE: the finding as it is drawn everywhere, with its lines read live for that one finding, what the
 * team answered, and the way to its pull request. One row is open at a time, and WHICH ONE IS THE PAGE'S TO SAY
 * (`open`, a finding's ref, and `toggle`): the page keeps it in its address, so a link can point at one finding.
 */
export function FindingRows({ installationId, findings, sentences, open, toggle }: {
  installationId: number; findings: FindingItem[]; sentences: Map<string, string | null>;
  open: string; toggle: (ref: string) => void;
}) {
  return (
    <ul className="rows">
      {findings.map((finding) => {
        const ref = finding.finding_ref;
        const sentence = sentences.get(ref) ?? null;
        const place = placeOf(finding);
        const end = endOf(finding);
        const name = finding.repository.full_name;
        const isOpen = open === ref;
        return (
          <li key={ref}>
            <button type="button" className="t finding-row" aria-expanded={isOpen} aria-controls={`finding-${ref}`}
                    aria-label={t("findings.row.open", { title: sentence ?? place })} onClick={() => toggle(ref)}>
              <SeverityWord severity={finding.severity} />
              <span className="grow">
                <span className="row-title">{sentence ?? place}</span>
                {sentence !== null && !isOpen && <span className="row-sub mono">{place}</span>}
              </span>
              <span className="finding-meta">
                <span className="finding-about">{categoryOf(finding.category)}</span>
                <span className="mono finding-pull">{`${name.slice(name.lastIndexOf("/") + 1)}#${finding.pr}`}</span>
                <span className="pull-end"><i className={`mark ${end.kind}`} />{end.words}</span>
                <span className="row-date">{dayOf(finding.created_at.slice(0, 10))}</span>
                <DownIcon />
              </span>
            </button>
            <div id={`finding-${ref}`} hidden={!isOpen}>
              {isOpen && <Opened installationId={installationId} finding={finding} sentence={sentence} />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
