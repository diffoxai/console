import type { ProblemTitle, SecurityKind, Severity } from "../api/types";
import { t } from "../i18n";
import type { tr } from "../i18n/tr";

type Key = keyof typeof tr;
type Facts = Record<string, string | number | null>;

/** The agent and CI checks the console has words for. One it does not know is written as the server names it. */
export const AGENT_CHECKS = [
  "W1_ai_on_pull_request_target", "W3_ai_unsafe_agent_flag", "S3_allow_broad", "S4_defaultMode", "V1_tasks_runOn_folderOpen",
  "V2_settings_agent_autoapprove_or_trust", "S3b_allow_exec_equivalent", "S6_enableAllProjectMcpServers", "M1_unpinned_runner",
  "M2_remote_server",
] as const;
type AgentCheck = (typeof AGENT_CHECKS)[number];
const known = (check: unknown): check is AgentCheck => (AGENT_CHECKS as readonly unknown[]).includes(check);

const said = (facts: Facts, name: string): string => (facts[name] === null || facts[name] === undefined ? "" : String(facts[name]));

/**
 * A problem's title in the console's words. A RULE KIND'S IS WORDED HERE from the code and the facts the server
 * gives; a code finding's is the model's own text, as written.
 */
export function titleOf(title: ProblemTitle): string {
  if ("text" in title) return title.text;
  const facts = title.params;
  if (title.code === "secret") {
    return said(facts, "issuer") === "" ? t("security.title.secret.plain") : t("security.title.secret", { issuer: said(facts, "issuer") });
  }
  if (title.code === "dependency") {
    // ONE SENTENCE FOR ONE AND FOR MANY: Turkish counts "1 açık" and "4 açık" the same way.
    const fixed = said(facts, "fixed") === "" ? "open" : "fixed";
    return t(`security.title.dependency.${fixed}`, {
      package: said(facts, "package"), version: said(facts, "version"), n: said(facts, "vulnerabilities"), fixed: said(facts, "fixed"),
    });
  }
  const check = facts["check"];
  return known(check) ? t(`security.agent.${check}`) : said(facts, "check");
}

/** What to do about a rule kind's problem, worded as its title is. `""` for a check the console has no words for. */
export function remedyOf(remedy: { code: "secret" | "dependency" | "agent"; params: Facts }): string {
  const facts = remedy.params;
  if (remedy.code === "secret") {
    if (said(facts, "rule") === "aws-access-key-id") return t("security.remedy.secret.aws");
    return t("security.remedy.secret", { issuer: said(facts, "issuer") || t("security.issuer.fallback") });
  }
  if (remedy.code === "dependency") {
    return said(facts, "fixed") === "" ? t("security.remedy.dependency.none")
      : t("security.remedy.dependency", { package: said(facts, "package"), fixed: said(facts, "fixed") });
  }
  const check = facts["check"];
  return known(check) ? t(`security.agentRemedy.${check}`) : "";
}

const SEVERITY: Record<Severity, Key> = {
  critical: "security.severity.critical", high: "security.severity.high", medium: "security.severity.medium",
  low: "security.severity.low", info: "security.severity.info", unknown: "security.severity.unknown",
};

/** A severity in the console's words; one the console does not know reads as not rated. */
export function severityOf(severity: string): string {
  return t(Object.hasOwn(SEVERITY, severity) ? SEVERITY[severity as Severity] : "security.severity.unknown");
}

export function kindOf(kind: SecurityKind): string {
  return t(`security.kind.${kind}`);
}

/** Where a problem is: its file, its line where it has one, and the last line where it runs over several. */
export function placeOf(place: { path: string; line: number | null; end_line: number | null }): string {
  if (place.line === null) return place.path;
  return place.end_line !== null && place.end_line > place.line ? `${place.path}:${place.line}-${place.end_line}` : `${place.path}:${place.line}`;
}
