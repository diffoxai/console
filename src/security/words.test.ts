import { describe, expect, it } from "vitest";
import type { ProblemTitle, SecurityProblemDetail } from "../api/types";
import { tr } from "../i18n/tr";
import whole from "../test/fixtures/security.json";
import agent from "../test/fixtures/security_problem_agent.json";
import dependency from "../test/fixtures/security_problem_dependency.json";
import secret from "../test/fixtures/security_problem_secret.json";
import { AGENT_CHECKS, placeOf, remedyOf, severityOf, titleOf } from "./words";

const remedyIn = (recorded: { body: unknown }) => {
  const rule = (recorded.body as SecurityProblemDetail).rule;
  if (rule === undefined) throw new Error("the recording has no rule");
  return rule.remedy;
};

describe("a security problem's words", () => {
  it("words each rule kind's title from the server's code and facts, and leaves a code finding's as the model wrote it", () => {
    const titles = whole.body.problems.items.map((one) => titleOf(one.title as ProblemTitle));
    expect(titles).toContain("Canlı bir Stripe anahtarı");
    expect(titles).toContain("pyasn1 0.6.4: bilinen 4 açık, 0.6.5 düzeltiyor");
    expect(titles).toContain(tr["security.agent.W1_ai_on_pull_request_target"]);
    expect(titles).toContain(tr["security.agent.W3_ai_unsafe_agent_flag"]);
    expect(titles).toContain("SQL built from input");
    expect(titles.every((title) => title !== "" && !title.includes("{"))).toBe(true);
  });

  it("says a key with no issuer, one vulnerability, and a dependency nothing fixes yet", () => {
    expect(titleOf({ code: "secret", params: { rule: "generic", issuer: null } })).toBe("Canlı bir anahtar");
    // one sentence for one and for many: Turkish counts them the same way
    expect(titleOf({ code: "dependency", params: { package: "x", version: "1.0", vulnerabilities: 1, fixed: "1.1" } }))
      .toBe("x 1.0: bilinen 1 açık, 1.1 düzeltiyor");
    expect(titleOf({ code: "dependency", params: { package: "x", version: "1.0", vulnerabilities: 1, fixed: null } }))
      .toBe("x 1.0: bilinen 1 açık, henüz düzeltme yok");
    expect(titleOf({ code: "dependency", params: { package: "x", version: "1.0", vulnerabilities: 3, fixed: null } }))
      .toBe("x 1.0: bilinen 3 açık, henüz düzeltme yok");
  });

  it("writes a check it has no words for as the server names it, and gives it no remedy", () => {
    expect(titleOf({ code: "agent", params: { check: "Z9_a_new_check" } })).toBe("Z9_a_new_check");
    expect(remedyOf({ code: "agent", params: { check: "Z9_a_new_check" } })).toBe("");
  });

  it("has a title and a remedy for every check it knows", () => {
    for (const check of AGENT_CHECKS) {
      expect(titleOf({ code: "agent", params: { check } })).toBe(tr[`security.agent.${check}`]);
      expect(remedyOf({ code: "agent", params: { check } })).toBe(tr[`security.agentRemedy.${check}`]);
      expect(tr[`security.agentRemedy.${check}`].length).toBeGreaterThan(20);
    }
    const said = Object.keys(tr).filter((key) => key.startsWith("security.agent."));
    expect(said).toHaveLength(AGENT_CHECKS.length);
  });

  it("says what to do about each rule kind as recorded", () => {
    expect(remedyOf(remedyIn(secret))).toBe(tr["security.remedy.secret"].replace("{issuer}", "Stripe"));
    expect(remedyOf(remedyIn(dependency))).toBe("pyasn1 paketini 0.6.5 ya da üstüne yükseltin.");
    expect(remedyOf(remedyIn(agent))).toBe(tr["security.agentRemedy.W1_ai_on_pull_request_target"]);
    expect(remedyOf({ code: "secret", params: { rule: "aws-access-key-id", issuer: "AWS" } })).toBe(tr["security.remedy.secret.aws"]);
    expect(remedyOf({ code: "secret", params: { rule: "generic", issuer: null } }))
      .toBe(tr["security.remedy.secret"].replace("{issuer}", tr["security.issuer.fallback"]));
    expect(remedyOf({ code: "dependency", params: { package: "x", version: "1", vulnerabilities: 2, fixed: null } }))
      .toBe(tr["security.remedy.dependency.none"]);
  });

  it("names a severity it does not know as not rated, and a place by its lines", () => {
    expect([severityOf("critical"), severityOf("high"), severityOf("nonsense")]).toEqual(["kritik", "yüksek", "derecelenmemiş"]);
    expect(placeOf({ path: "a.py", line: null, end_line: null })).toBe("a.py");
    expect(placeOf({ path: "a.py", line: 4, end_line: null })).toBe("a.py:4");
    expect(placeOf({ path: "a.py", line: 4, end_line: 4 })).toBe("a.py:4");
    expect(placeOf({ path: "a.py", line: 4, end_line: 9 })).toBe("a.py:4-9");
  });
});
