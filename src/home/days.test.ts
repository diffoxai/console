import { describe, expect, it } from "vitest";
import type { DayFound } from "../api/types";
import month from "../test/fixtures/dashboard_30.json";
import quarter from "../test/fixtures/dashboard_90.json";
import { columns, DAY_COLUMNS_MOST, percent, ROOM, SQUARE_GAP, SQUARE_LEAST, SQUARE_MOST, squares, squareSize, tallest } from "./days";

const day = (n: number, counts: Partial<DayFound> = {}): DayFound => ({
  day: `2026-11-${String(n).padStart(2, "0")}`, caught: 0, changed: 0, unchanged: 0, unchanged_blocking: 0, open: 0, ...counts,
});
const total = (cols: ReturnType<typeof columns>) =>
  cols.reduce((sum, col) => ({ fixed: sum.fixed + col.fixed, critical: sum.critical + col.critical, same: sum.same + col.same }),
              { fixed: 0, critical: 0, same: 0 });

describe("the chart's columns", () => {
  it("draws a day a column up to the most it draws, and adds up to the days", () => {
    const days = month.body.by_day;
    const cols = columns(days);
    expect(days.length).toBe(DAY_COLUMNS_MOST);
    expect(cols.map((col) => [col.from, col.to])).toEqual(days.map((one) => [one.day, one.day]));
    const judged = month.body.fixed_before_merge;
    expect(total(cols)).toEqual({ fixed: judged.numerator, critical: month.body.critical_merged_unchanged,
                                  same: judged.denominator - judged.numerator - month.body.critical_merged_unchanged });
  });

  it("draws weeks past that, counted back from the last day, and drops nothing", () => {
    const days = quarter.body.by_day;
    const cols = columns(days);
    expect(days.length).toBe(91);
    expect(cols).toHaveLength(13);
    expect(cols[12]?.to).toBe(days[90]?.day);
    expect(cols[12]?.from).toBe(days[84]?.day);
    expect(cols[0]?.from).toBe(days[0]?.day);
    expect(total(cols)).toEqual(total(columns(month.body.by_day)));
    // one day more than whole weeks opens the first column on its own
    const odd = columns([day(1, { changed: 1, caught: 1 }), ...days]);
    expect(odd).toHaveLength(14);
    expect([odd[0]?.from, odd[0]?.to, odd[0]?.fixed]).toEqual(["2026-11-01", "2026-11-01", 1]);
  });

  it("knows a column nobody was looking in from one where nothing was found", () => {
    const off = { caught: null, changed: null, unchanged: null, unchanged_blocking: null, open: null };
    expect(columns([day(1, off), day(2)]).map((col) => col.onRecord)).toEqual([false, true]);
    const weeks = columns(quarter.body.by_day);
    const unread = quarter.body.by_day.filter((one) => one.caught === null).length;
    expect(unread).toBe(15);
    // fifteen days off the record: two whole weeks, and one day of a third week that is on record for its other six
    expect(weeks.map((col) => col.onRecord)).toEqual([false, false, ...Array.from({ length: 11 }, () => true)]);
  });

  it("puts the fixed above the line and, below it, the critical nearest the line", () => {
    const [col] = columns([day(3, { caught: 6, changed: 2, unchanged: 3, unchanged_blocking: 1, open: 1 })]);
    expect(col).toMatchObject({ fixed: 2, critical: 1, same: 2 });
    expect(squares([col!])).toEqual([
      { column: 0, side: "up", row: 0, kind: "fixed" }, { column: 0, side: "up", row: 1, kind: "fixed" },
      { column: 0, side: "down", row: 0, kind: "critical" },
      { column: 0, side: "down", row: 1, kind: "same" }, { column: 0, side: "down", row: 2, kind: "same" },
    ]);
    expect(tallest([col!, ...columns([day(4, { changed: 5 })])])).toEqual({ up: 5, down: 3 });
  });

  it("keeps a square whole while the stacks fit, shrinks it as they grow, and never past the least", () => {
    const pitch = SQUARE_MOST + SQUARE_GAP;
    expect(squareSize({ up: 0, down: 0 })).toBe(SQUARE_MOST);
    expect(squareSize({ up: Math.floor(ROOM.up / pitch), down: Math.floor(ROOM.down / pitch) })).toBe(SQUARE_MOST);
    const tight = squareSize({ up: Math.floor(ROOM.up / pitch) + 1, down: 1 });
    expect(tight).toBeLessThan(SQUARE_MOST);
    expect((Math.floor(ROOM.up / pitch) + 1) * (tight + SQUARE_GAP)).toBeLessThanOrEqual(ROOM.up);
    expect(squareSize({ up: 1, down: Math.floor(ROOM.down / pitch) + 1 })).toBeLessThan(SQUARE_MOST);
    expect(squareSize({ up: 500, down: 500 })).toBe(SQUARE_LEAST);
  });

  it("says a share as a whole percent, and nothing for a share over nothing", () => {
    expect(percent({ numerator: 13, denominator: 25 })).toBe(52);
    expect(percent({ numerator: 3, denominator: 7 })).toBe(43);
    expect(percent({ numerator: 0, denominator: 4 })).toBe(0);
    expect(percent({ numerator: 0, denominator: 0 })).toBeNull();
    expect(percent(null)).toBeNull();
    expect(percent(undefined)).toBeNull();
  });
});
