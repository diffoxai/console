import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { StrictMode } from "react";
import { MemoryRouter } from "react-router";
import { vi } from "vitest";
import { createApi, publicGet, revokeRequest, tokenRequest } from "../api/client";
import type { Meta } from "../api/types";
import { newQueryClient } from "../api/queries";
import { App } from "../app/App";
import { ServicesProvider, type Services } from "../app/services";
import type { SystemTheme } from "../app/theme";
import { Session } from "../auth/session";
import askAnswered from "./fixtures/ask_conversation_answered.json";
import askFailedKeyMissing from "./fixtures/ask_conversation_failed_key_missing.json";
import askFailedNoCredit from "./fixtures/ask_conversation_failed_key_no_credit.json";
import askFailedKeyRefused from "./fixtures/ask_conversation_failed_key_refused.json";
import askFailedOther from "./fixtures/ask_conversation_failed_other.json";
import askFailedUnreadable from "./fixtures/ask_conversation_failed_repository_unreadable.json";
import askTalkMissing from "./fixtures/ask_conversation_missing.json";
import askPending from "./fixtures/ask_conversation_pending.json";
import askTalks from "./fixtures/ask_conversations.json";
import missing from "./fixtures/installation_missing.json";
import costs7 from "./fixtures/costs_7.json";
import costs30 from "./fixtures/costs_30.json";
import costs90 from "./fixtures/costs_90.json";
import costsPerson30 from "./fixtures/costs_person_30.json";
import costsPersonNobody30 from "./fixtures/costs_person_nobody_30.json";
import costsMember from "./fixtures/costs_member.json";
import costsMemberSelf from "./fixtures/costs_member_self.json";
import costsMemberOther from "./fixtures/costs_member_other.json";
import installations from "./fixtures/installations.json";
import me from "./fixtures/me.json";
import meta from "./fixtures/meta.json";
import revoke from "./fixtures/revoke.json";
import dashboard30 from "./fixtures/dashboard_30.json";
import dashboard7 from "./fixtures/dashboard_7.json";
import dashboard90 from "./fixtures/dashboard_90.json";
import dashboard30Diary from "./fixtures/dashboard_30_diary.json";
import repos30 from "./fixtures/diary_repositories_30.json";
import repos7 from "./fixtures/diary_repositories_7.json";
import repos90 from "./fixtures/diary_repositories_90.json";
import reposMember from "./fixtures/diary_repositories_member.json";
import timeline30 from "./fixtures/diary_timeline_30_all.json";
import timeline30Page2 from "./fixtures/diary_timeline_30_all_page_2.json";
import timeline30Api from "./fixtures/diary_timeline_30_api.json";
import timeline30Fix from "./fixtures/diary_timeline_30_fix.json";
import timeline30Q from "./fixtures/diary_timeline_30_q.json";
import timeline7 from "./fixtures/diary_timeline_7.json";
import timeline90 from "./fixtures/diary_timeline_90.json";
import findingLines from "./fixtures/finding_lines.json";
import findingSentences from "./fixtures/finding_sentences.json";
import findings30 from "./fixtures/findings_30.json";
import findings30Blocking from "./fixtures/findings_30_blocking.json";
import findings30None from "./fixtures/findings_30_none.json";
import findings30Page2 from "./fixtures/findings_30_page_2.json";
import findings30Q from "./fixtures/findings_30_q.json";
import findings30Security from "./fixtures/findings_30_security.json";
import findings30Unchanged from "./fixtures/findings_30_unchanged.json";
import findings30Web from "./fixtures/findings_30_web.json";
import findings7 from "./fixtures/findings_7.json";
import findingsSummary30 from "./fixtures/findings_summary_30.json";
import findingsSummary30Web from "./fixtures/findings_summary_30_web.json";
import findingsSummary7 from "./fixtures/findings_summary_7.json";
import findingsSummary90 from "./fixtures/findings_summary_90.json";
import criticalUnchanged from "./fixtures/findings_blocking_unchanged.json";
import home from "./fixtures/home.json";
import pullTitles from "./fixtures/pull_titles.json";
import pulls30 from "./fixtures/pulls_30.json";
import pulls30Critical from "./fixtures/pulls_30_critical.json";
import pulls30None from "./fixtures/pulls_30_none.json";
import pulls30Open from "./fixtures/pulls_30_open.json";
import pulls30Page2 from "./fixtures/pulls_30_page_2.json";
import pulls30Q from "./fixtures/pulls_30_q.json";
import pulls30Web from "./fixtures/pulls_30_web.json";
import pulls7 from "./fixtures/pulls_7.json";
import pullsSummary30 from "./fixtures/pulls_summary_30.json";
import pullsSummary30Web from "./fixtures/pulls_summary_30_web.json";
import pullsSummary7 from "./fixtures/pulls_summary_7.json";
import pullsSummary90 from "./fixtures/pulls_summary_90.json";
import reviewClean from "./fixtures/review_clean.json";
import reviewCleanFindings from "./fixtures/review_clean_findings.json";
import reviewCritical from "./fixtures/review_critical.json";
import reviewCriticalFindings from "./fixtures/review_critical_findings.json";
import reviewFixed from "./fixtures/review_fixed.json";
import reviewFixedFindings from "./fixtures/review_fixed_findings.json";
import reviewMissing from "./fixtures/review_missing.json";
import reviewMixed from "./fixtures/review_mixed.json";
import reviewMixedFindings from "./fixtures/review_mixed_findings.json";
import reviewOpen from "./fixtures/review_open.json";
import reviewOpenFindings from "./fixtures/review_open_findings.json";
import reviewPartial from "./fixtures/review_partial.json";
import reviewPartialFindings from "./fixtures/review_partial_findings.json";
import reviewStopped from "./fixtures/review_stopped.json";
import reviewStoppedFindings from "./fixtures/review_stopped_findings.json";
import repoApiAreas30 from "./fixtures/repo_api_areas_30.json";
import repoApiAreas90 from "./fixtures/repo_api_areas_90.json";
import repoApiFiles30 from "./fixtures/repo_api_files_30.json";
import repoApiFiles90 from "./fixtures/repo_api_files_90.json";
import repoApiHealth30 from "./fixtures/repo_api_health_30.json";
import repoApiHealth90 from "./fixtures/repo_api_health_90.json";
import repoApiPeople30 from "./fixtures/repo_api_people_30.json";
import repoApiPeople90 from "./fixtures/repo_api_people_90.json";
import repoApiRow30 from "./fixtures/repo_api_row_30.json";
import repoApiRow90 from "./fixtures/repo_api_row_90.json";
import repoApiShipped30 from "./fixtures/repo_api_shipped_30.json";
import repoApiShipped90 from "./fixtures/repo_api_shipped_90.json";
import repoApiSummary30 from "./fixtures/repo_api_summary_30.json";
import repoApiTimeline90 from "./fixtures/repo_api_timeline_90.json";
import repoMemberShipped30 from "./fixtures/repo_member_shipped_30.json";
import repoMemberSummary30 from "./fixtures/repo_member_summary_30.json";
import repoWebShipped30 from "./fixtures/repo_web_shipped_30.json";
import repoWebSummary30 from "./fixtures/repo_web_summary_30.json";
import repoMemberHealth30 from "./fixtures/repo_member_health_30.json";
import repoMemberPeople30 from "./fixtures/repo_member_people_30.json";
import repoMemberRow30 from "./fixtures/repo_member_row_30.json";
import repoMemberTimeline30 from "./fixtures/repo_member_timeline_30.json";
import repoUnknownRow from "./fixtures/repo_unknown_row_30.json";
import repoWebAreas30 from "./fixtures/repo_web_areas_30.json";
import repoWebFiles30 from "./fixtures/repo_web_files_30.json";
import repoWebHealth30 from "./fixtures/repo_web_health_30.json";
import repoWebPeople30 from "./fixtures/repo_web_people_30.json";
import repoWebRow30 from "./fixtures/repo_web_row_30.json";
import repoWebTimeline30 from "./fixtures/repo_web_timeline_30.json";
import person30 from "./fixtures/person_30.json";
import person7 from "./fixtures/person_7.json";
import person90 from "./fixtures/person_90.json";
import personMemberOther from "./fixtures/person_member_other.json";
import personMemberSelf from "./fixtures/person_member_self.json";
import personMissing from "./fixtures/person_missing.json";
import teamHours30 from "./fixtures/team_hours_30.json";
import teamHours7 from "./fixtures/team_hours_7.json";
import teamHours90 from "./fixtures/team_hours_90.json";
import teamHoursMember from "./fixtures/team_hours_member.json";
import teamPeople30 from "./fixtures/team_people_30.json";
import teamPeople7 from "./fixtures/team_people_7.json";
import teamPeople90 from "./fixtures/team_people_90.json";
import teamPeopleMember from "./fixtures/team_people_member.json";
import reviews from "./fixtures/reviews.json";
import security from "./fixtures/security.json";
import securityAgent from "./fixtures/security_agent.json";
import securityApi from "./fixtures/security_api.json";
import securityCode from "./fixtures/security_code.json";
import securityDependency from "./fixtures/security_dependency.json";
import problemAgent from "./fixtures/security_problem_agent.json";
import problemCode from "./fixtures/security_problem_code.json";
import problemDependency from "./fixtures/security_problem_dependency.json";
import problemSecret from "./fixtures/security_problem_secret.json";
import securitySecret from "./fixtures/security_secret.json";
import settingsAccount from "./fixtures/settings_account.json";
import settingsAccountMember from "./fixtures/settings_account_member.json";
import settingsKeyMember from "./fixtures/settings_key_member.json";
import settingsKeyPresent from "./fixtures/settings_key_present.json";
import settingsRepositories from "./fixtures/settings_repositories.json";
import settingsRepositoriesMember from "./fixtures/settings_repositories_member.json";
import byCode from "./fixtures/token_by_code.json";
import { fakeFetch, tabStorage, tokensOf, type Asked, type Recorded } from "./server";

