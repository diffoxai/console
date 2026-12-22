/** The API's answers the console reads so far, as the server's own tests record them (`src/test/fixtures`). */

/** `GET /meta`: what this server is and how a person signs in to it. Asked without a token. */
export interface Meta {
  api_version: string;
  /** The release this server is (`v0.207`), named by its deploy; `null` where nobody named it (a server built by hand). */
  release: string | null;
  capabilities: Record<string, unknown>;
  languages: string[];
  products: string[];
  sign_in: { provider: string; app_slug: string; install_url: string };
  /** The site's own pages this server serves beside the console (`/`, `/help`, …), by their English address: none on a
   *  server with no site of its own. NOT SAID BY AN OLDER SERVER, which is not the same as none. */
  site_pages?: string[];
}

/** `POST /auth/token`: the two tokens of a sign-in. Both are opaque, and the GitHub token is never among them. */
export interface TokenAnswer {
  access_token: string;
  /** Seconds the access token lives from the moment it was given. */
  expires_in: number;
  refresh_token: string;
  /** RFC 3339, UTC: when the refresh token stops being taken. */
  refresh_expires_at: string;
  token_type: "Bearer";
}

/** `GET /me`: who is signed in. */
export interface Me {
  github_user_id: number;
  login: string;
  avatar_url: string;
  is_operator: boolean;
  session: { expires_at: string };
}

export type Role = "owner" | "member";

/** What a reader counts over: the whole account, or the repositories GitHub shows them; and how well that was read. */
export interface Scope {
  kind: "account" | "visible";
  state: "ok" | "cut" | "unreadable";
}

/** Where an account stands with this server: not seen yet, being set up, waiting, on, or turned off. */
export type AccountState = "arriving" | "setting_up" | "pending" | "allowed" | "blocked";

/** A share as the two counts it is of: never a ratio over nothing, which is `null` where it would be. */
export interface Share {
  numerator: number;
  denominator: number;
}

/** A count beside the same count over the window before, `null` where that window is not on record. */
export interface Counted {
  current: number;
  previous: number | null;
}

/** One day of `Dashboard.by_day` (UTC). Every count is `null` on a day that is not on record: nobody was looking. */
export interface DayFound {
  day: string;
  caught: number | null;
  /** Lines changed before the merge. */
  changed: number | null;
  /** Merged as they were; `unchanged_blocking` are the blocking ones among them. */
  unchanged: number | null;
  unchanged_blocking: number | null;
  open: number | null;
}

/**
 * `GET /installations/{id}/dashboard?days=`: what was found in the period and what became of it. Every figure is
 * `null` where the reader's repositories could not be read from GitHub (`scope.state: "unreadable"`).
 * `by_day` and `fixed_before_merge_previous` are the server's from its commit `7d065532`; an older server leaves them out.
 */
export interface Dashboard {
  scope: Scope;
  days: number;
  pull_requests_reviewed: Counted | null;
  findings_on_prs: Counted | null;
  by_class: { blocking: number; minor: number; suggestion: number } | null;
  critical_merged_unchanged: number | null;
  fixed_before_merge: Share | null;
  fixed_before_merge_previous?: Share | null;
  /** `median_s` is `null` under the server's floor of measured fixes: it says how many, and no time. */
  time_to_fix: { measured: number; median_s: number | null; p90_s: number | null } | null;
  by_repository: { repository: { repository_id: number | null; full_name: string }; caught: number; fixed_before_merge: Share | null }[] | null;
  by_day?: DayFound[] | null;
  trend: { week_start: string; caught: number; fixed_before_merge: Share | null }[] | null;
}

/** A repository as an answer names it. `repository_id` is `null` for a review made before ids were kept. */
export interface RepositoryRef {
  repository_id: number | null;
  full_name: string;
}

/** Where a review stands: still running, finished, finished in part, or stopped before it ran (`stopped_because`). */
export type ReviewState = "running" | "finished" | "partial" | "stopped";

/** One review in `GET /installations/{id}/reviews`. The pull request's title is not here: the server keeps none. */
export interface ReviewItem {
  review_id: string;
  repository: RepositoryRef;
  pr: number;
  created_at: string;
  state: ReviewState;
  stopped_because: string | null;
  /** The findings shown on the pull request, by class; `null` where the server counted none for it (a review that
   *  never got as far as posting), which is not a count of zero. */
  findings: { blocking: number; minor: number; suggestion: number; total: number } | null;
  /** How many of them merged as they were. */
  merged_unchanged: number;
}

/** `GET /installations/{id}/reviews?days=`: the period's reviews, newest first, a page at a time. */
export interface ReviewList {
  scope: Scope;
  days: number;
  items: ReviewItem[];
  total: number;
}

/**
 * How a reviewed pull request ended, decided by the server once: still `open`; `closed` without merging; and for a
 * merged one `critical` (a blocking finding merged as it was written), `unchanged` (any finding did), `fixed` (none
 * did and at least one was changed before the merge), `clean` (a review ran and posted nothing), `not_run` (no review
 * of it ran, so nothing found is not said of it) and `unread` (findings were posted and the merge check has no word).
 */
