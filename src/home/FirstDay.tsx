import { useState } from "react";
import { Link } from "react-router";
import type { FirstDay as FirstDayAnswer, FirstStepCode, Home, Installation } from "../api/types";
import { suggestionSaid } from "../ask/asks";
import { CheckIcon, CopyIcon, OutIcon, RightIcon } from "../app/icons";
import { useServices } from "../app/services";
import { t } from "../i18n";
import { toClipboard } from "../exports/exports";
import { useAccountSettings, useKey } from "../settings/saves";

/** The account on GitHub, where a pull request is opened. */
export function githubOf(login: string): string {
  return `https://github.com/${encodeURIComponent(login)}`;
}

/**
 * What the stage says first: the step that is next. A KEY THAT MUST BE STORED COMES BEFORE EVERYTHING: the reader's to
 * add where they may (`add_key`), an owner's to add where they may not, which the server says by leaving the pull
 * request's step waiting. Then a review that is running; then what a waiting one waits for, the account being turned
 * on or a pull request. So nobody is told to open a pull request that would not be reviewed.
 */
export function headOf(day: FirstDayAnswer): "add_key" | "waits_key" | "running" | "account" | "open" {
  if (day.steps.some((step) => step.code === "add_key")) return "add_key";
  if (day.steps.some((step) => step.code === "open_pull_request" && step.state === "waiting")) return "waits_key";
  if (day.first_review === "running") return "running";
  return day.waits_for === "account" ? "account" : "open";
}

/** Where one part of getting started stands: done, the one to do now, under way, or waiting on another. */
export type Mile = "done" | "now" | "running" | "waiting";

/** The steps the path of getting started draws, each as a line of its own; any other step the server names (the
 *  optional ones, and one this console does not know yet) is listed under the stage. */
export const ON_THE_PATH: readonly FirstStepCode[] = ["add_key", "open_pull_request", "first_security_check"];

/**
 * Where the key, the first review and the first security check stand, as the server and the key's own read say: the key
 * is done once stored, and the one to do now where the reader is asked to store it (`add_key`); the first review runs,
 * or is the one to do now where the stage asks for a pull request, or waits; the check is done when every repository it
 * reads is, runs, or waits. Nothing here is decided by the page alone.
 */
export function milesOf(day: FirstDayAnswer, keyStored: boolean | null): { key: Mile | null; review: Mile; security: Mile | null } {
  const head = headOf(day);
  const security = day.security;
  return {
    key: keyStored === null ? null : keyStored ? "done" : head === "add_key" ? "now" : "waiting",
    review: day.first_review === "running" ? "running" : head === "open" ? "now" : "waiting",
    security: security === null ? null : security.running ? "running" : security.done === security.of ? "done" : "waiting",
  };
}

/** A mark's state in the words a step's state is said in. */
const SAID: Record<Mile, "finished" | "next" | "running" | "waiting"> = { done: "finished", now: "next", running: "running", waiting: "waiting" };

/** One line of the path: its mark, which reads as its state's word to a reader who does not see it, what it is, and
 *  where it stands. */
function MileRow({ mile, name, value, note, to }: { mile: Mile; name: string; value: string; note?: React.ReactNode; to?: string }) {
  const inside = (
    <>
      <span className={`first-mark ${mile}`} aria-hidden="true">{mile === "done" && <CheckIcon />}</span>
      <span className="first-mile-words">
        <span className="first-mile-name">{name}<span className="sr">, {t(`first.state.${SAID[mile]}`)}</span></span>
        <span className="first-mile-value">{value}{note !== undefined && note !== "" && <span className="first-mile-note"> {note}</span>}</span>
      </span>
      {to !== undefined && <RightIcon />}
    </>
  );
  return <li className={`first-mile ${mile}`}>{to === undefined ? inside : <Link className="first-mile-link" to={to}>{inside}</Link>}</li>;
}