/** The console as a test draws it: the recorded server, a signed-in browser, a clock, and the page at an address. */
export const BASE = "/api/v1";
export const BACK = "https://diffox.ai/console/signed-in";
export const NOON = Date.parse("2026-12-06T12:00:00Z");
/** The recorded accounts: `acme`, which the person owns, and `beta`, where they are a member. */
export const [ACME, BETA] = installations.body.items;
/** The same answer for a person who reads one account. */
export const ONE_ACCOUNT: Recorded = { ...installations, body: { ...installations.body, items: [ACME] } };
export const NO_ACCOUNT: Recorded = { ...installations, body: { ...installations.body, items: [] } };

/** The recorded dashboards, by the period asked. */
export const DASHBOARDS: Record<string, Recorded> = { "7": dashboard7, "30": dashboard30, "90": dashboard90 };

/** The recorded search of the pull requests, and the repository one list and one summary were recorded for. */
export const PULLS_Q = "#15";
export const PULLS_REPOSITORY = "acme/web";

/** The recorded answer to a read of the pull requests, by what was asked: each recording was made with one thing asked
 *  beside the period, and anything else asked falls to the whole list. */
function pullsFor(path: string): Recorded | undefined {
  const at = /\/installations\/\d+\/pulls(\/summary)?(?:\?(.*))?$/.exec(path);
  if (at === null) return undefined;
  const asked = new URLSearchParams(at[2] ?? "");
  const web = asked.get("repository") === PULLS_REPOSITORY;
  if (at[1] !== undefined) {
    if (web) return pullsSummary30Web;
    return { "7": pullsSummary7, "30": pullsSummary30, "90": pullsSummary90 }[asked.get("days") ?? ""] ?? missing;
  }
  if (web) return pulls30Web;
  if (asked.get("days") === "7") return pulls7;
  if (asked.has("q")) return asked.get("q") === PULLS_Q ? pulls30Q : pulls30None;
  if (asked.get("tab") === "open") return pulls30Open;
  if (asked.get("tab") === "critical") return pulls30Critical;
  if (asked.get("page") === "2") return pulls30Page2;
  return pulls30;
}

