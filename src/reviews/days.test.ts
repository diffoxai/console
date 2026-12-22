import { describe, expect, it } from "vitest";
import type { PullDay, PullEnding } from "../api/types";
import { DAY_COLUMNS_MOST, SQUARE_GAP, SQUARE_LEAST, SQUARE_MOST } from "../chart/grid";
import month from "../test/fixtures/pulls_summary_30.json";
import quarter from "../test/fixtures/pulls_summary_90.json";
import { byEnding, daysBetween, ENDINGS, KIND, pullColumns, pullSquares, pullSquareSize, ROOM, STACK, tallestStack } from "./days";

const none = Object.fromEntries(ENDINGS.map((ending) => [ending, 0])) as Record<PullEnding, number>;
const day = (n: number, by: Partial<Record<PullEnding, number>> | null = {}): PullDay => ({
  day: `2026-11-${String(n).padStart(2, "0")}`, by_ending: by === null ? null : { ...none, ...by },
});
const drawnOf = (cols: ReturnType<typeof pullColumns>) =>
  Object.fromEntries(STACK.map((kind) => [kind, cols.reduce((sum, col) => sum + col.kinds[kind], 0)]));

describe("the reviews chart's columns", () => {
  it("draws a day a column, and every pull request once under the mark its ending has", () => {
    const days = month.body.by_day;
    const cols = pullColumns(days);
    expect(days.length).toBe(DAY_COLUMNS_MOST);
    expect(cols.map((col) => [col.from, col.to])).toEqual(days.map((one) => [one.day, one.day]));
    const by = byEnding(days);
    expect(drawnOf(cols)).toEqual({ critical: by.critical, unchanged: by.unchanged, fixed: by.fixed, clean: by.clean,
                                    open: by.open, other: by.closed + by.not_run + by.unread });
    expect(Object.values(by).reduce((sum, n) => sum + n, 0)).toBe(month.body.pull_requests_reviewed.current);
    expect(by.closed + by.not_run + by.unread).toBeGreaterThan(0);
    expect(pullSquares(cols)).toHaveLength(month.body.pull_requests_reviewed.current);
  });

  it("draws weeks past that and drops nothing, and knows a week nobody was looking in", () => {
    const days = quarter.body.by_day;
    const cols = pullColumns(days);
    expect(days.length).toBe(91);
    expect(cols).toHaveLength(13);
    expect(Object.values(drawnOf(cols)).reduce((sum, n) => sum + n, 0)).toBe(quarter.body.pull_requests_reviewed.current);
    const unseen = days.filter((one) => one.by_ending === null).length;
    expect(unseen).toBeGreaterThan(7);
    expect(cols[0]?.onRecord).toBe(false);
    expect(cols[12]?.onRecord).toBe(true);
    // a week with one day on record is on record: what it holds was looked at
    expect(pullColumns([...Array.from({ length: 31 }, (_, n) => day(1, n === 0 ? {} : null)), day(2, null)])[0]?.onRecord).toBe(true);
  });

  it("stacks a column from the line up with what needs a look first", () => {
    const [col] = pullColumns([day(1, { open: 1, clean: 1, fixed: 1, unchanged: 1, critical: 2, closed: 1, unread: 1 })]);
    expect(col).toBeDefined();
    const stack = pullSquares(col === undefined ? [] : [col]);
    expect(stack.map((one) => one.kind)).toEqual(["critical", "critical", "unchanged", "fixed", "clean", "open", "other", "other"]);
    expect(stack.map((one) => one.row)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(STACK[0]).toBe("critical");
    expect(new Set(Object.values(KIND))).toEqual(new Set(STACK));
  });

  it("keeps a square whole while the tallest stack fits, shrinks it past that, and never under the least", () => {
    const whole = Math.floor(ROOM / (SQUARE_MOST + SQUARE_GAP));
    expect(pullSquareSize(0)).toBe(SQUARE_MOST);
    expect(pullSquareSize(whole)).toBe(SQUARE_MOST);
    expect(pullSquareSize(whole + 2)).toBe(Math.floor(ROOM / (whole + 2)) - SQUARE_GAP);
    expect(pullSquareSize(whole + 2)).toBeLessThan(SQUARE_MOST);
    expect(pullSquareSize(500)).toBe(SQUARE_LEAST);
    expect(tallestStack(pullColumns([day(1, { clean: 2, open: 1 }), day(2, { fixed: 5 }), day(3, null)]))).toBe(5);
  });

  it("adds the days up by ending, and a day nobody was looking on adds nothing", () => {
    const sum = byEnding([day(1, { clean: 2 }), day(2, null), day(3, { clean: 1, open: 1 })]);
    expect([sum.clean, sum.open, sum.fixed]).toEqual([3, 1, 0]);
    expect(Object.keys(sum).sort()).toEqual([...ENDINGS].sort());
  });

  it("counts whole days by the dates alone, whatever the hour", () => {
    expect(daysBetween("2026-12-08T23:59:59Z", "2026-12-09")).toBe(1);
    expect(daysBetween("2026-12-09T00:00:01Z", "2026-12-09")).toBe(0);
    expect(daysBetween("2026-11-23T10:00:00Z", "2026-12-09")).toBe(16);
    expect(daysBetween("2025-12-31", "2026-01-01")).toBe(1);
  });
});