export type PullEnding = "open" | "closed" | "critical" | "unchanged" | "fixed" | "clean" | "not_run" | "unread";

/** One pull request in `GET /installations/{id}/pulls`. Its title is not here: the server keeps none. */
export interface PullItem {
  repository: RepositoryRef;
  pr: number;
  /** Its newest review, and how many the period holds of it. */
  review_id: string;
  reviews: number;
  /** The first review ever made of it, whatever the period, and the newest. */
  first_review_at: string;
  last_review_at: string;
  merged_at: string | null;
  closed_at: string | null;
  ending: PullEnding;
  /** Whether its newest review that ran could not read every file. */
  partial: boolean;
  /** The findings shown on it, one per comment and by class; `null` where no review of it ran. */
  findings: { blocking: number; minor: number; suggestion: number; total: number } | null;
  /**
   * What the merge check said of those findings: how many it gave a word on, and of them the ones changed before the
   * merge, the ones that merged as they were, and the blocking ones among those. `null` WHERE IT GAVE NO WORD ON ANY
   * (still open, closed without merging, never read, merged and not checked yet): not a count of zero. The findings
   * it has no word on are what is left of `findings.total`.
   */
  at_merge: { judged: number; changed: number; unchanged: number; unchanged_blocking: number } | null;
}

/** The tabs a list of pull requests offers. Not a partition: a pull request can be in several. */
export type PullTab = "all" | "open" | "critical" | "unchanged" | "partial";

/** `GET /installations/{id}/pulls?days=&repository=&tab=&q=&page=&page_size=`: the period's reviewed pull requests,
 *  the one reviewed last first. Where the reader's repositories could not be read, every count is `null`. */
export interface PullList {
  scope: Scope;
  days: number;
  items: PullItem[];
  page: number;
  page_size: number;
  total: number | null;
  pages: number | null;
  tabs: Record<PullTab, number> | null;
  repositories: string[] | null;
}

/** One day of `GET …/pulls/summary`: the pull requests whose newest review was made in it, by ending. `by_ending` is
 *  `null` on a day nobody was looking (before the account was installed): not zeros. */
export interface PullDay {
  day: string;
  by_ending: Record<PullEnding, number> | null;
}

/** `GET /installations/{id}/pulls/summary?days=&repository=`: what the reviews screen draws above its list. */
export interface PullSummary {
  scope: Scope;
  days: number;
  pull_requests_reviewed: Counted | null;
  by_day: PullDay[] | null;
  /** How long a merge took from the first review: over how many, and the median, `null` over too few to say. */
  first_review_to_merge: { measured: number; median_s: number | null } | null;
  open: { count: number; oldest_first_review_at: string | null } | null;
  time_to_fix: { measured: number; median_s: number | null; p90_s: number | null } | null;
}

/**
 * `GET /installations/{id}/github/pull-titles?pr=owner/name%23123`: the titles as GitHub states them now, read with
 * the person's own token and kept nowhere. A pull request GitHub gave no title for has `title: null`; one the
 * account did not review, or the reader may not read, is left out. `state: "unreadable"` is the whole read failing.
 */
export interface PullTitles {
  scope: Scope;
  state: "ok" | "unreadable";
  items: { repository: string; pr: number; title: string | null; url: string }[];
}

/** A note about a repository's open security problems (`GET …/home`). */
export interface SecurityNote {
  source: "security";
  tone: string;
  repository: RepositoryRef;
  severity: string;
  section: "code" | "rules";
  /** How many problems are open; `place` is where the heaviest one is. */
  open: number;
  live_key: boolean;
  issuer: string | null;
  place: string | null;
  at: string | null;
}

/** A change as a note names it: a merged pull request, or a commit with no pull request (`pr: null`). */
export interface NotedChange {
  sha: string;
  repository: RepositoryRef;
  pr: number | null;
  headline: string;
}

/** A note about changes that tripped one of the repository log's attention rules (`GET …/home`). */
export interface DiaryNote {
  source: "diary";
  tone: string;
  /** Which rule: the agents' settings, the database structure, payment code, deployment settings, package files. */
  rule: string;
  day: string;
  files: string[];
  changes: { count: number; newest: NotedChange[] };
}

export type Note = SecurityNote | DiaryNote;

/** `GET /installations/{id}/home?days=`: the opening page but its figures. `notes` is `null` before the first review. */
export interface Home {
  scope: Scope;
  state: "ok" | "unreadable" | "no_repository";
  /** Whether any review of the account has finished. Until one has, the page is the first day's (`first_day`). */
  ever_reviewed: boolean;
  first_day: FirstDay | null;
  notes: { items: Note[]; reading: boolean } | null;
  ask: AskBox | null;
}