/** The repository one security answer was recorded for, and the four problems recorded whole, one a kind. */
export const SECURITY_REPOSITORY = "acme/api";
export const PROBLEMS: Recorded[] = [problemSecret, problemCode, problemDependency, problemAgent];

/** The recorded answer to a read of the security screen: the whole, one repository's, one kind's, or one problem. */
function securityFor(path: string): Recorded | undefined {
  const one = /\/installations\/\d+\/security\/problems\/([^/?]+)$/.exec(path);
  if (one !== null) return PROBLEMS.find((problem) => (problem.body as { problem_id: string }).problem_id === one[1]) ?? missing;
  const at = /\/installations\/\d+\/security(?:\?(.*))?$/.exec(path);
  if (at === null) return undefined;
  const asked = new URLSearchParams(at[1] ?? "");
  if (asked.get("repository") === SECURITY_REPOSITORY) return securityApi;
  return { secret: securitySecret, code: securityCode, dependency: securityDependency, agent: securityAgent }[asked.get("kind") ?? ""] ?? security;
}

/** The reviews recorded whole, each with the findings it showed, by the review's id. */
export const REVIEWS: Record<string, [Recorded, Recorded]> = {
  "a-15": [reviewMixed, reviewMixedFindings], "a-14": [reviewFixed, reviewFixedFindings], "a-api": [reviewCritical, reviewCriticalFindings],
  "a-web": [reviewOpen, reviewOpenFindings], "a-vault": [reviewClean, reviewCleanFindings], "a-17": [reviewStopped, reviewStoppedFindings],
  "a-19": [reviewPartial, reviewPartialFindings],
};

