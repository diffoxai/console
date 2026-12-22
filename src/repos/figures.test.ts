import { describe, expect, it } from "vitest";
import type { Dashboard, DiaryRepositories, Security } from "../api/types";
import whole30 from "../test/fixtures/diary_repositories_30.json";
import whole90 from "../test/fixtures/diary_repositories_90.json";
import cut7 from "../test/fixtures/diary_repositories_7_cut.json";
import board from "../test/fixtures/dashboard_30_diary.json";
import otherBoard from "../test/fixtures/dashboard_30.json";
import checks from "../test/fixtures/security.json";
import memberChecks from "../test/fixtures/security_member.json";
import { cellsOf, foundOf, kindsOf, percentOf, pooled, securityOf, stepsOf, strengthOf } from "./figures";

const thirty = whole30.body as DiaryRepositories;
const ninety = whole90.body as DiaryRepositories;
const rowsOf = (answer: DiaryRepositories) => answer.repositories ?? [];
const sum = (counts: (number | null)[]) => counts.reduce<number>((n, one) => n + (one ?? 0), 0);

describe("a share as a percent", () => {
  it("is a whole percent, half up, and nothing over nothing", () => {
    expect(percentOf({ part: 1, whole: 2 })).toBe(50);
    expect(percentOf({ part: 1, whole: 8 })).toBe(13);
    expect(percentOf({ part: 0, whole: 5 })).toBe(0);
    expect(percentOf({ part: 0, whole: 0 })).toBeNull();
  });

  it("pools the parts and the wholes, and is no average of percentages", () => {
    const shares = rowsOf(thirty).map((row) => row.fix_share);
    const all = pooled(shares);
    expect(all).toEqual({ part: sum(shares.map((one) => one.part)), whole: sum(shares.map((one) => one.whole)) });
    const average = Math.round(sum(shares.map((one) => percentOf(one) ?? 0)) / shares.length);
    expect(shares.length).toBeGreaterThan(1);
    expect(percentOf(all)).not.toBe(average);
  });
});

describe("a repository's row of days", () => {
  it("is a cell a day through a month, and holds each day's own count", () => {
    for (const row of rowsOf(thirty)) {
      const cells = cellsOf(thirty.days ?? [], row.by_day);
      expect(cells.map((cell) => cell.changes)).toEqual(row.by_day);
      expect(cells.map((cell) => cell.from)).toEqual(thirty.days);
      expect(cells.every((cell) => cell.from === cell.to)).toBe(true);
    }
  });

  it("is a cell a week past a month, the last one ending today, and loses no change", () => {
    const days = ninety.days ?? [];
    expect(days).toHaveLength(90);
    for (const row of rowsOf(ninety)) {
      const cells = cellsOf(days, row.by_day);
      expect(cells).toHaveLength(13);
      expect(cells[cells.length - 1]).toMatchObject({ from: days[83], to: days[89] });
      expect(cells[0]).toMatchObject({ from: days[0], to: days[5] });
      expect(sum(cells.map((cell) => cell.changes))).toBe(row.records.current);
      expect(row.records.current).toBeGreaterThan(0);
    }
  });

  it("keeps a day the diary does not hold apart from a day with no change", () => {
    const cut = cut7.body as DiaryRepositories;
    const row = rowsOf(cut)[1];
    expect(row?.by_day.slice(0, 4)).toEqual([null, null, null, null]);
    expect(row?.by_day).toContain(0);
    const cells = cellsOf(cut.days ?? [], row?.by_day ?? []);
    expect(cells.map((cell) => cell.changes)).toEqual(row?.by_day);
  });

  it("holds what the diary holds of a week, and nothing for a week it holds no day of", () => {
    // SHAPED BY HAND from the recorded days: two weeks of the ninety, the first with no day held and the second with three.
    const days = (ninety.days ?? []).slice(0, 35);
    const counts = days.map((_day, at) => (at < 7 ? null : at < 11 ? null : at < 14 ? 2 : 1));
    const cells = cellsOf(days, counts);
    expect(cells.map((cell) => cell.changes)).toEqual([null, 6, 7, 7, 7]);
  });
});

describe("how strong a square is", () => {
  it("steps up at one, a quarter, a half and three quarters of the busiest", () => {
    expect(stepsOf(8)).toEqual([1, 2, 4, 6]);
    expect(stepsOf(100)).toEqual([1, 25, 50, 75]);
    expect(stepsOf(10)).toEqual([1, 3, 5, 8]);
  });

  it("keeps four steps apart however quiet the busiest day was", () => {
    expect(stepsOf(0)).toEqual([1, 2, 3, 4]);
    expect(stepsOf(1)).toEqual([1, 2, 3, 4]);
    expect(stepsOf(5)).toEqual([1, 2, 3, 4]);
  });

  it("draws none for no change and the strongest for the busiest", () => {
    const steps = stepsOf(8);
    expect([0, 1, 2, 3, 4, 5, 6, 8, 99].map((n) => strengthOf(n, steps))).toEqual([0, 1, 2, 2, 3, 3, 4, 4, 4]);
    expect(strengthOf(-1, steps)).toBe(0);
  });
});

