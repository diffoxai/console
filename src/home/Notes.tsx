import { Link } from "react-router";
import { useCriticalUnchanged, useFindingLines, useFindingSentences, useHome } from "../api/queries";
import type { Dashboard, DiaryNote, Note, NotedChange, SecurityNote } from "../api/types";
import { Failed } from "../app/Load";
import { ShapeRows } from "../app/Shapes";
import { t, type MessageKey } from "../i18n";
import { dayOf } from "../i18n/numbers";
import { FindingBlock } from "./FindingBlock";

/** How many of a note's changes it names before it says how many more. */
export const NOTE_REFS = 2;
/** How many pull requests the lead names under its finding. */
export const LEAD_PULLS = 4;

/** A change as a note names it: the repository's own name and the pull request, or the commit where there is none. */
export function refOf(change: Pick<NotedChange, "repository" | "pr" | "sha">): string {
  const name = change.repository.full_name.split("/").pop() ?? change.repository.full_name;
  return change.pr === null ? `${name}@${change.sha.slice(0, 7)}` : `${name}#${change.pr}`;
}

const RULES: Record<string, MessageKey> = {
  agent: "note.rule.agent", schema: "note.rule.schema", money: "note.rule.money", deploy: "note.rule.deploy", deps: "note.rule.deps",
};

function diaryTitle(note: DiaryNote): string {
  const named = note.changes.newest.slice(0, NOTE_REFS).map(refOf);
  const more = note.changes.count - named.length;
  const refs = more > 0 && named.length === NOTE_REFS
    ? t("note.refs.more", { a: named[0] ?? "", b: named[1] ?? "", n: more }) : named.join(", ");
  return t(Object.hasOwn(RULES, note.rule) ? (RULES[note.rule] ?? "note.rule.other") : "note.rule.other", { refs });
}

function securityTitle(note: SecurityNote): string {
  const repository = note.repository.full_name;
  if (note.live_key) {
    return note.issuer === null ? t("note.key", { repository }) : t("note.key.of", { repository, issuer: note.issuer });
  }
  return note.open === 1 ? t("note.problem", { repository }) : t("note.problems", { repository, n: note.open });
}

/** Where a note points: a security problem's place and how many more there are; a rule's files, the first two named. */
function where(note: Note): { mono: string; more: string } {
  if (note.source === "security") {
    return { mono: note.place ?? "", more: note.open > 1 ? t("note.more", { n: note.open - 1 }) : "" };
  }
  const rest = note.files.length - NOTE_REFS;
  return { mono: note.files.slice(0, NOTE_REFS).join(", "), more: rest > 0 ? t("note.files.more", { n: rest }) : "" };
}

/** The rules of the repository log a note can lead to: the log lists the changes that tripped one of these. */
const LOG_RULES = ["agent", "schema", "money", "deploy", "deps"];

/**
 * Where a note leads: a security note to the security screen of its repository, a note about a rule of the repository
 * log to the log's own list of the changes that tripped it, over the period the home page is read over. A rule the
 * log has no list for leads to the log whole.
 */
export function noteAddress(note: Note, installationId: number, days: number): string {
  if (note.source === "security") return `/a/${installationId}/security?repo=${encodeURIComponent(note.repository.full_name)}`;
  return `/a/${installationId}/log?days=${days}${LOG_RULES.includes(note.rule) ? `&rule=${note.rule}` : ""}`;
}

function NoteRow({ note, installationId, days }: { note: Note; installationId: number; days: number }) {
  const place = where(note);
  const day = note.source === "security" ? (note.at === null ? "" : dayOf(note.at.slice(0, 10))) : dayOf(note.day);
  const kind = t(note.source === "security" ? "note.kind.security" : "note.kind.diary");
  return (
    <li className="note">
     <Link className="note-link kinds" to={noteAddress(note, installationId, days)}>
      <span className="grow">
        <span className="row-title wrap">{note.source === "security" ? securityTitle(note) : diaryTitle(note)}</span>
        {(place.mono !== "" || place.more !== "") && (
          <span className="row-sub"><span className="mono">{place.mono}</span>{place.more !== "" && ` ${place.more}`}</span>
        )}
      </span>
      {" "}<span className="note-kind">{note.tone === "crit" && <i className="mark critical" aria-hidden="true" />}{kind}</span>
      {" "}<span className="row-date">{day}</span>
     </Link>
    </li>
  );
}

