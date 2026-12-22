import { describe, expect, it } from "vitest";
import type { Security, SecurityProblem } from "../api/types";
import whole from "../test/fixtures/security.json";
import { cellOf, checksOf, KINDS, lastChecked, squaresOf } from "./cells";

const rows = whole.body.repositories as Security["repositories"];
const problems = whole.body.problems.items as SecurityProblem[];
const [api, web] = rows;

describe("the table of checks", () => {
  it("counts the checks that were made, and a code scan that is not switched on as no check", () => {
    expect(web?.code).toBeNull();
    expect(checksOf(rows)).toEqual({ all: 7, made: 7 });
    const waiting = rows.map((row) => ({ ...row, rules: { ...row.rules, secret: { state: "never" as const }, agent: { state: "running" as const } } }));
    expect(checksOf(waiting)).toEqual({ all: 7, made: 3 });
    const failed = rows.map((row) => ({ ...row, rules: { ...row.rules, dependency: { state: "failed" as const }, agent: { state: "nothing_to_read" as const } } }));
    expect(checksOf(failed)).toEqual({ all: 7, made: 5 });
    expect(KINDS.map((kind) => (api === undefined ? null : cellOf(api, kind)?.state))).toEqual(["open", "open", "open", "open"]);
  });

  it("draws a square an open problem, the critical ones first and as many as the problems in hand say", () => {
    if (api === undefined) throw new Error("no repository was recorded");
    expect(squaresOf(api.rules.secret, "acme/api", "secret", problems)).toEqual(["critical"]);
    expect(squaresOf(api.rules.agent, "acme/api", "agent", problems)).toEqual(["other", "other"]);
    expect(api.code?.open).toBe(2);
    expect(squaresOf(api.code ?? { state: "clean" }, "acme/api", "code", problems)).toEqual(["other", "other"]);
    // another repository's critical problem is not this one's
    expect(squaresOf({ state: "open", open: 1, worst: "high" }, "acme/web", "secret", problems)).toEqual(["other"]);
  });

  it("draws only the gravest as critical where the problems in hand are not all of them, and never more than were counted", () => {
    expect(squaresOf({ state: "open", open: 3, worst: "critical" }, "acme/api", "secret", null)).toEqual(["critical", "other", "other"]);
    expect(squaresOf({ state: "open", open: 3, worst: "high" }, "acme/api", "secret", null)).toEqual(["other", "other", "other"]);
    const many = [...problems, ...problems].map((one) => ({ ...one, severity: "critical" as const }));
    expect(squaresOf({ state: "open", open: 1, worst: "critical" }, "acme/api", "secret", many)).toEqual(["critical"]);
  });

  it("says when a repository was last checked, the newest of them, or that none was", () => {
    expect(lastChecked(rows)).toBe(api?.last_checked_at);
    expect(lastChecked(rows.map((row) => ({ ...row, last_checked_at: null })))).toBeNull();
    const older = rows.map((row, at) => ({ ...row, last_checked_at: at === 0 ? "2026-12-01T10:00:00Z" : "2026-12-05T10:00:00Z" }));
    expect(lastChecked(older)).toBe("2026-12-05T10:00:00Z");
  });
});
