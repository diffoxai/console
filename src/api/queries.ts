import { QueryClient, useQuery } from "@tanstack/react-query";
import { useServices } from "../app/services";
import { Unreachable } from "./problem";
import type {
  Dashboard, DiaryAreas, DiaryFiles, DiaryHealth, DiaryHours, DiaryPeople, DiaryPerson, DiaryRepositories, DiaryShipped, DiarySummary, FindingClass, FindingLines, FindingList, FindingOutcome, FindingSentences, FindingSummary, Home,
  AttentionRule, ChangeKind, Costs, InstallationList, Me, Meta, PullList, PullSummary, PullTab, PullTitles, ReviewDetail, ReviewFinding, ReviewList,
  Security, SecurityKind, SecurityProblemDetail, Timeline,
} from "./types";

/** How many more times a read is tried when the server could not be reached. An answer that said no is not retried. */
export const UNREACHABLE_RETRIES = 2;

/** `retryDelay` is how long a retry waits, the library's own growing wait when none is given. A test gives 0. */
export function newQueryClient(retryDelay?: number): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failures, error) => error instanceof Unreachable && failures < UNREACHABLE_RETRIES,
        ...(retryDelay !== undefined ? { retryDelay } : {}),
        refetchOnWindowFocus: false,
        staleTime: 30_000,
      },
    },
  });
}

/** Who is signed in. */
export function useMe() {
  const { api } = useServices();
  return useQuery({ queryKey: ["me"], queryFn: ({ signal }) => api.get<Me>("/me", { signal }) });
}

/** What this server is (`GET /meta`): asked without a token, once for the frame. */
export function useMeta() {
  const { meta } = useServices();
  return useQuery<Meta>({ queryKey: ["meta"], queryFn: () => meta() });
}

/** The accounts the person reads. */
export function useInstallations() {
  const { api } = useServices();
  return useQuery({
    queryKey: ["installations"],
    queryFn: ({ signal }) => api.get<InstallationList>("/installations", { signal }),
  });
}

/**
 * Where diffox is installed, for a visit that arrived by a counted channel. The server's sign-in lands such a visit
 * on the console with the channel and its seal in the address (`ref`, `rs`); handed back, the server answers an
 * install address that carries them, so the install is counted under the channel the visit came by. THE CONSOLE
 * READS NEITHER: it hands back what it was given and links what it is answered. Asked only when both are there.
 */
export function useCarriedInstall(ref: string | null, seal: string | null) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["installations", "carried", ref, seal],
    queryFn: ({ signal }) => api.get<InstallationList>("/installations", { signal, query: { ref: ref ?? "", rs: seal ?? "" } }),
    enabled: ref !== null && ref !== "" && seal !== null && seal !== "",
    select: (list) => list.install_url,
  });
}

/** An account's dashboard over the last `days` days. */
export function useDashboard(installationId: number, days: number, enabled = true) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["dashboard", installationId, days],
    queryFn: ({ signal }) => api.get<Dashboard>(`/installations/${installationId}/dashboard?days=${days}`, { signal }),
    enabled,
  });
}

/** An account's reviews over the last `days` days, newest first: the first page. */
export function useReviews(installationId: number, days: number, enabled = true) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["reviews", installationId, days],
    queryFn: ({ signal }) => api.get<ReviewList>(`/installations/${installationId}/reviews?days=${days}`, { signal }),
    enabled,
  });
}

/** The period's changes repository by repository, each as its own diary holds it. */
export function useRepositories(installationId: number, days: number) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["diary-repositories", installationId, days],
    queryFn: ({ signal }) => api.get<DiaryRepositories>(`/installations/${installationId}/diary/repositories?days=${days}`, { signal }),
  });
}

/** One repository's own row of the diary: what `useRepositories` answers of it, read in that repository's own scope. */
export function useRepositoryRow(installationId: number, days: number, repository: string) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["diary-repository", installationId, days, repository],
    queryFn: ({ signal }) => api.get<DiaryRepositories>(`/installations/${installationId}/diary/repositories`, {
      signal, query: { days, repository },
    }),
    placeholderData: (before) => before,
  });
}

/** What the diary would point at in one repository over the period. */
export function useDiarySummary(installationId: number, days: number, repository: string) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["diary-summary", installationId, days, repository],
    queryFn: ({ signal }) => api.get<DiarySummary>(`/installations/${installationId}/diary/summary`, {
      signal, query: { days, repository },
    }),
  });
}

/** One repository's changes of the period by the release that carried each out. */
export function useShipped(installationId: number, days: number, repository: string) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["diary-shipped", installationId, days, repository],
    queryFn: ({ signal }) => api.get<DiaryShipped>(`/installations/${installationId}/diary/shipped`, {
      signal, query: { days, repository },
    }),
  });
}

