import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { usePullTitles, pullKey, useFindingSentences } from "../api/queries";
import { askedAt, useConversations } from "../ask/asks";
import { CalendarIcon, FlagIcon, PlusIcon, ReviewsIcon, SearchIcon } from "../app/icons";
import { useServices } from "../app/services";
import { endOf, placeOf } from "../findings/FindingRows";
import { t } from "../i18n";
import { dayOf } from "../i18n/numbers";
import { refOf } from "../repolog/ChangeRows";
import { shortName } from "../reviews/PullRows";
import { holds, SEARCH_DAYS, SEARCH_HITS, SEARCH_LEAST, SEARCH_WAIT_MS, useSearch, useSettled } from "./search";

/** One thing the search found, as its line draws it, and the address it opens. */
interface Hit {
  key: string;
  group: "ask" | "findings" | "pulls" | "changes" | "talks";
  icon: ReactNode;
  main: string;
  sub: string;
  right: string;
  to: string;
}

const GROUPS = ["findings", "pulls", "changes", "talks"] as const;

/**
 * The search: one box over whatever screen is open. What it finds is grouped by what it is (findings, pull requests,
 * changes, the person's own conversations), and its first line hands the words to the question box. THAT LINE OPENS
 * THE BOX WITH THE WORDS IN IT AND ASKS NOTHING: a question runs on the account's key, and the person sends it.
 * A GROUP THAT COULD NOT BE READ IS NOT DRAWN AS EMPTY: the palette says some of the results could not be read, so
 * "nothing was found" is said only when everything was read and held nothing.
 * The arrows move through the lines, Enter opens the one marked, Escape and a press outside close it.
 */