describe("what kind of work", () => {
  it("is the fixes, what is new, and the rest, and adds up to the repository's changes", () => {
    for (const row of rowsOf(thirty)) {
      const kinds = kindsOf(row);
      expect(kinds.fix).toBe(row.kinds.fix);
      expect(kinds.feat).toBe(row.kinds.feat);
      expect(kinds.fix + kinds.feat + kinds.rest).toBe(row.records.current);
    }
    expect(rowsOf(thirty).some((row) => row.kinds.auto > 0 && row.kinds.other > 0 && row.kinds.fix > 0)).toBe(true);
  });

  it("counts a change that is not sorted yet in the rest", () => {
    const row = rowsOf(thirty)[0];
    if (row === undefined) throw new Error("no recorded row");
    // SHAPED BY HAND: the recorded row, with three of its changes not sorted yet.
    const unsorted = { ...row, kinds: { ...row.kinds, unclassified: 3 } };
    expect(kindsOf(unsorted).rest).toBe(kindsOf(row).rest + 3);
  });
});

describe("the dashboard's row of a repository", () => {
  const rows = (board.body as Dashboard).by_repository ?? [];

  it("is the one with the repository's id, whatever it is named", () => {
    const api = rowsOf(thirty).find((row) => row.repository.full_name === "acme/api");
    if (api === undefined) throw new Error("no recorded row");
    expect(foundOf(rows, api.repository)?.repository.full_name).toBe("acme/api");
    expect(foundOf(rows, { ...api.repository, full_name: "acme/renamed" })?.repository.repository_id).toBe(api.repository.repository_id);
  });

  it("is not another repository's that carries the same name under another id", () => {
    // ANOTHER WORLD'S RECORDING: the same two names under other ids.
    const others = (otherBoard.body as Dashboard).by_repository ?? [];
    expect(others.map((one) => one.repository.full_name)).toContain("acme/api");
    for (const row of rowsOf(thirty)) expect(foundOf(others, row.repository)).toBeUndefined();
  });

  it("is the one with the repository's name where the dashboard has no id for it", () => {
    // SHAPED BY HAND: the recorded rows as a server gives one whose reviews are from before ids were kept.
    const nameless = rows.map((one) => ({ ...one, repository: { ...one.repository, repository_id: null } }));
    for (const row of rowsOf(thirty)) {
      expect(foundOf(nameless, { ...row.repository, full_name: row.repository.full_name.toUpperCase() })?.repository.full_name).toBe(row.repository.full_name);
    }
    expect(foundOf(nameless, { repository_id: 1, full_name: "acme/other" })).toBeUndefined();
  });
});

describe("a repository's security in a cell", () => {
  const recorded = (checks.body as unknown as Security).repositories;
  const api = recorded.find((row) => row.repository.full_name === "acme/api");
  const web = recorded.find((row) => row.repository.full_name === "acme/web");
  if (api === undefined || web === undefined) throw new Error("no recorded row");

  it("adds up what its checks hold open and says whether one is critical", () => {
    expect(securityOf(api)).toEqual({ state: "open", open: 6, critical: true });
    expect(securityOf(web)).toEqual({ state: "open", open: 3, critical: false });
  });

  it("counts a code scan never made as no problem, and still says the open ones", () => {
    const member = (memberChecks.body as unknown as Security).repositories[0];
    if (member === undefined) throw new Error("no recorded row");
    expect(member.code).toEqual({ state: "never" });
    expect(securityOf(member)).toEqual({ state: "open", open: 4, critical: true });
  });

  it("is clean only when every check was made, and says how many were when some were not", () => {
    // SHAPED BY HAND from the recorded row: each check set to a state the server gives a cell.
    const clean = { state: "clean" } as const;
    const never = { state: "never" } as const;
    expect(securityOf({ ...web, code: null, rules: { secret: clean, dependency: clean, agent: { state: "nothing_to_read" } } })).toEqual({ state: "clean" });
    expect(securityOf({ ...web, code: clean, rules: { secret: clean, dependency: clean, agent: clean } })).toEqual({ state: "clean" });
    expect(securityOf({ ...web, code: never, rules: { secret: clean, dependency: clean, agent: clean } })).toEqual({ state: "partial", made: 3, all: 4 });
    expect(securityOf({ ...web, code: null, rules: { secret: clean, dependency: { state: "failed" }, agent: { state: "running" } } })).toEqual({ state: "partial", made: 1, all: 3 });
    expect(securityOf({ ...web, code: never, rules: { secret: never, dependency: never, agent: never } })).toEqual({ state: "never" });
  });
});