export type FirstStepCode = "add_key" | "open_pull_request" | "first_security_check" | "scan_code" | "which_repositories";
export type FirstStepState = "next" | "waiting" | "running" | "finished" | "optional";

/**
 * The first day of an account, while none of its reviews has finished: what is in place and what comes next, as the
 * server decided it for both consoles. A count GitHub's list would have given is `null` without it: `repositories`,
 * `security` (also `null` where the checks read no repository of the reader's) and `automatic`.
 */
export interface FirstDay {
  repositories: number | null;
  installed_at: string | null;
  first_review: "running" | "waiting";
  /** What a waiting first review waits for: a pull request, or the account being turned on. `null` while one runs. */
  waits_for: "pull_request" | "account" | null;
  security: { done: number; of: number; running: boolean } | null;
  /** How many of the reader's repositories are reviewed without being asked. */
  automatic: { own: number; of: number } | null;
  steps: { code: FirstStepCode; state: FirstStepState }[];
}

/** One finding in `GET …/findings`. Its sentence and its lines are not here: the server keeps neither. */
export interface FindingItem {
  finding_ref: string;
  severity: FindingClass;
  category: string;
  file: string;
  line: number | null;
  end_line: number | null;
  comment_url: string | null;
  outcome: FindingOutcome | null;
  /** Its 👍 and 👎 as the reaction scan last read them; `null` where no scan has read the comment yet. */
  reactions: { up: number | null; down: number | null };
  review_id: string;
  repository: RepositoryRef;
  pr: number;
  created_at: string;
}

export type FindingClass = "blocking" | "minor" | "suggestion";
/** What became of a finding: its lines merged as they were, were changed before the merge, or its pull request is
 *  still open. One with none of the three has no outcome. */
export type FindingOutcome = "unchanged" | "changed" | "open";

/** What each control of the findings list would list under the other two. */
export interface FindingCounts {
  classes: Record<"all" | FindingClass, number>;
  outcomes: Record<"all" | FindingOutcome, number>;
  categories: { category: string; count: number }[];
}

/** `GET …/findings?days=&repository=&class=&outcome=&category=&q=&page=&page_size=`: the period's findings shown on a
 *  pull request, newest first, a page at a time. Where the reader's repositories could not be read every count is `null`. */
export interface FindingList {
  scope: Scope;
  days: number;
  items: FindingItem[];
  page: number;
  page_size: number;
  total: number | null;
  pages: number | null;
  counts: FindingCounts | null;
  repositories: string[] | null;
}

/** One category's findings in `GET …/findings/summary`, and how they ended. What is left of `caught` has no outcome. */
export interface CategoryFound {
  category: string;
  caught: number;
  changed: number;
  unchanged: number;
  unchanged_blocking: number;
  open: number;
}

/** How the team answered a finding on its pull request: `unread` is a comment no reaction scan has read yet, which is
 *  not one nobody reacted to; `down` is a 👎 whatever else it drew. */
export type Reaction = "unread" | "down" | "up" | "none";

/** `GET /installations/{id}/findings/summary?days=&repository=`: what the findings screen draws above its list. */
export interface FindingSummary {
  scope: Scope;
  days: number;
  findings_on_prs: Counted | null;
  by_class: Record<FindingClass, number> | null;
  critical_merged_unchanged: number | null;
  fixed_before_merge: Share | null;
  /** Of the comments a reaction scan read, how many drew a 👍; `null` where none was read. */
  positive_reaction: Share | null;
  by_category: CategoryFound[] | null;
  /** The findings that merged unchanged, by the reaction they drew, each with its blocking ones. */
  unchanged_by_reaction: Record<Reaction, { count: number; blocking: number }> | null;
}

/** `GET …/github/finding-sentences?finding=`: each finding's sentence as its comment on GitHub says it now. */
export interface FindingSentences {
  state: "ok" | "unreadable";
  items: { finding_ref: string; sentence: string | null }[];
}

/** The lines a finding is about: `start` is the first line's number, `flagged` the finding's own lines among them. */
export interface Excerpt {
  start: number;
  lines: string[];
  flagged: { from: number; to: number };
}

/** `GET …/github/finding-lines?finding=`: read live from GitHub as the person reading, and kept nowhere. `excerpt` is
 *  `null` where GitHub gave no text for the file or the file has no such line. */
export interface FindingLines {
  state: "ok" | "unreadable";
  items: { finding_ref: string; path: string; line: number; end_line: number | null; excerpt: Excerpt | null }[];
}

/** A finding as one review's own list gives it (`GET …/reviews/{id}/findings`): `FindingItem` without the review's facts. */
export type ReviewFinding = Omit<FindingItem, "review_id" | "repository" | "pr" | "created_at">;

/**
 * `GET /installations/{id}/reviews/{review_id}`: one review. `stopped_because` says why a review ended without
 * running. Every measurement is `null` where the record does not carry it, never a zero.
 */