export function Palette({ installationId, close }: { installationId: number; close: () => void }) {
  const { searchWaitMs } = useServices();
  const navigate = useNavigate();
  const [typed, setTyped] = useState("");
  const [marked, setMarked] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  const list = useId();
  const q = useSettled(typed.trim(), searchWaitMs ?? SEARCH_WAIT_MS);
  const found = useSearch(installationId, q);
  const talks = useConversations(installationId);
  // A FEW OF EACH, WHATEVER THE ANSWER HOLDS: the lists are asked for that many, and the palette draws no more than it asked for
  const findings = (found.findings.data?.items ?? []).slice(0, SEARCH_HITS);
  const pulls = (found.pulls.data?.items ?? []).slice(0, SEARCH_HITS);
  const changes = (found.changes.data?.list?.items ?? []).slice(0, SEARCH_HITS);
  const sentences = useFindingSentences(installationId, findings.map((one) => one.finding_ref));
  const titles = usePullTitles(installationId, pulls.map((one) => ({ repository: one.repository.full_name, pr: one.pr })));
  useEffect(() => { field.current?.focus(); }, []);

  const base = `/a/${installationId}`;
  const hits: Hit[] = [];
  if (found.enabled) {
    if (talks.data?.ask != null) {
      hits.push({ key: "ask", group: "ask", icon: <PlusIcon />, main: t("search.ask", { q }), sub: t("search.ask.sub"), right: "",
                  to: `${base}/ask?q=${encodeURIComponent(q)}` });
    }
    for (const one of findings) {
      const sentence = sentences.data?.items.find((item) => item.finding_ref === one.finding_ref)?.sentence ?? null;
      // a critical finding that merged as it was says its class in how it ended, and the line does not say it twice
      const end = endOf(one);
      hits.push({
        key: `f:${one.finding_ref}`, group: "findings", icon: <FlagIcon />, main: sentence ?? placeOf(one),
        sub: [sentence === null ? "" : placeOf(one), end.kind === "critical" ? "" : t(`class.${one.severity}`), end.words]
          .filter((part) => part !== "").join(", "),
        right: shortName(one),
        to: `${base}/findings?days=${SEARCH_DAYS}&q=${encodeURIComponent(q)}&open=${encodeURIComponent(one.finding_ref)}`,
      });
    }
    for (const one of pulls) {
      const name = pullKey({ repository: one.repository.full_name, pr: one.pr });
      const title = titles.data?.items.find((item) => pullKey(item) === name)?.title ?? null;
      hits.push({
        key: `p:${name}`, group: "pulls", icon: <ReviewsIcon />, main: title ?? name,
        sub: [one.findings === null ? "" : t("search.pull.found", { n: one.findings.total }), t(`pulls.end.${one.ending}`)]
          .filter((part) => part !== "").join(", "),
        // a pull request with no title stands on its whole name, and says it once
        right: title === null ? "" : shortName(one), to: `${base}/reviews/${encodeURIComponent(one.review_id)}`,
      });
    }
    for (const one of changes) {
      hits.push({
        key: `c:${one.repository.repository_id}:${one.sha}`, group: "changes", icon: <CalendarIcon />, main: one.headline,
        sub: [t(`repolog.kind.${one.kind}`), one.author ?? "", dayOf(one.at.slice(0, 10))].filter((part) => part !== "").join(", "),
        right: refOf(one), to: `${base}/log?days=${SEARCH_DAYS}&q=${encodeURIComponent(q)}`,
      });
    }
    for (const one of (talks.data?.items ?? []).filter((talk) => talk.first_question !== null && holds(talk.first_question, q)).slice(0, SEARCH_HITS)) {
      hits.push({
        key: `t:${one.conversation_id}`, group: "talks", icon: <SearchIcon />, main: one.first_question ?? "",
        sub: `${one.repository.full_name}, ${askedAt(one.last_asked_at, dayOf)}`, right: "", to: `${base}/ask/${one.conversation_id}`,
      });
    }
  }
  const reads = [found.findings, found.pulls, found.changes];
  const working = found.enabled && reads.some((read) => read.isPending);
  const unread = found.enabled && (reads.some((read) => read.isError)
    || found.findings.data?.total === null || found.pulls.data?.total === null
    || (found.changes.data !== undefined && found.changes.data.state !== "ok"));
  // THE CONVERSATIONS ARE NARROWED HERE, out of the list the server answered: where that list was cut, what was searched
  // is its newest ones, and the palette says so in place of "nothing was found"
  const cut = found.enabled && talks.data?.limited === true ? (talks.data.items ?? []).length : 0;
  const at = Math.min(marked, Math.max(0, hits.length - 1));
  const open = (hit: Hit) => { close(); void navigate(hit.to); };
  const key = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") { event.preventDefault(); close(); return; }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (hits.length > 0) setMarked((at + (event.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length);
      return;
    }
    const hit = hits[at];
    if (event.key === "Enter" && hit !== undefined) { event.preventDefault(); open(hit); }
  };
  const line = (hit: Hit) => {
    const index = hits.indexOf(hit);
    return (
      <li key={hit.key} id={`${list}-${index}`} role="option" aria-selected={index === at} className="hit"
          onMouseEnter={() => setMarked(index)} onClick={() => open(hit)}>
        {hit.icon}
        <span className="hit-words"><span className="hit-main">{hit.main}</span><span className="hit-sub">{hit.sub}</span></span>
        {hit.right !== "" && <span className="hit-right mono">{hit.right}</span>}
      </li>
    );
  };
  const found_ = hits.filter((hit) => hit.group !== "ask");
  return (
    <div className="palette-back" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <div className="palette" role="dialog" aria-modal="true" aria-label={t("search.label")}>
        <div className="palette-box">
          <SearchIcon />
          <input ref={field} type="text" role="combobox" aria-label={t("search.label")} aria-expanded={hits.length > 0}
                 aria-controls={list} aria-activedescendant={hits.length > 0 ? `${list}-${at}` : undefined} autoComplete="off"
                 spellCheck={false} placeholder={t("search.placeholder")} value={typed}
                 onChange={(event) => { setTyped(event.target.value); setMarked(0); }} onKeyDown={key} />
          <kbd className="cap">esc</kbd>
        </div>
        <div className="palette-list">
          <ul id={list} role="listbox" aria-label={t("search.results")}>
            {hits.filter((hit) => hit.group === "ask").map(line)}
            {GROUPS.map((group) => {
              const own = hits.filter((hit) => hit.group === group);
              return own.length === 0 ? null : (
                <li key={group} role="presentation">
                  <div className="hit-group" id={`${list}-${group}`}>{t(`search.group.${group}`)}</div>
                  <ul role="group" aria-labelledby={`${list}-${group}`}>{own.map(line)}</ul>
                </li>
              );
            })}
          </ul>
          {!found.enabled ? <p className="palette-note" role="status">{t("search.short", { n: SEARCH_LEAST })}</p>
            : working ? <p className="palette-note" role="status">{t("search.working")}</p>
            : unread ? <p className="palette-note" role="status">{t("search.unread")}</p>
            : found_.length === 0 && cut === 0 && <p className="palette-note" role="status">{t("search.none", { q })}</p>}
          {cut > 0 && !working && <p className="palette-note" role="status">{t("search.talks.cut", { n: cut })}</p>}
        </div>
        <div className="palette-foot" aria-hidden="true">
          <span><kbd className="cap">↑</kbd><kbd className="cap">↓</kbd>{t("search.keys.move")}</span>
          <span><kbd className="cap">↵</kbd>{t("search.keys.open")}</span>
          <span><kbd className="cap">esc</kbd>{t("search.keys.close")}</span>
        </div>
      </div>
    </div>
  );
}