/** The recorded answer to a read of one review or of its findings; a review that was not recorded is not found. */
function reviewFor(path: string): Recorded | undefined {
  const at = /\/installations\/\d+\/reviews\/([^/?]+)(\/findings)?$/.exec(path);
  if (at === null) return undefined;
  const recorded = REVIEWS[decodeURIComponent(at[1] ?? "")];
  return recorded === undefined ? reviewMissing : recorded[at[2] === undefined ? 0 : 1];
}

/** The recorded search of the repository log, and the kind one list was recorded for. */
export const TIMELINE_Q = "reviewed";
export const TIMELINE_KIND = "fix";

/** The recorded answer to a read of the repository log, by what was asked: each recording was made with one thing asked
 *  beside the period, and anything else asked falls to the whole thirty days. */
function timelineFor(path: string): Recorded | undefined {
  const at = /\/installations\/\d+\/diary\/timeline(?:\?(.*))?$/.exec(path);
  if (at === null) return undefined;
  const asked = new URLSearchParams(at[1] ?? "");
  if (asked.get("repository") === SECURITY_REPOSITORY) return timeline30Api;
  if (asked.get("days") === "7") return timeline7;
  if (asked.get("days") === "90") return timeline90;
  if (asked.has("q")) return asked.get("q") === TIMELINE_Q ? timeline30Q : { ...timeline30Q, body: { ...timeline30Q.body, matches: 0, dots: [], list: { ...timeline30Q.body.list, items: [], total: 0 } } };
  if (asked.get("kind") === TIMELINE_KIND) return timeline30Fix;
  if (asked.get("page") === "2") return timeline30Page2;
  return timeline30;
}

/** The dashboard recorded in the repository diary's own world, where the repositories carry the ids the diary's answers
 *  carry: what the repositories screen joins its rows with. `DASHBOARDS` are another world's, with other ids. */
export const DIARY_DASHBOARD: Recorded = dashboard30Diary;

/** The recorded answer to a read of the diary repository by repository: the owner's account over each period, and the
 *  member's, whose one repository's history the diary never read. */
function repositoriesFor(path: string): Recorded | undefined {
  const at = /\/installations\/(\d+)\/diary\/repositories\?days=(\d+)$/.exec(path);
  if (at === null) return undefined;
  if (at[1] === String(BETA?.installation_id)) return reposMember;
  return { "7": repos7, "30": repos30, "90": repos90 }[at[2] ?? ""] ?? missing;
}