export interface ReviewDetail {
  review_id: string;
  repository: RepositoryRef;
  pr: number;
  pr_url: string;
  head_sha: string | null;
  created_at: string;
  took_s: number | null;
  product: string;
  state: ReviewState;
  stopped_because: string | null;
  merged_at: string | null;
  closed_at: string | null;
  notice: { code: string; files?: string[] } | null;
  /** What it showed on the pull request, and the 👍 its comments drew: `null` where no reaction scan has read any. */
  posted: { count: number; positive_reactions: number | null };
  details: { model_calls: { count: number; at_least: boolean } | null };
}

/** What kind of work a change is, as the repository log sorts it. `auto` is a bot's change. */
export type ChangeKind = "feat" | "fix" | "docs" | "auto" | "other";
/** The attention rules one change can trip: five about the paths it touches, and a critical finding left unfixed. */
export type AttentionRule = "agent" | "schema" | "money" | "deploy" | "deps" | "critical";

/** One change as a dot of `GET …/diary/timeline`: every change that matches, with the rules it tripped. */
export interface TimelineDot {
  sha: string;
  repository_id: number;
  at: string;
  /** Its day in the account's working zone. */
  day: string;
  /** `null` while the server has not sorted the change yet. */
  kind: ChangeKind | null;
  files_changed: number | null;
  /** The rules it tripped. NOT SAID by an older server: absent is "nobody looked", never "none". */
  attention?: AttentionRule[];
}

/** One change of the timeline's list: a merged pull request, or a commit with no pull request (`pr: null`). */
export interface TimelineItem {
  sha: string;
  repository: { repository_id: number; full_name: string };
  pr: number | null;
  /** What the change is, in a line: the one sentence diffox wrote of it where there is one, else its title. */
  headline: string;
  at: string;
  author: string | null;
  kind: ChangeKind;
  files_changed: number | null;
  additions: number | null;
  deletions: number | null;
  review: { review_id: string; finding_count: number | null } | null;
}

/**
 * `GET /installations/{id}/diary/timeline?days=&repository=&kind=&q=&all=&page=&page_size=`: the period's changes,
 * each a dot, the releases, and a page of the list. `state` says why there is nothing to draw; then every field is `null`.
 */
export interface Timeline {
  scope: Scope;
  state: "ok" | "unreadable" | "no_repository";
  repositories_offered: string[];
  window: { days: number; from: string; to: string; utc_offset_minutes: number } | null;
  /** From when the diary holds every repository in sight; `since` is `null` while any is still being read. */
  history: { since: string | null; reading: boolean } | null;
  matches: number | null;
  dots: TimelineDot[] | null;
  releases: { repository: { repository_id: number; full_name: string }; tag: string; sha: string; at: string; day: string }[] | null;
  list: { of: "day" | "all"; items: TimelineItem[]; page: number; page_size: number; total: number; pages: number } | null;
}

/** One change in release notes: what a list's row says of it, without its size. */
export type NoteChange = Pick<TimelineItem, "sha" | "repository" | "pr" | "headline" | "at" | "author" | "kind">;

/**
 * `GET …/diary/release-notes`: the timeline's matches as release notes, under the same filters. THE GROUPING IS THE
 * SERVER'S, the one both consoles word: what is new, what was fixed, and the rest, each newest first, with no automatic
 * change among them. `notes` is `null` where there is nothing to read (`state` says why).
 */
export interface ReleaseNotes {
  state: "ok" | "unreadable" | "no_repository";
  notes: Record<"feat" | "fix" | "rest", NoteChange[]> | null;
}

/** A share as the diary answers one: `part` of `whole`. A share over nothing has `whole: 0`, and is no percentage. */
export interface DiaryShare {
  part: number;
  whole: number;
}

/** One repository of `GET …/diary/repositories`: what its own diary holds of the period, by itself. */
export interface RepositoryDiary {
  repository: { repository_id: number; full_name: string };
  /** Every change of the period, automatic ones included. `previous` is the period before: `null` where the diary
   *  does not hold that period of this repository, never a count of part of one. */
  records: { current: number; previous: number | null };
  automatic: number;
  /** The changes people made: what `accounts` and the two shares are over. */
  changes: number;
  accounts: number;
  fix_share: DiaryShare;
  test_share: DiaryShare;
  kinds: Record<ChangeKind | "unclassified", number>;
  /** Aligned to the answer's `days`. A day the diary does not hold of this repository is `null`, not 0. */
  by_day: (number | null)[];
  releases: { count: number; newest: { tag: string | null; at: string } | null };
  history: { read: boolean; since: string | null };
}

/**
 * `GET /installations/{id}/diary/repositories?days=&repository=`: the repositories that have something to say in the
 * period, busiest first, and how many in sight have nothing (`quiet`). EVERY ROW IS COUNTED ON ONE CALENDAR, the
 * answer's own working zone (`window.utc_offset_minutes`). `total` is the whole scope's; its `previous` is `null`
 * unless the diary holds that period of every repository in sight. `state` says why there is nothing to draw; then
 * every field below it is `null`.
 */