/** The views of the diary's insights the console reads, and what each answers. */
interface Insights {
  health: DiaryHealth;
  files: DiaryFiles;
  people: DiaryPeople;
  areas: DiaryAreas;
  hours: DiaryHours;
}

/** One view of the diary's insights over the period, for one repository; `""` is every repository the reader sees. */
export function useInsight<V extends keyof Insights>(installationId: number, view: V, days: number, repository: string) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["diary-insight", installationId, view, days, repository],
    queryFn: ({ signal }) => api.get<Insights[V]>(`/installations/${installationId}/diary/insights/${view}`, {
      signal, query: { days, repository: repository || undefined },
    }),
  });
}

/** One account's own page over the period. The server answers it to whoever manages the account and to the person. */
export function usePerson(installationId: number, login: string, days: number) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["diary-person", installationId, login, days],
    queryFn: ({ signal }) => api.get<DiaryPerson>(`/installations/${installationId}/diary/people/${encodeURIComponent(login)}?days=${days}`, { signal }),
    placeholderData: (before) => before,
  });
}

/**
 * What the account's work cost on its own key over the period, in every repository or the one named, of everybody's work
 * or of the one person `login` names. The server answers it to whoever manages the account and whoever its owner named,
 * and one person's to that person too; anybody else is answered as a page that does not exist is.
 */
export function useCosts(installationId: number, days: number, repository: string, login = "", enabled = true) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["costs", installationId, days, repository, login],
    queryFn: ({ signal }) => api.get<Costs>(`/installations/${installationId}/costs`, {
      signal, query: { days: String(days), ...(repository !== "" ? { repository } : {}), ...(login !== "" ? { login } : {}) },
    }),
    placeholderData: (before) => before,
    enabled,
  });
}

/** What a list of pull requests is asked for. `repository` is `""` for every one, `q` `""` for no search. */
export interface PullsAsked {
  days: number;
  repository: string;
  tab: PullTab;
  q: string;
  page: number;
  pageSize: number;
}

/** A page of an account's reviewed pull requests, the one reviewed last first, with each tab's count. */
export function usePulls(installationId: number, asked: PullsAsked) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["pulls", installationId, asked],
    queryFn: ({ signal }) => api.get<PullList>(`/installations/${installationId}/pulls`, {
      signal,
      query: {
        days: asked.days, repository: asked.repository || undefined, tab: asked.tab === "all" ? undefined : asked.tab,
        q: asked.q || undefined, page: asked.page, page_size: asked.pageSize,
      },
    }),
    // A NEW PAGE OR TAB KEEPS THE OLD ROWS ON SCREEN until its own arrive, so the list does not blink empty between two.
    placeholderData: (before) => before,
  });
}

/** What the reviews screen draws above its list, over a period and a repository (`""` for every one). */
export function usePullSummary(installationId: number, days: number, repository: string) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["pulls-summary", installationId, days, repository],
    queryFn: ({ signal }) => api.get<PullSummary>(`/installations/${installationId}/pulls/summary`, {
      signal, query: { days, repository: repository || undefined },
    }),
  });
}

/** A pull request as the titles read names it. */
export interface PullKey {
  repository: string;
  pr: number;
}

export function pullKey(pull: PullKey): string {
  return `${pull.repository}#${pull.pr}`;
}

/** The titles of `pulls`, read live from GitHub by the server as the person reading. Nothing is asked for no pulls. */
export function usePullTitles(installationId: number, pulls: PullKey[]) {
  const { api } = useServices();
  const asked = pulls.map(pullKey);
  return useQuery({
    queryKey: ["pull-titles", installationId, asked],
    queryFn: ({ signal }) => api.get<PullTitles>(
      `/installations/${installationId}/github/pull-titles?${asked.map((one) => `pr=${encodeURIComponent(one)}`).join("&")}`,
      { signal }),
    enabled: asked.length > 0,
  });
}

/** An account's opening page but its figures: the notes, over the last `days` days. */
export function useHome(installationId: number, days: number) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["home", installationId, days],
    queryFn: ({ signal }) => api.get<Home>(`/installations/${installationId}/home?days=${days}`, { signal }),
    // THE ANSWER IN HAND STANDS WHILE ANOTHER PERIOD'S IS READ, as every list's does: the page decides from it whether this
    // is the account's first day, which does not move with the period, and must not be taken down at each change
    placeholderData: (before) => before,
  });
}

/** The period's blocking findings that merged as they were, newest first. Nothing is asked while `enabled` is false. */
export function useCriticalUnchanged(installationId: number, days: number, enabled: boolean) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["findings", installationId, days, "blocking", "unchanged"],
    queryFn: ({ signal }) => api.get<FindingList>(
      `/installations/${installationId}/findings?days=${days}&class=blocking&outcome=unchanged`, { signal }),
    enabled,
  });
}