/** The repositories one repository's own screen was recorded for: `acme/api` over thirty and ninety days, `acme/web`
 *  over thirty, and the member's `beta/site`, which nobody read. A period that was not recorded falls to the thirty days. */
export const REPO_API = "acme/api";
export const REPO_WEB = "acme/web";
export const REPO_MEMBER = "beta/site";
const REPO_ANSWERS: Record<string, Record<string, Recorded>> = {
  [`${REPO_API} 30`]: { row: repoApiRow30, health: repoApiHealth30, files: repoApiFiles30, people: repoApiPeople30, areas: repoApiAreas30, summary: repoApiSummary30, shipped: repoApiShipped30 },
  [`${REPO_API} 90`]: { row: repoApiRow90, health: repoApiHealth90, files: repoApiFiles90, people: repoApiPeople90, areas: repoApiAreas90, timeline: repoApiTimeline90, shipped: repoApiShipped90 },
  [`${REPO_WEB} 30`]: { row: repoWebRow30, health: repoWebHealth30, files: repoWebFiles30, people: repoWebPeople30, areas: repoWebAreas30, timeline: repoWebTimeline30, summary: repoWebSummary30, shipped: repoWebShipped30 },
  [`${REPO_MEMBER} 30`]: { row: repoMemberRow30, health: repoMemberHealth30, people: repoMemberPeople30, timeline: repoMemberTimeline30, summary: repoMemberSummary30, shipped: repoMemberShipped30 },
};

/** The recorded answer to one of the reads one repository's screen makes: its own row, a view of the insights, or its
 *  timeline where one was recorded for it. A repository that was not recorded is the server's own refusal of a name the
 *  reader's list does not offer; a view that was not recorded for a repository is not found. */
function repositoryFor(path: string): Recorded | undefined {
  const at = /\/installations\/\d+\/diary\/(repositories|timeline|summary|shipped|insights\/(health|files|people|areas))\?(.*)$/.exec(path);
  if (at === null) return undefined;
  const asked = new URLSearchParams(at[3] ?? "");
  const repository = asked.get("repository");
  if (repository === null) return undefined;
  const what = at[1] === "repositories" ? "row" : at[1] === "timeline" || at[1] === "summary" || at[1] === "shipped" ? at[1] : at[2] ?? "";
  const answers = REPO_ANSWERS[`${repository} ${asked.get("days")}`] ?? REPO_ANSWERS[`${repository} 30`];
  if (what === "timeline") return answers?.timeline;
  if (answers === undefined) return repoUnknownRow;
  return answers[what] ?? missing;
}

/** The account one person's page was recorded for in the owner's account, and the member's own in theirs. */
export const PERSON = (person30.body as { person: { login: string } }).person.login;
export const PERSON_SELF = (personMemberSelf.body as { person: { login: string } }).person.login;

/** The recorded answer to a read of the team screen (the people view and the hours of every repository, over each
 *  period; the member's account has one recording of each) or of a person's own page: the recorded account's over each
 *  period, the member's own, the server's refusal of the member asking for anybody else's, and of an account nobody is. */
function teamFor(path: string): Recorded | undefined {
  const page = /\/installations\/(\d+)\/diary\/people\/([^/?]+)\?days=(\d+)$/.exec(path);
  if (page !== null) {
    const login = decodeURIComponent(page[2] ?? "").toLowerCase();
    if (page[1] === String(BETA?.installation_id)) return login === PERSON_SELF.toLowerCase() ? personMemberSelf : personMemberOther;
    if (login !== PERSON.toLowerCase()) return personMissing;
    return { "7": person7, "30": person30, "90": person90 }[page[3] ?? ""] ?? missing;
  }
  const view = /\/installations\/(\d+)\/diary\/insights\/(people|hours)\?days=(\d+)$/.exec(path);
  if (view === null) return undefined;
  const member = view[1] === String(BETA?.installation_id);
  if (view[2] === "people") return member ? teamPeopleMember : { "7": teamPeople7, "30": teamPeople30, "90": teamPeople90 }[view[3] ?? ""] ?? missing;
  return member ? teamHoursMember : { "7": teamHours7, "30": teamHours30, "90": teamHours90 }[view[3] ?? ""] ?? missing;
}