export interface DiaryRepositories {
  scope: Scope;
  state: "ok" | "unreadable" | "no_repository";
  repositories_offered: string[];
  window: { days: number; from: string; to: string; utc_offset_minutes: number } | null;
  /** How many changes the read looked at, and whether it stopped at the most it reads (`cut`). */
  rows: { read: number; most: number; cut: boolean } | null;
  days: string[] | null;
  repositories: RepositoryDiary[] | null;
  /** `null` too where the read stopped at its bound (`rows.cut`): a repository with no change loaded may be one whose
   *  changes were the ones lost, so nobody counted the ones with nothing. */
  quiet: number | null;
  total: { records: { current: number; previous: number | null }; automatic: number; changes: number; accounts: number } | null;
}

/** Where a note of the diary leads: the repository log's own list of the changes that tripped a rule (over `days`
 *  where the rule looks at its own span, and of one `path` for the most fixed file), or the one change it is about. */
export type NoteSee = { timeline: { rule: string; path: string | null; days: number | null } } | { change: { sha: string; repository_id: number } };

/** One thing the diary's summary says asks for an eye: the rule that raised it and how grave it is, the day of its
 *  newest change, the files it is about, how many changes it counts and the newest of them, and the figures its
 *  sentence is made of (by the rule: `findings`, `changes`, `fixes`, `prev_pct`, `cur_pct`). */
export interface AttentionItem {
  rule: string;
  severity: "security" | "attention" | "quality" | "advice" | "info";
  at: string;
  day: string;
  files: string[];
  changes: { count: number; newest: NoteChange[] };
  figures: Record<string, number | null>;
  see: NoteSee | null;
}

/** `GET …/diary/summary?days=&repository=`: what the diary would point at in the period. `attention` is `null` where
 *  `state` is not `ok`. (The answer says more; the console reads this of it.) */
export interface DiarySummary {
  scope: Scope;
  state: "ok" | "unreadable" | "no_repository";
  attention: AttentionItem[] | null;
}

/** What a release carried out, or what waits for one: every change (`records`, automatic ones included), the ones
 *  people made (`changes`), how many of those were fixes, and the newest few of the ones people made. */
export interface Carried {
  records: number;
  changes: number;
  fixes: number;
  newest: NoteChange[];
}

/** One release of `GET …/diary/shipped`. `whole` says whether the counts are every change it carried; where it is
 *  `false` they are the changes OF THIS PERIOD it carried, and the release may have carried older ones too. */
export interface ShippedRelease extends Carried {
  tag: string | null;
  sha: string;
  pr: number | null;
  at: string;
  day: string;
  whole: boolean;
}

/**
 * `GET /installations/{id}/diary/shipped?days=&repository=`: one repository's changes of the period by the release
 * that carried each out (the first release at or after the change), newest release first, and the changes no release
 * has carried yet. The newest releases are listed and `total` says how many the period holds. Both are `null` where
 * `state` is not `ok`.
 */
export interface DiaryShipped {
  scope: Scope;
  state: "ok" | "unreadable" | "no_repository";
  window: { days: number; from: string; to: string; utc_offset_minutes: number } | null;
  releases: { items: ShippedRelease[]; total: number } | null;
  waiting: Carried | null;
}

/** One week of a thirteen-week measure: the local day it starts, its share (`null` where it has no bar: before the
 *  diary's record, or over nothing), and how many judged findings a share was withheld over. */
export interface DiaryWeek {
  week_start: string;
  share: DiaryShare | null;
  thin: number;
}

/** A measure of Analiz's health view: the weeks that have a bar pooled into one share, and the thirteen weeks. */
export interface DiaryMeasure {
  pooled: DiaryShare | null;
  thin: boolean;
  weeks: DiaryWeek[];
}

/** What every answer of the diary's insights says first; the view's own figures are `null` where `state` is not `ok`. */
interface DiaryInsight {
  scope: Scope;
  state: "ok" | "unreadable" | "no_repository";
  window: { days: number; from: string; to: string; utc_offset_minutes: number } | null;
}

/** `GET …/diary/insights/health?days=&repository=`: three measures over thirteen weeks. `health` is `null` too where
 *  no repository's history is read. */
export interface DiaryHealth extends DiaryInsight {
  health: { over: "read" | "scope"; fix_share: DiaryMeasure; test_share: DiaryMeasure; warnings_fixed: DiaryMeasure } | null;
}

/** `GET …/diary/insights/files`: the files that change and are fixed most, over the changes people made (`over`). */
export interface DiaryFiles extends DiaryInsight {
  files: { over: number; items: { path: string; changes: number; fixes: number }[] } | null;
}

/** The three kinds of work a person's changes are counted in: the fixes, what is new, and every other kind. */
export type Work = Record<"fix" | "feat" | "rest", number>;

/** One account of the people view. `login` is `null` for a change that names nobody. `kinds` and `page` are NOT SAID by an
 *  older server: absent is "nobody said", never "none" and never "no". */