/** The findings diffox called critical that merged as they were: how many, and the newest of them in full. */
function Lead({ installationId, days, count }: { installationId: number; days: number; count: number }) {
  const findings = useCriticalUnchanged(installationId, days, count > 0);
  const first = findings.data?.items[0];
  const refs = first === undefined ? [] : [first.finding_ref];
  const sentences = useFindingSentences(installationId, refs);
  const lines = useFindingLines(installationId, refs);
  if (count === 0) return null;
  const pulls = [...new Set((findings.data?.items ?? []).map((one) => refOf({ repository: one.repository, pr: one.pr, sha: "" })))];
  return (
    <div className="lead">
      <h3 className="lead-title">{t("notes.lead", { n: count })}</h3>
      {first !== undefined && (
        <FindingBlock severity={first.severity} category={first.category} path={first.file} line={first.line}
                      sentence={sentences.data?.items.find((one) => one.finding_ref === first.finding_ref)?.sentence ?? null}
                      excerpt={lines.data?.items.find((one) => one.finding_ref === first.finding_ref)?.excerpt ?? null}
                      commentUrl={first.comment_url} />
      )}
      {pulls.length > 0 && (
        <p className="lead-pulls">
          {pulls.slice(0, LEAD_PULLS).map((pull) => <span key={pull} className="tag mono">{pull}</span>)}
          {pulls.length > LEAD_PULLS && <span className="quiet-3">{t("notes.lead.more", { n: pulls.length - LEAD_PULLS })}</span>}
        </p>
      )}
      <p className="lead-all">
        <Link className="text-link" to={`/a/${installationId}/findings?days=${days}&class=blocking&outcome=unchanged`}>
          {t("notes.lead.all")}
        </Link>
      </p>
    </div>
  );
}

/**
 * diffox speaking: what it would point at. First the critical findings that merged as they were (counted by the
 * dashboard the page already read), then the server's own notes in the server's own order: a repository's open
 * security problems, and the changes that tripped one of the repository log's attention rules. The card is drawn on
 * the surface that means "diffox is speaking", and is not drawn at all where it has nothing to say.
 */
export function Notes({ installationId, days, board }: { installationId: number; days: number; board: Dashboard }) {
  const home = useHome(installationId, days);
  const critical = board.critical_merged_unchanged ?? 0;
  const notes = home.data?.notes ?? null;
  const items = notes?.items ?? [];
  const nothing = items.length === 0 && notes?.reading !== true;
  // WITH NO LEAD TO DRAW, THE CARD WAITS FOR ITS NOTES: it is not drawn empty while they are read, to vanish a moment later.
  if (critical === 0 && (home.isPending || (home.isSuccess && nothing))) return null;
  return (
    <section className="says" aria-labelledby="notes-h">
      <div className="card-head">
        <h2 id="notes-h">{t("notes.title")}</h2>
        <span className="quiet-3">{t("notes.sub", { days })}</span>
      </div>
      <Lead installationId={installationId} days={days} count={critical} />
      {home.isPending ? <ShapeRows n={4} />
        : home.isError ? <Failed error={home.error} retry={() => void home.refetch()} />
          : (
            <>
              {items.length > 0 && <ul className="rows notes">{items.map((note, at) => <NoteRow key={at} note={note} installationId={installationId} days={days} />)}</ul>}
              {notes?.reading === true && <p className="quiet-3 card-empty" role="status">{t("notes.reading")}</p>}
            </>
          )}
    </section>
  );
}