/** The recorded answer to a read of the costs: the owner's account over each period, one person's work there and the
 *  server's answer for an account it holds no work of; in the member's account, the server's refusal of the whole team
 *  and of anybody else's work, and the member's own. */
function costsFor(path: string): Recorded | undefined {
  const at = /\/installations\/(\d+)\/costs\?(.*)$/.exec(path);
  if (at === null) return undefined;
  const asked = new URLSearchParams(at[2] ?? "");
  const login = asked.get("login");
  if (at[1] === String(BETA?.installation_id)) {
    if (login === null) return costsMember;
    return login.toLowerCase() === PERSON_SELF.toLowerCase() ? costsMemberSelf : costsMemberOther;
  }
  if (login !== null) return login.toLowerCase() === PERSON.toLowerCase() ? costsPerson30 : costsPersonNobody30;
  return { "7": costs7, "30": costs30, "90": costs90 }[asked.get("days") ?? ""] ?? missing;
}

/** The recorded search of the findings. */
export const FINDINGS_Q = "pay";

/** The recorded answer to a read of the findings screen, by what was asked; as `pullsFor`, each recording was made
 *  with one thing asked beside the period. The home page's own read of the list is not one of these. */
function findingsFor(path: string): Recorded | undefined {
  const at = /\/installations\/\d+\/findings(\/summary)?(?:\?(.*))?$/.exec(path);
  if (at === null) return undefined;
  const asked = new URLSearchParams(at[2] ?? "");
  const web = asked.get("repository") === PULLS_REPOSITORY;
  if (at[1] !== undefined) {
    if (web) return findingsSummary30Web;
    return { "7": findingsSummary7, "30": findingsSummary30, "90": findingsSummary90 }[asked.get("days") ?? ""] ?? missing;
  }
  if (!asked.has("page_size")) return undefined;
  if (web) return findings30Web;
  if (asked.get("days") === "7") return findings7;
  if (asked.has("q")) return asked.get("q") === FINDINGS_Q ? findings30Q : findings30None;
  if (asked.get("class") === "blocking") return findings30Blocking;
  if (asked.get("outcome") === "unchanged") return findings30Unchanged;
  if (asked.get("category") === "security") return findings30Security;
  if (asked.get("page") === "2") return findings30Page2;
  return findings30;
}

/** The conversations recorded whole, by their own ids: one answered twice, one whose answer is coming, and one for each
 *  reason a question is not answered. They are the owner's account's; no conversation was recorded for the other. */
export const TALKS: Recorded[] = [askAnswered, askPending, askFailedKeyRefused, askFailedNoCredit, askFailedKeyMissing,
                                  askFailedUnreadable, askFailedOther];

/** The recorded answer to a read of the person's conversations in the owner's account, or of one of them. */
function askFor(one: Asked): Recorded | undefined {
  const at = /\/installations\/21\/conversations(?:\/([^/?]+))?$/.exec(one.path);
  if (one.method !== "GET" || at === null) return undefined;
  if (at[1] === undefined) return askTalks;
  return TALKS.find((talk) => String((talk.body as { conversation_id: number }).conversation_id) === at[1]) ?? askTalkMissing;
}

/** The recorded answer to one of the settings screen's three reads: the account the person owns (with a key stored), or
 *  the one where they are a member. A save is each test's own to answer. */
function settingsFor(one: Asked): Recorded | undefined {
  const at = /\/installations\/(\d+)\/(repositories|settings|key)$/.exec(one.path);
  if (one.method !== "GET" || at === null) return undefined;
  const member = at[1] === String(BETA?.installation_id);
  if (at[2] === "repositories") return member ? settingsRepositoriesMember : settingsRepositories;
  if (at[2] === "settings") return member ? settingsAccountMember : settingsAccount;
  return member ? settingsKeyMember : settingsKeyPresent;
}