/** What a list of findings is asked for. `""` is every class, every outcome, every category, every repository. */
export interface FindingsAsked {
  days: number;
  repository: string;
  cls: "" | FindingClass;
  outcome: "" | FindingOutcome;
  category: string;
  q: string;
  page: number;
  pageSize: number;
}

/** A page of an account's findings shown on pull requests, newest first, with what each control would list. */
export function useFindings(installationId: number, asked: FindingsAsked) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["findings-list", installationId, asked],
    queryFn: ({ signal }) => api.get<FindingList>(`/installations/${installationId}/findings`, {
      signal,
      query: {
        days: asked.days, repository: asked.repository || undefined, class: asked.cls || undefined,
        outcome: asked.outcome || undefined, category: asked.category || undefined, q: asked.q || undefined,
        page: asked.page, page_size: asked.pageSize,
      },
    }),
    placeholderData: (before) => before,
  });
}

/** What the findings screen draws above its list, over a period and a repository (`""` for every one). */
export function useFindingSummary(installationId: number, days: number, repository: string) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["findings-summary", installationId, days, repository],
    queryFn: ({ signal }) => api.get<FindingSummary>(`/installations/${installationId}/findings/summary`, {
      signal, query: { days, repository: repository || undefined },
    }),
  });
}

/** One review, and the findings it showed on its pull request. */
export function useReview(installationId: number, reviewId: string) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["review", installationId, reviewId],
    queryFn: ({ signal }) => api.get<ReviewDetail>(`/installations/${installationId}/reviews/${encodeURIComponent(reviewId)}`, { signal }),
  });
}

export function useReviewFindings(installationId: number, reviewId: string) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["review-findings", installationId, reviewId],
    queryFn: ({ signal }) => api.get<{ items: ReviewFinding[] }>(
      `/installations/${installationId}/reviews/${encodeURIComponent(reviewId)}/findings`, { signal }),
  });
}

/** What a read of the repository log asks for. `""` is every repository, every kind, no rule, no search. */
export interface TimelineAsked {
  days: number;
  repository: string;
  kind: "" | ChangeKind;
  /** Only the changes that tripped this attention rule: the server's own list of them, which holds no automatic change. */
  rule: "" | AttentionRule;
  q: string;
  page: number;
  pageSize: number;
}

/** The period's changes: each a dot, and a page of the list of EVERY match (`all=true`), newest first. */
export function useTimeline(installationId: number, asked: TimelineAsked) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["timeline", installationId, asked],
    queryFn: ({ signal }) => api.get<Timeline>(`/installations/${installationId}/diary/timeline`, {
      signal,
      query: {
        days: asked.days, repository: asked.repository || undefined, kind: asked.kind || undefined,
        rule: asked.rule || undefined, q: asked.q || undefined, all: "true", page: asked.page, page_size: asked.pageSize,
      },
    }),
    placeholderData: (before) => before,
  });
}

/** As many open problems as one read of the security screen asks for: the most the server gives a page. */
export const SECURITY_PAGE = 100;

/** An account's security checks: the figures, the open problems under a repository and a kind, and each repository's
 *  cells. `""` is every repository, every kind. */
export function useSecurity(installationId: number, repository: string, kind: "" | SecurityKind) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["security", installationId, repository, kind],
    queryFn: ({ signal }) => api.get<Security>(`/installations/${installationId}/security`, {
      signal, query: { repository: repository || undefined, kind: kind || undefined, page_size: SECURITY_PAGE },
    }),
    placeholderData: (before) => before,
  });
}

/** One open problem whole. Nothing is asked while `problemId` is empty. */
export function useSecurityProblem(installationId: number, problemId: string) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["security-problem", installationId, problemId],
    queryFn: ({ signal }) => api.get<SecurityProblemDetail>(
      `/installations/${installationId}/security/problems/${encodeURIComponent(problemId)}`, { signal }),
    enabled: problemId !== "",
  });
}

function refsQuery(refs: string[]): string {
  return refs.map((ref) => `finding=${encodeURIComponent(ref)}`).join("&");
}

/** The sentences of `refs`, read live from GitHub by the server as the person reading. Nothing is asked for no ref. */
export function useFindingSentences(installationId: number, refs: string[]) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["finding-sentences", installationId, refs],
    queryFn: ({ signal }) => api.get<FindingSentences>(
      `/installations/${installationId}/github/finding-sentences?${refsQuery(refs)}`, { signal }),
    enabled: refs.length > 0,
  });
}

/** The lines `refs` are about, read the same way. A server that has no such read yet answers an error: the page then
 *  draws a finding without its lines. */
export function useFindingLines(installationId: number, refs: string[]) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["finding-lines", installationId, refs],
    queryFn: ({ signal }) => api.get<FindingLines>(
      `/installations/${installationId}/github/finding-lines?${refsQuery(refs)}`, { signal }),
    enabled: refs.length > 0,
  });
}