export interface PersonRow {
  login: string | null;
  changes: number;
  additions: number | null;
  deletions: number | null;
  areas: string[];
  kinds?: Work;
  /** Whether THIS reader may open the account's own page: whoever manages the account, and the person themself. */
  page?: boolean;
}

/** `GET …/diary/insights/people`: who made the period's changes, busiest first, and a count a day for the busiest few
 *  (`daily`, the accounts past them folded into one whose `rest` is true). `automatic` is how many changes automatic
 *  accounts made; `concentration` how much of the work the busiest few accounts made, `null` where no more accounts
 *  than that made any. */
export interface DiaryPeople extends DiaryInsight {
  people: {
    over: number;
    automatic?: number;
    concentration?: { accounts: number; share: DiaryShare } | null;
    accounts: PersonRow[];
    daily?: { days: string[]; accounts: { login: string | null; rest: boolean; by_day: number[] }[] } | null;
  } | null;
}

/** `GET …/diary/insights/hours`: the changes people made by weekday (Monday first) and hour of the account's working
 *  zone, seven rows of twenty-four. */
export interface DiaryHours extends DiaryInsight {
  hours: { over: number; grid: number[][] } | null;
}

/**
 * `GET /installations/{id}/diary/people/{login}?days=&repository=`: one account's own page. ONLY WHOEVER MANAGES THE
 * ACCOUNT AND THE PERSON THEMSELF ARE ANSWERED; everybody else gets the `404` a page that does not exist gets.
 * `previous` is `null` where the diary does not compare the period before; a day the diary does not hold of a
 * repository is `null` in its `by_day`, aligned to `days`. `person` and `days` are `null` where `state` is not `ok`.
 */
export interface DiaryPerson {
  scope: Scope;
  state: "ok" | "unreadable" | "no_repository";
  window: { days: number; from: string; to: string; utc_offset_minutes: number } | null;
  days: string[] | null;
  person: {
    login: string;
    changes: { current: number; previous: number | null };
    kinds: Work;
    repositories: { repository: { repository_id: number; full_name: string }; changes: number; by_day: (number | null)[] }[];
    areas: { area: string; changes: number; fixes: number }[];
    newest: NoteChange[];
  } | null;
}

/** `GET …/diary/insights/areas`: where the period's changes landed, by area and by file. */
export interface DiaryAreas extends DiaryInsight {
  areas: { over: number; areas: { area: string; changes: number }[]; files: { path: string; changes: number }[] } | null;
}

/** The kinds of security check, in the order the screen draws them. `code` is the code scan, the other three the rule checks. */
export type SecurityKind = "code" | "secret" | "dependency" | "agent";
export type Severity = "critical" | "high" | "medium" | "low" | "info" | "unknown";

/**
 * What a figure or a repository's cell is: a finished look that left problems (`open`) or none (`clean`), one under
 * way with none finished (`running`), the last one could not be looked at (`failed`), none yet (`never`), or a
 * finished look that found no file of the kind (`nothing_to_read`). "None found" and "never checked" are never one.
 */
export type CheckState = "done" | "open" | "clean" | "running" | "failed" | "never" | "nothing_to_read";

/** One cell of a repository's row: its state, and for `open` how many problems and the gravest of them. */
export interface SecurityCell {
  state: CheckState;
  open?: number;
  worst?: Severity;
}

/** A problem's title: a rule kind's is a code and its facts for the console to word; a code finding's is the model's
 *  own text, in the language it wrote it in. */
export type ProblemTitle = { code: "secret" | "dependency" | "agent"; params: Record<string, string | number | null> }
  | { text: string; lang: string };

/** One open problem of `GET …/security`. */
export interface SecurityProblem {
  problem_id: string;
  kind: SecurityKind;
  severity: Severity;
  title: ProblemTitle;
  place: { path: string; line: number | null; end_line: number | null };
  repository: { repository_id: number; full_name: string };
  seen_at: string | null;
}

/** `GET /installations/{id}/security?repository=&kind=&page=&page_size=`: each kind's figure, the open problems a
 *  page at a time with each tab's count, and each repository's checks. `state` says why there is nothing to draw. */
export interface Security {
  scope: Scope;
  state: "ok" | "unreadable" | "no_repository" | "account_off" | "not_on";
  repositories_offered: string[];
  figures: Record<SecurityKind, { state: CheckState; open?: number; repositories_with_open?: string[]; checked?: number } | null> | null;
  tabs: ({ all: number } & Partial<Record<SecurityKind, number>>) | null;
  problems: { items: SecurityProblem[]; page: number; page_size: number; total: number; pages: number } | null;
  repositories: {
    repository: { repository_id: number; full_name: string };
    last_checked_at: string | null;
    /** `null` where the code scan is not switched on for the repository. */
    code: SecurityCell | null;
    rules: Record<"secret" | "dependency" | "agent", SecurityCell>;
  }[];
}

/** `GET …/security/problems/{problem_id}`: one problem whole. A SECRET'S VALUE IS IN NO ANSWER: `masked_line` is masked
 *  by the server. */