export function world(options: { signedIn?: boolean; reply?: (asked: Asked) => Recorded | Response | Promise<Recorded | Response> | undefined } = {}) {
  /** The browser's storage, which every tab shares, and this tab's own. */
  const browser = tabStorage();
  const tab = tabStorage();
  const clock = { at: NOON };
  const leave = vi.fn<(url: string) => void>();
  /** The person's own choices, and a system whose theme a test can turn. */
  const choices = tabStorage();
  const heard = new Set<() => void>();
  let systemDark = false;
  const system: SystemTheme = {
    dark: () => systemDark,
    watch: (listener) => {
      heard.add(listener);
      return () => void heard.delete(listener);
    },
  };
  const turnSystem = (dark: boolean) => {
    systemDark = dark;
    for (const listener of [...heard]) listener();
  };
  const { fetcher, asked } = fakeFetch((one) => {
    const special = options.reply?.(one);
    if (special !== undefined) return special;
    if (one.path === `${BASE}/me`) return me;
    if (one.path === `${BASE}/meta`) return meta;
    if (one.path === `${BASE}/installations`) return installations;
    if (one.path === `${BASE}/auth/token`) return byCode;
    if (one.path === `${BASE}/auth/revoke`) return revoke;
    const board = /\/installations\/\d+\/dashboard\?days=(\d+)$/.exec(one.path);
    if (board !== null) return DASHBOARDS[board[1] ?? ""] ?? missing;
    if (/\/installations\/\d+\/reviews\?days=\d+$/.test(one.path)) return reviews;
    const pulls = pullsFor(one.path);
    if (pulls !== undefined) return pulls;
    const findings = findingsFor(one.path);
    if (findings !== undefined) return findings;
    const checks = securityFor(one.path);
    if (checks !== undefined) return checks;
    const repository = repositoryFor(one.path);
    if (repository !== undefined) return repository;
    const team = teamFor(one.path);
    if (team !== undefined) return team;
    const costs = costsFor(one.path);
    if (costs !== undefined) return costs;
    const repositories = repositoriesFor(one.path);
    if (repositories !== undefined) return repositories;
    const changes = timelineFor(one.path);
    if (changes !== undefined) return changes;
    const review = reviewFor(one.path);
    if (review !== undefined) return review;
    const setting = settingsFor(one);
    if (setting !== undefined) return setting;
    const talk = askFor(one);
    if (talk !== undefined) return talk;
    if (/\/installations\/\d+\/github\/pull-titles\?/.test(one.path)) return pullTitles;
    if (/\/installations\/\d+\/home\?days=\d+$/.test(one.path)) return home;
    if (/\/installations\/\d+\/findings\?days=\d+&class=blocking&outcome=unchanged$/.test(one.path)) return criticalUnchanged;
    if (/\/installations\/\d+\/github\/finding-sentences\?/.test(one.path)) return findingSentences;
    if (/\/installations\/\d+\/github\/finding-lines\?/.test(one.path)) return findingLines;
    return missing;
  });
  const token = tokenRequest(BASE, fetcher);
  const session = new Session(browser, token, { now: () => clock.at });
  if (options.signedIn !== false) session.adopt(tokensOf(byCode));
  const services: Services = {
    apiBase: BASE, session, api: createApi(BASE, session, fetcher), meta: () => publicGet<Meta>(BASE, "/meta", fetcher),
    token, revoke: revokeRequest(BASE, fetcher), tab,
    redirectUri: BACK, leave, choices, system, answerPollMs: 25, searchWaitMs: 0,
  };
  return { services, asked, leave, browser, tab, session, clock, choices, heard, turnSystem };
}

/** Draws the console at `path`. `twice` mounts every effect twice, as a development build does. */
export function show(path: string, services: Services, twice = false) {
  const console_ = (
    <ServicesProvider services={services}>
      <QueryClientProvider client={newQueryClient(0)}>
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>
    </ServicesProvider>
  );
  return render(twice ? <StrictMode>{console_}</StrictMode> : console_);
}
