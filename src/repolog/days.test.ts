import { describe, expect, it } from "vitest";
import type { TimelineDot, TimelineItem } from "../api/types";
import { toThem } from "../i18n/numbers";
import month from "../test/fixtures/diary_timeline_30_all.json";
import quarter from "../test/fixtures/diary_timeline_90.json";
import { attentionOf, attentionSaid, byDay, changeColumns, changeSquareSize, dayBefore, periodDays, ROOM, rulesBySha, tallestStack } from "./days";

const dots = month.body.dots as TimelineDot[];
const dot = (day: string, attention: TimelineDot["attention"] = [], sha = day): TimelineDot =>
  ({ sha, repository_id: 1, at: `${day}T10:00:00Z`, day, kind: "fix", files_changed: 1, attention });
const sum = (cols: ReturnType<typeof changeColumns>) => cols.reduce((n, col) => ({ attention: n.attention + col.marks.attention, plain: n.plain + col.marks.plain }), { attention: 0, plain: 0 });

describe("the repository log's days", () => {
  it("counts a period's days back from its last, by the dates alone", () => {
    expect(dayBefore("2026-12-06", 30)).toBe("2026-11-06");
    expect(dayBefore("2026-03-01", 1)).toBe("2026-02-28");
    expect(dayBefore("2026-01-01", 1)).toBe("2025-12-31");
    const days = periodDays("2026-12-06", 30);
    expect([days.length, days[0], days[30]]).toEqual([31, "2026-11-06", "2026-12-06"]);
  });

  it("draws every change once in its own day's column, the ones that want a look apart", () => {
    const cols = changeColumns(dots, month.body.window.to, month.body.window.days, month.body.history.since.slice(0, 10));
    expect(cols).toHaveLength(31);
    const marked = dots.filter((one) => (one.attention ?? []).length > 0).length;
    expect(sum(cols)).toEqual({ attention: marked, plain: dots.length - marked });
    expect(marked).toBeGreaterThan(10);
    expect(cols.every((col) => col.onRecord)).toBe(true);
    const perDay = new Map<string, number>();
    for (const one of dots) perDay.set(one.day, (perDay.get(one.day) ?? 0) + 1);
    const busiest = Math.max(...perDay.values());
    expect(tallestStack(cols)).toBe(busiest);
  });

  it("draws weeks past thirty-one days and drops nothing", () => {
    const all = quarter.body.dots as TimelineDot[];
    const cols = changeColumns(all, quarter.body.window.to, quarter.body.window.days, quarter.body.history.since.slice(0, 10));
    expect(cols).toHaveLength(13);
    expect(sum(cols).attention + sum(cols).plain).toBe(all.length);
    expect(cols[12]?.to).toBe(quarter.body.window.to);
  });

  it("knows a day the diary does not hold from a day with no change", () => {
    const some = [dot("2026-12-01"), dot("2026-11-10", ["agent"])];
    const held = changeColumns(some, "2026-12-06", 30, "2026-11-20");
    const on = (day: string) => held.find((col) => col.from === day)?.onRecord;
    // before the diary began: not on record, unless the day itself holds a change
    expect([on("2026-11-19"), on("2026-11-20"), on("2026-12-05"), on("2026-11-10")]).toEqual([false, true, true, true]);
    // still reading the history: only the days that hold a change are said to be on record
    const reading = changeColumns(some, "2026-12-06", 30, null);
    expect(reading.filter((col) => col.onRecord).map((col) => col.from)).toEqual(["2026-11-10", "2026-12-01"]);
  });

  it("says how many changes want a look and why, a change that is both counted in each", () => {
    expect(attentionOf([dot("2026-12-01"), dot("2026-12-02", ["agent"]), dot("2026-12-03", ["critical"]), dot("2026-12-04", ["deps", "critical"])]))
      .toEqual({ attention: 3, rules: 2, critical: 2 });
    const recorded = attentionOf(dots);
    expect(recorded.attention).toBe(dots.filter((one) => (one.attention ?? []).length > 0).length);
    expect(recorded.rules).toBe(recorded.attention);
  });

  it("knows a server that does not say the rules from one that says a change tripped none", () => {
    expect(attentionSaid(dots)).toBe(true);
    expect(attentionSaid([dot("2026-12-01"), dot("2026-12-02", ["agent"])])).toBe(true);
    const { attention: _left, ...silent } = dot("2026-12-03");
    expect(attentionSaid([dot("2026-12-01"), silent])).toBe(false);
    expect(attentionOf([silent])).toEqual({ attention: 0, rules: 0, critical: 0 });
    // said of some and not of others is not said: nothing is counted, drawn or read off as wanting a look
    const mixed = [dot("2026-12-01", ["agent"], "x"), silent];
    expect(attentionOf(mixed)).toEqual({ attention: 0, rules: 0, critical: 0 });
    expect(sum(changeColumns(mixed, "2026-12-06", 7, "2026-11-01"))).toEqual({ attention: 0, plain: 2 });
    expect(rulesBySha(mixed).get("1:x")).toEqual([]);
  });

  it("reads a row's rules by its repository and its commit, and groups a page's rows by day", () => {
    const rules = rulesBySha([dot("2026-12-01", ["money"], "abc"), { ...dot("2026-12-01", [], "abc"), repository_id: 2 }]);
    expect([rules.get("1:abc"), rules.get("2:abc"), rules.get("3:abc")]).toEqual([["money"], [], undefined]);
    const item = (at: string, sha: string) => ({ sha, at } as TimelineItem);
    const days = byDay([item("2026-12-06T23:30:00Z", "a"), item("2026-12-06T08:00:00Z", "b"), item("2026-12-05T22:00:00Z", "c")], 0);
    expect(days.map((one) => [one.day, one.items.map((row) => row.sha)])).toEqual([["2026-12-06", ["a", "b"]], ["2026-12-05", ["c"]]]);
    // three hours east of UTC, half past eleven at night is the next day
    expect(byDay([item("2026-12-06T23:30:00Z", "a"), item("2026-12-06T08:00:00Z", "b")], 180).map((one) => one.day)).toEqual(["2026-12-07", "2026-12-06"]);
  });

  it("keeps a square whole while the tallest stack fits and shrinks it past that", () => {
    expect(changeSquareSize(3)).toBe(20);
    expect(changeSquareSize(12)).toBe(Math.floor(ROOM / 12) - 4);
  });

  it("says 'to … of them' as Turkish reads the number", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 14, 20, 30, 40, 42, 100].map(toThem))
      .toEqual(["1’ine", "2’sine", "3’üne", "4’üne", "5’ine", "6’sına", "7’sine", "8’ine", "9’una", "10’una", "14’üne", "20’sine", "30’una", "40’ına", "42’sine", "100’üne"]);
  });
});
