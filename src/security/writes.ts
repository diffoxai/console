import type { Api } from "../api/client";
import { ApiProblem, Unreachable } from "../api/problem";
import { t } from "../i18n";
import { language } from "../i18n/language";

/**
 * What a reader does on the security screen: ask for a rule check, ask for a code scan, close a code scan's issue.
 * 🔴 A CODE SCAN RUNS ON THE ACCOUNT'S OWN ANTHROPIC KEY. It is asked for only when the person presses its button and
 * says yes to it once more; nothing on this screen starts one by itself. A rule check costs nothing and needs no key.
 */

/** What the server answers a check or a scan asked for: whether it queued one, or one was waiting already. */
export interface Queued {
  created: boolean;
  scan_id: number | null;
}

export function askRuleCheck(api: Api, installationId: number, repositoryId: number): Promise<Queued> {
  return api.send<Queued>("POST", `/installations/${installationId}/repositories/${repositoryId}/rule-checks`);
}

/** A code scan of one repository, its texts written in the console's language. */
export function askCodeScan(api: Api, installationId: number, repositoryId: number): Promise<Queued> {
  return api.send<Queued>("POST", `/installations/${installationId}/repositories/${repositoryId}/code-scans`,
                          { body: { lang: language() } });
}

/** Closes a code scan's issue by its fingerprint: it stays closed while its code stays the same. */
export function closeIssue(api: Api, installationId: number, repositoryId: number, fingerprint: string) {
  return api.send<{ fingerprint: string; closed_at: string | null; changed: boolean }>(
    "PUT", `/installations/${installationId}/repositories/${repositoryId}/code-findings/${encodeURIComponent(fingerprint)}/closure`);
}

/** The words for a security request the server did not take, by the code it named. */
export function securityRefusal(error: unknown): string {
  if (error instanceof Unreachable) return t("security.refused.unreachable");
  if (!(error instanceof ApiProblem)) return t("security.refused.any");
  switch (error.code) {
    case "rule_check_recent": {
      const minutes = error.retryAfterS === undefined ? 0 : Math.ceil(error.retryAfterS / 60);
      return minutes > 0 ? t("security.refused.recent", { n: minutes }) : t("security.refused.recent.soon");
    }
    case "key_missing": return t("security.refused.key");
    case "account_not_allowed": return t("security.refused.account");
    case "github_unavailable": return t("security.refused.github");
    case "not_found": return t("security.refused.gone");
    case "busy": return t("security.refused.busy");
    default: return t("security.refused.any");
  }
}