export interface SecurityProblemDetail extends SecurityProblem {
  commit: string | null;
  blob_url: string | null;
  rule?: {
    masked_line: string | null;
    development: boolean | null;
    remedy: { code: "secret" | "dependency" | "agent"; params: Record<string, string | number | null> };
  };
  code?: {
    cwe: string | null;
    excerpt: { line: number | null; text: string; hit: boolean }[];
    model: { attack_path: string | null; impact: string | null; fix: string | null; lang: string };
    first_seen_at: string | null;
    state: string;
    fingerprint: string;
  };
}

/** One account in `GET /installations`. */
export interface Installation {
  installation_id: number;
  login: string;
  type: string;
  role: Role;
  state: AccountState;
  key_present: boolean;
  /** `count` is `null` where the reader's repositories could not be read from GitHub: not counted, never 0. */
  recent_reviews: { count: number | null; days: number };
  /** `null` where the reader's repositories could not be read from GitHub. */
  repositories_reviewed: number | null;
  /** Whether the person reads the whole team: every person's page and the costs. Whoever manages the account, and whoever
   *  its owner named in the settings. */
  oversees: boolean;
  scope: Scope;
}

/** `GET /installations`: the accounts the person reads, as GitHub last said. */
export interface InstallationList {
  as_of: string;
  install_url: string;
  items: Installation[];
}

/** The two products a review runs as. */
export type Product = "diffox" | "ultra";

/**
 * One repository in `GET …/repositories`, and what a save of it answers. `stored` is the repository's OWN choice, `null`
 * where it keeps none and follows the account; `effective` is what a review there does once the account's settings and
 * the server's are counted in. `accessible` is `null` where GitHub's list was not read whole and so cannot say.
 */
export interface RepositorySettings {
  repository: { id: number; full_name: string };
  accessible: boolean | null;
  last_review_at: string | null;
  stored: { mode: "automatic" | "manual" | null; product: Product | null; code_scan: boolean; skip_branches: string[] };
  effective: {
    reviews_automatically: boolean;
    product: Product;
    /** Whose setting decides the product. `deployment` is the server's own, which a choice here does not overrule. */
    product_source: "repository" | "account" | "deployment";
    code_scan: boolean;
  };
  code_scan_offered: boolean;
}

/** What a repository save answers: the repository as stored, and the names of the settings the save moved. */
export interface RepositorySaved extends RepositorySettings {
  changed: string[];
}

/** `GET …/repositories`. `list_state` says how well GitHub's list was read: whole, cut short, or not at all. */
export interface RepositorySettingsList {
  list_state: "complete" | "cut" | "unreadable";
  add_repository_url: string;
  items: RepositorySettings[];
}

/** One review limit: what the account set (`null` for none of its own), and what applies then (`null` for no limit). */
export interface Limit {
  value: number | null;
  default: number | null;
}

/**
 * `GET …/settings`, and what a save of them answers. `product.value` is `null` while the account keeps the server's own
 * product, `runs` is what a review runs as now, and `offered` the products the account may choose instead (none on a
 * server that serves one). `lang.value` is `null` for the server's own language.
 */
export interface AccountSettings {
  product: { value: Product | null; offered: Product[]; runs: Product };
  lang: { value: string | null; offered: string[] };
  change_notes: boolean;
  limits: {
    daily: Limit & { used_today: number };
    weekly: Limit & { used_this_week: number };
    per_pull_request: Limit;
  };
  mention: string | null;
  /** Who else may open a person's own page: the GitHub logins the account's owner named beside themselves, and how many
   *  can be named. AN OWNER'S TO READ: `null` for a member. Not said at all by an older server. */
  person_pages?: { viewers: string[]; most: number } | null;
  changed?: string[];
}

/**
 * The account's own Anthropic key as every request that names it answers: whether one is stored and its last four
 * characters. THE KEY ITSELF IS IN NO ANSWER. When it was stored and by whom are an owner's alone (`null` for a member).
 * `vault_ready` (a read's alone) is whether this server can keep a key at all.
 */
export interface KeyState {
  provider: string;
  present: boolean;
  tail: string | null;
  set_at: string | null;
  set_by: { login: string } | null;
  vault_ready?: boolean;
  /** A save's alone: how much held work the new key released, `null` where none was asked about. */
  released_held_work?: number | null;
}

/** The question box: the repositories it may ask about (the first is the one it opens on) and its suggestions as codes. */
export interface AskBox {
  repositories: { repository_id: number; full_name: string }[];
  scan_hint: boolean;
  suggestions: string[];
}

/** One conversation in `GET …/conversations`. `first_question` is `null` once that question was forgotten. */
export interface ConversationListed {
  conversation_id: number;
  repository: { repository_id: number; full_name: string };
  first_question: string | null;
  last_asked_at: string;
  questions: number;
  state: QuestionState;
}