/** Where a step leads: a screen of the console, or the account on GitHub. */
function goOf(code: FirstStepCode, account: Installation): { to: string; out: boolean } {
  const base = `/a/${account.installation_id}`;
  switch (code) {
    case "add_key": case "which_repositories": return { to: `${base}/settings`, out: false };
    case "open_pull_request": return { to: githubOf(account.login), out: true };
    case "first_security_check": case "scan_code": return { to: `${base}/security`, out: false };
    // A STEP THE SERVER NAMES THAT THIS CONSOLE DOES NOT KNOW YET leads to the account's settings, never to nowhere:
    // with no case it answered nothing, and the whole first day broke on the step's link
    default: return { to: `${base}/settings`, out: false };
  }
}

/**
 * The opening page on an account's first day: nothing to chart yet, so the stage holds the next step and beside it the
 * path of getting started (`milesOf`), each part of it said once; under it the steps the path does not draw, and the
 * question box. EVERY LINE IS WHAT THE SERVER DECIDED of this
 * account (`first_day`): the page claims nothing by itself. It says a new pull request is read without being asked only
 * where one is (`automatic`), names the command only where the App's handle is known, and counts nothing GitHub's list
 * did not give. The command is copied at a press; nothing here starts a review, a check or a scan.
 */
export function FirstDay({ account, home, day }: { account: Installation; home: Home; day: FirstDayAnswer }) {
  const { copy } = useServices();
  const [copied, setCopied] = useState(false);
  const settings = useAccountSettings(account.installation_id);
  const key = useKey(account.installation_id);
  const mention = settings.data?.value.mention ?? null;
  const command = mention === null ? null : `${mention} review`;
  const head = headOf(day);
  const miles = milesOf(day, key.data === undefined ? null : key.data.value.present);
  const more = day.steps.filter((step) => !ON_THE_PATH.includes(step.code));
  const base = `/a/${account.installation_id}`;
  const github = githubOf(account.login);
  const automatic = day.automatic !== null && day.automatic.own > 0;
  const put = async () => {
    if (command === null) return;
    // a browser that keeps its clipboard shut leaves the button as it was: the command stands beside it to be selected
    try {
      await toClipboard(command, copy);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  const security = day.security;
  return (
    <>
      <section className="stage first" aria-label={t("first.stage")}>
        <div className="first-top">
          <div className="first-next">
            <div className="stage-label">{t(head === "running" ? "first.stage.running" : "first.stage")}</div>
            <h2 className="first-head">{t(`first.head.${head}`)}</h2>
            {head === "open" ? (
              <>
                {command !== null && <p className="first-lead">{t(automatic ? "first.head.open.auto" : "first.head.open.call")}</p>}
                <div className="first-acts">
                  {command !== null && (
                    <span className="first-command">
                      <span className="mono">{command}</span>
                      <button type="button" aria-label={t(copied ? "first.copied" : "first.copy")} onClick={() => void put()}>
                        {copied ? <CheckIcon /> : <CopyIcon />}
                      </button>
                    </span>
                  )}
                  <a className="first-go" href={github} target="_blank" rel="noreferrer">
                    {t("first.github")}<OutIcon /><span className="sr"> {t("menu.newTab")}</span>
                  </a>
                </div>
              </>
            ) : (
              <>
                <p className="first-lead">{t(`first.head.${head}.lead`)}</p>
                {head === "add_key" && <div className="first-acts"><Link className="first-go" to={`${base}/settings`}>{t("first.key.go")}<RightIcon /></Link></div>}
              </>
            )}
          </div>
          <div className="first-path">
            <div className="stage-label" id="first-path-h">{t("first.path")}</div>
            <ol className="first-miles" aria-labelledby="first-path-h">
              <MileRow mile="done" name={t("first.cell.install")}
                       value={day.repositories === null ? t("first.cell.install.unread") : t("first.cell.install.n", { n: day.repositories })} />
              {miles.key !== null && key.data !== undefined && (
                <MileRow mile={miles.key} name={t("first.cell.key")}
                         value={t(key.data.value.present ? "first.cell.key.present" : "first.cell.key.absent")}
                         note={key.data.value.present && key.data.value.tail !== null
                           ? <span className="mono"><span aria-hidden="true">····</span>{key.data.value.tail}</span> : ""} />
              )}
              <MileRow mile={miles.review} name={t("first.cell.review")} value={t(`first.cell.review.${day.first_review}`)}
                       note={day.waits_for === null ? "" : t(day.waits_for === "account" ? "first.cell.review.account" : "first.cell.review.pull")} />
              {miles.security !== null && security !== null && (
                <MileRow mile={miles.security} name={t("first.cell.security")} to={`${base}/security`}
                         value={security.running ? t("first.cell.security.running")
                           : security.done === security.of ? t("first.cell.security.done")
                           : security.done === 0 ? t("first.cell.security.none") : t("first.cell.security.some", { done: security.done, of: security.of })}
                         note={security.done === security.of ? t("first.cell.security.all", { n: security.of })
                           : t("first.cell.security.left", { n: security.of - security.done })} />
              )}
            </ol>
          </div>
        </div>
      </section>
      <div className="two">
        {more.length > 0 && (
        <section className="says wide" aria-labelledby="first-steps-h">
          <div className="card-head">
            <div className="card-title"><h2 id="first-steps-h">{t("first.more")}</h2><span className="quiet-3">{t("first.steps.sub")}</span></div>
          </div>
          <ul className="rows first-steps">
            {more.map((step) => {
              const go = goOf(step.code, account);
              const text = step.code === "open_pull_request"
                ? (command === null ? t("first.step.open_pull_request.text.plain") : t("first.step.open_pull_request.text", { command }))
                : step.code === "which_repositories"
                  ? (day.automatic !== null && day.automatic.own < day.automatic.of
                    ? t("first.step.which_repositories.text.some", { own: day.automatic.own, of: day.automatic.of })
                    : t("first.step.which_repositories.text.all"))
                  : t(`first.step.${step.code}.text`);
              const inside = (
                <>
                  {step.state !== "optional" && <span className="quiet-3 first-state">{t(`first.state.${step.state}`)}</span>}
                  <span className="grow">
                    <span className="row-title wrap">{t(`first.step.${step.code}`)}</span>
                    <span className="row-sub">{text}</span>
                  </span>
                  <span className="first-step-go">{t(`first.step.${step.code}.go`)}</span>
                  {go.out ? <OutIcon /> : <RightIcon />}
                </>
              );
              return (
                <li key={step.code}>
                  {go.out
                    ? <a className="first-step" href={go.to} target="_blank" rel="noreferrer">{inside}</a>
                    : <Link className="first-step" to={go.to}>{inside}</Link>}
                </li>
              );
            })}
          </ul>
        </section>
        )}
        {home.ask !== null && (
          <section className={`card ${more.length > 0 ? "narrow" : "wide"}`} aria-labelledby="first-ask-h">
            <div className="card-head">
              <div className="card-title"><h2 id="first-ask-h">{t("first.ask")}</h2></div>
            </div>
            <p className="quiet-3 first-ask-sub">{t("first.ask.sub")}</p>
            <ul className="rows">
              {home.ask.suggestions.map(suggestionSaid).filter((one): one is string => one !== null).map((question) => (
                <li key={question}>
                  <Link className="first-step" to={`${base}/ask?q=${encodeURIComponent(question)}`}>
                    <span className="grow"><span className="row-title wrap">{question}</span></span><RightIcon />
                  </Link>
                </li>
              ))}
              <li><Link className="first-step" to={`${base}/ask`}><span className="grow"><span className="row-title">{t("first.ask.open")}</span></span><RightIcon /></Link></li>
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
