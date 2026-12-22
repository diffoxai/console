import { describe, expect, it } from "vitest";
import month from "../test/fixtures/findings_summary_30.json";
import { kindsOf, ROW, totalsOf } from "./bars";

describe("a category's row", () => {
  it("adds up to what was caught, the ones with no outcome drawn too", () => {
    for (const found of month.body.by_category) {
      const kinds = kindsOf(found);
      expect(ROW.reduce((sum, kind) => sum + kinds[kind], 0)).toBe(found.caught);
      expect(kinds.critical + kinds.unchanged).toBe(found.unchanged);
    }
    expect(kindsOf({ category: "x", caught: 7, changed: 2, unchanged: 3, unchanged_blocking: 1, open: 1 }))
      .toEqual({ fixed: 2, unchanged: 2, critical: 1, open: 1, other: 1 });
  });

  it("adds every category up to the period's figures", () => {
    const totals = totalsOf(month.body.by_category);
    const judged = month.body.fixed_before_merge;
    expect(totals.fixed).toBe(judged.numerator);
    expect(totals.critical).toBe(month.body.critical_merged_unchanged);
    expect(totals.unchanged + totals.critical).toBe(judged.denominator - judged.numerator);
    expect(ROW.reduce((sum, kind) => sum + totals[kind], 0)).toBe(month.body.findings_on_prs.current);
    expect(totals.other).toBeGreaterThan(0);
  });
});