/**
 * `GET …/conversations`: the person's own conversations here, the one asked in last first. `items` and `ask` are `null`
 * where there is nothing to ask about: GitHub did not give the list (`state: "unreadable"`), it shows the person no
 * repository, or questions are not offered. `ask` alone is `null` while the account is not on.
 */
export interface ConversationList {
  scope: Scope;
  state: "ok" | "unreadable" | "no_repository";
  items: ConversationListed[] | null;
  /**
   * Whether the person has more conversations than `items` holds: the server answers at most fifty. `null` where the
   * list was not read. NOT SAID AT ALL by a server older than this field, which is then read as not known: the console
   * says a list was cut only where the server said so, and calls no list whole on its own word.
   */
  limited?: boolean | null;
  ask: AskBox | null;
}

export type QuestionState = "pending" | "answered" | "failed";

/** A piece of an answer's line. AN ANSWER IS DATA, NEVER MARKUP: each span is drawn as text, and nothing in it is HTML. */
export type AnswerSpan =
  | { t: "text"; text: string }
  | { t: "code"; text: string }
  | { t: "bold"; spans: AnswerSpan[] }
  | { t: "cite"; n: number; path: string; start: number; end: number; url: string }
  | { t: "commit"; text: string; sha: string; url: string };

export type AnswerBlock =
  | { type: "paragraph"; lines: AnswerSpan[][] }
  | { type: "list"; ordered: boolean; items: AnswerSpan[][] };

/** The lines an answer quotes, as the job masked them. */
export interface AnswerExcerpt {
  path: string;
  start: number;
  end: number;
  lines: { n: number; text: string; cited: boolean }[];
}

/** One question and what came of it. `answer` is there only for one that shows `answered`; `failure` only for `failed`. */
export interface Question {
  question_id: number;
  text: string;
  lang: string;
  asked_at: string;
  state: QuestionState;
  failure: string | null;
  commit: { branch: string | null; head_sha: string } | null;
  answer: {
    blocks: AnswerBlock[];
    sources: { n: number; path: string; start: number; end: number; url: string }[];
    excerpt: AnswerExcerpt | null;
  } | null;
  /** How much the answer read; each is `null` where nothing was counted. */
  read: { searches: number | null; files: number | null; changes: number | null };
  feedback: "up" | "down" | null;
}

/** `GET …/conversations/{id}`: one conversation whole. `can_follow_up` is whether another question may be asked in it now. */
export interface Conversation {
  conversation_id: number;
  repository: { repository_id: number; full_name: string };
  can_follow_up: boolean;
  questions: Question[];
}

/** What `POST …/questions` answers: the question it queued, or the code scan the command to scan started instead. */
export type AskedAnswer =
  | { kind: "question"; question_id: number; conversation_id: number }
  | { kind: "code_scan"; created: boolean; scan_id: number };

/** A sum of work on the account's own key: its known dollars, how many jobs, and whether a job in it has no whole cost
 *  (`usd` is then the least it cost). `usd` is `null` where not one job in it could be priced: not known, never $0. */
export interface CostSum {
  usd: number | null;
  n: number;
  at_least: boolean;
}

/** The kinds of work that run on the account's key, in the order the cost screen draws them. */
export type CostKind = "reviews" | "questions" | "scans" | "summaries";

/** One line of a cost table: each kind's sum and the line's whole. */
export type CostRow = Record<CostKind, CostSum> & { total: CostSum };

/** `GET /installations/{id}/costs`: what the account's work cost on its own Anthropic key over the period. Every figure is
 *  `null` where the reader's repositories could not be read from GitHub. A day before the account's work first ran on
 *  its key has `null` for each kind, never 0. */
export interface Costs {
  scope: Scope;
  days: number;
  repository: string | null;
  login: string | null;
  since: string | null;
  until: string | null;
  on_key_since: string | null;
  total: CostSum | null;
  kinds: Record<CostKind, CostSum> | null;
  /** `at_least` names the kinds whose figure that day is a floor: a job of that kind had no whole cost. A kind it names
   *  may be `null` that day: not one of its jobs could be priced. */
  by_day: ({ day: string; at_least: CostKind[] } & Record<CostKind, number | null>)[] | null;
  repositories: ({ repository: { repository_id: number | null; full_name: string } } & CostRow)[] | null;
  people: ({ login: string } & CostRow)[] | null;
  /** Pull requests an automatic account wrote. */
  automatic: CostRow | null;
  /** The account's own work: scheduled scans and the diary's sentences. */
  account: CostRow | null;
  /** Reviews whose pull request has no author the diary read: still open, or closed without merging. */
  unnamed: CostRow | null;
  products: Record<Product, CostSum> | null;
  dearest: {
    review_id: string; repository: { repository_id: number | null; full_name: string }; pr: number; created_at: string;
    product: Product; usd: number; at_least: boolean; lines: number | null; files: number | null;
  }[] | null;
  /** The period before, of the same length; `null` unless the account's work ran on its key through all of it. */
  before: CostSum | null;
}
