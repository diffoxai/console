import { Link } from "react-router";
import type { AttentionItem, DiarySummary, NoteChange } from "../api/types";
import { t, type MessageKey } from "../i18n";
import { dayOf, percent } from "../i18n/numbers";
import { ruleOf } from "../pages/RepoLogPage";

/** How many of a note's changes and of its files it names before it says how many more. */
export const NOTE_NAMED = 2;

/** A change as a note of one repository names it: its pull request, or its commit where there is none. THE REPOSITORY IS
 *  NOT NAMED: the screen is about one. */
export function bareRefOf(change: Pick<NoteChange, "pr" | "sha">): string {
  return change.pr === null ? change.sha.slice(0, 7) : `#${change.pr}`;
}

/** A share as the server's pages print one: a whole percent, half up. */
function whole(share: number | null | undefined): string {
  return share === null || share === undefined ? "—" : percent(Math.floor(share + 0.5));
}

const PATH_RULES: Record<string, MessageKey> = {
  agent: "note.rule.agent", schema: "note.rule.schema", money: "note.rule.money", deploy: "note.rule.deploy", deps: "note.rule.deps",
};

function refsOf(item: AttentionItem): string {
  const named = item.changes.newest.slice(0, NOTE_NAMED).map(bareRefOf);
  const more = item.changes.count - named.length;
  return more > 0 && named.length === NOTE_NAMED ? t("note.refs.more", { a: named[0] ?? "", b: named[1] ?? "", n: more }) : named.join(", ");
}

/**
 * A note's sentence and the line under it: a rule about the paths
 * a change touched names the changes and the files; a critical finding that merged as it was says how many and on which
 * changes; the fall of the tested share says both shares and how many changes merged without a test; and the most
 * fixed file says how often it changed and how many of those were fixes. A rule the console has no words for is said
 * as a rule that was tripped, with its changes.
 */
export function wordsOf(item: AttentionItem): { title: string; mono: string; sub: string } {
  const figures = item.figures;
  if (item.rule === "critical") {
    return { title: t("notes.lead", { n: figures["findings"] ?? item.changes.count }), mono: refsOf(item), sub: t("repo.note.critical") };
  }
  if (item.rule === "untested") {
    return {
      title: t("repo.note.untested"), mono: "",
      sub: t("repo.note.untested.sub", { before: whole(figures["prev_pct"]), now: whole(figures["cur_pct"]), n: item.changes.count }),
    };
  }
  if (item.rule === "hotspot") {
    const path = item.files[0] ?? "";
    return {
      title: t("repo.note.hotspot", { file: path.split("/").pop() ?? path }), mono: path,
      sub: t("repo.note.hotspot.sub", { n: figures["changes"] ?? item.changes.count, fixes: figures["fixes"] ?? 0 }),
    };
  }
  const rest = item.files.length - NOTE_NAMED;
  return {
    title: t(Object.hasOwn(PATH_RULES, item.rule) ? (PATH_RULES[item.rule] ?? "note.rule.other") : "note.rule.other", { refs: refsOf(item) }),
    mono: item.files.slice(0, NOTE_NAMED).join(", "), sub: rest > 0 ? t("note.files.more", { n: rest }) : "",
  };
}

/** A note's mark by how grave the server says it is: a security matter in orange, advice in blue, the rest in grey. */
function toneOf(item: AttentionItem): string {
  return item.severity === "security" ? "critical" : item.severity === "advice" || item.severity === "info" ? "info" : "warn";
}

const GRAVE: Record<string, MessageKey> = {
  security: "repo.note.grave.security", attention: "repo.note.grave.attention", quality: "repo.note.grave.quality",
  advice: "repo.note.grave.advice", info: "repo.note.grave.info",
};

/** How grave a note is, in the words the server's own pages say it in: the word, which reads without the colour, beside
 *  the mark. A gravity the console has no word for is said by no word, never by another gravity's. */
export function graveOf(item: AttentionItem): string {
  return Object.hasOwn(GRAVE, item.severity) ? t(GRAVE[item.severity] ?? "repo.note.grave.info") : "";
}

/**
 * Where a note leads: the repository's log over the period the note looked at, narrowed to the rule where the log has a
 * list for it (`ruleOf`: the ones a single change can trip). A note about a trend over files leads to the log whole.
 */
export function noteAddress(item: AttentionItem, installationId: number, repository: string, days: number): string {
  const span = item.see !== null && "timeline" in item.see && item.see.timeline.days !== null ? item.see.timeline.days : days;
  const rule = ruleOf(item.rule);
  return `/a/${installationId}/log?days=${span}&repo=${encodeURIComponent(repository)}${rule === "" ? "" : `&rule=${rule}`}`;
}

/**
 * What diffox would point at in this repository: the diary's own notes of the period, in the server's order (the
 * gravest first), each leading to the changes it is about. Drawn on the surface that means "diffox is speaking". THE
 * PAGE DRAWS IT ONLY WHERE THERE IS A NOTE: a card with a title and nothing under it would say diffox looked and is silent.
 */
export function RepoNotes({ answer, installationId, repository, days }: { answer: DiarySummary; installationId: number; repository: string; days: number }) {
  const items = answer.attention ?? [];
  return (
    <section className="says" aria-labelledby="repo-notes-h">
      <div className="card-head">
        <h2 id="repo-notes-h">{t("repo.notes.title")}</h2>
        <span className="quiet-3">{t("repo.notes.sub")}</span>
      </div>
      <ul className="rows notes grave">
        {items.map((item) => {
          const words = wordsOf(item);
          return (
            <li key={`${item.rule}-${item.files[0] ?? ""}`} className="note">
              <Link className="note-link kinds" to={noteAddress(item, installationId, repository, days)}>
                <span className="grow">
                  <span className="row-title wrap">{words.title}</span>
                  {(words.mono !== "" || words.sub !== "") && (
                    <span className="row-sub">{words.mono !== "" && <span className="mono">{words.mono}</span>}{words.mono !== "" && words.sub !== "" && ", "}{words.sub}</span>
                  )}
                </span>
                {" "}<span className="note-kind"><i className={`mark ${toneOf(item)}`} aria-hidden="true" />{graveOf(item)}</span>
                {" "}<span className="row-date">{dayOf(item.day)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
