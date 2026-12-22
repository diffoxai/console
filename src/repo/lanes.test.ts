import { describe, expect, it } from "vitest";
import type { DiaryHealth, DiaryRepositories, Timeline, TimelineDot } from "../api/types";
import apiTimeline from "../test/fixtures/diary_timeline_30_api.json";
import apiHealth from "../test/fixtures/repo_api_health_30.json";
import apiRow from "../test/fixtures/repo_api_row_30.json";
import apiRow90 from "../test/fixtures/repo_api_row_90.json";
import apiTimeline90 from "../test/fixtures/repo_api_timeline_90.json";
import webHealth from "../test/fixtures/repo_web_health_30.json";
import webRow from "../test/fixtures/repo_web_row_30.json";
import webTimeline from "../test/fixtures/repo_web_timeline_30.json";
import { repoAddress } from "./address";
import { laneOf, lanesOf, laneSquare, releasesOf, tallestOf } from "./lanes";
import { countBars, endsOf, percentBars } from "./weeks";

const dotsOf = (recorded: { body: unknown }) => (recorded.body as Timeline).dots ?? [];
const rowOf = (recorded: { body: unknown }) => recorded.body as DiaryRepositories;
const sum = (counts: number[]) => counts.reduce((n, one) => n + one, 0);

describe("a repository's lanes", () => {
  it("puts a change in its kind's lane: the fixes, what is new, and every other kind in the rest", () => {
    expect((["fix", "feat", "docs", "auto", "other", null] as const).map(laneOf)).toEqual(["fix", "feat", "rest", "rest", "rest", "rest"]);
  });

  it("draws every change of the period once, on its own day, and adds up to the repository's own count", () => {
    for (const [timeline, whole] of [[webTimeline, webRow], [apiTimeline, apiRow]] as const) {
      const days = rowOf(whole).days ?? [];
      const row = rowOf(whole).repositories?.[0];
      const lanes = lanesOf(dotsOf(timeline), days);
      expect(lanes.map((lane) => lane.lane)).toEqual(["fix", "feat", "rest"]);
      expect(lanes.map((lane) => lane.total)).toEqual([row?.kinds.fix, row?.kinds.feat, (row?.records.current ?? 0) - (row?.kinds.fix ?? 0) - (row?.kinds.feat ?? 0)]);
      expect(sum(lanes.map((lane) => lane.total))).toBe(row?.records.current);
      for (const lane of lanes) {
        expect(lane.cols).toHaveLength(30);
        expect(lane.cols.map((col) => col.from)).toEqual(days);
        expect(sum(lane.cols.map((col) => col.attention + col.plain))).toBe(lane.total);
      }
      // each day's column over the three lanes is the day's own count in the repository's row
      expect(days.map((_day, at) => sum(lanes.map((lane) => (lane.cols[at]?.attention ?? 0) + (lane.cols[at]?.plain ?? 0))))).toEqual(row?.by_day.map((n) => n ?? 0));
    }
    expect(rowOf(webRow).repositories?.[0]?.kinds.fix).toBeGreaterThan(0);
  });

  it("marks the changes that tripped a rule, and none where the dots do not say which they tripped", () => {
    const dots = dotsOf(webTimeline);
    const days = rowOf(webRow).days ?? [];
    const marked = dots.filter((dot) => (dot.attention ?? []).length > 0 && days.includes(dot.day)).length;
    expect(marked).toBeGreaterThan(0);
    expect(sum(lanesOf(dots, days).flatMap((lane) => lane.cols.map((col) => col.attention)))).toBe(marked);
    // SHAPED BY HAND: the same dots as a server from before the rules were said sends them.
    const unsaid = dots.map((dot): TimelineDot => ({ sha: dot.sha, repository_id: dot.repository_id, at: dot.at, day: dot.day, kind: dot.kind, files_changed: dot.files_changed }));
    const lanes = lanesOf(unsaid, days);
    expect(sum(lanes.flatMap((lane) => lane.cols.map((col) => col.attention)))).toBe(0);
    expect(sum(lanes.map((lane) => lane.total))).toBe(150);
  });

  it("draws no change of a day outside the period", () => {
    const dots = dotsOf(webTimeline);
    const days = (rowOf(webRow).days ?? []).slice(-7);
    const inside = dots.filter((dot) => days.includes(dot.day)).length;
    expect(inside).toBeGreaterThan(0);
    expect(inside).toBeLessThan(dots.length);
    expect(sum(lanesOf(dots, days).map((lane) => lane.total))).toBe(inside);
  });

  it("draws a column a week over ninety days, and loses no change", () => {
    const days = rowOf(apiRow90).days ?? [];
    const lanes = lanesOf(dotsOf(apiTimeline90), days);
    for (const lane of lanes) expect(lane.cols).toHaveLength(13);
    expect(lanes[0]?.cols[12]).toMatchObject({ from: days[83], to: days[89] });
    expect(sum(lanes.map((lane) => lane.total))).toBe(rowOf(apiRow90).repositories?.[0]?.records.current);
  });

  it("sizes a lane's squares by its tallest stack, and never under the least a square may be", () => {
    const lanes = lanesOf(dotsOf(webTimeline), rowOf(webRow).days ?? []);
    const tall = tallestOf(lanes[0] ?? { lane: "fix", total: 0, cols: [] });
    expect(tall).toBe(Math.max(...(lanes[0]?.cols ?? []).map((col) => col.attention + col.plain)));
    expect(tall).toBeGreaterThan(3);
    // UNDER 8 PX A SQUARE READS AS A DOT: past that a square stands for more than one change instead
    expect([0, 1, 2, 3, 4, 8, 40].map(laneSquare)).toEqual([20, 20, 20, 17, 12, 8, 8]);
  });

  it("puts a release on the column of its day, and none of a day outside the period", () => {
    const releases = (apiTimeline.body as unknown as Timeline).releases ?? [];
    const days = rowOf(apiRow).days ?? [];
    const cols = releasesOf(releases, days);
    const inside = releases.filter((one) => days.includes(one.day));
    expect(cols).toHaveLength(30);
    expect(sum(cols.map((col) => col.tags.length))).toBe(inside.length);
    expect(inside.length).toBe(rowOf(apiRow).repositories?.[0]?.releases.count);
    expect(inside.length).toBeLessThan(releases.length);
    const last = cols[cols.length - 1];
    expect(last?.tags).toEqual(releases.filter((one) => one.day === days[29]).sort((a, b) => a.at.localeCompare(b.at)).map((one) => one.tag));
    expect(last?.tags.length).toBeGreaterThan(0);
    // SHAPED BY HAND: a second release on the newest one's day, an hour later and given first: the day names them oldest first
    const newest = inside.find((one) => one.day === days[29]);
    if (newest === undefined) throw new Error("no release on the last day");
    const later = { ...newest, tag: "v-later", at: newest.at.replace("T11:", "T12:") };
    expect(later.at).not.toBe(newest.at);
    expect(releasesOf([later, ...releases], days)[29]?.tags).toEqual([newest.tag, "v-later"]);
  });
});

describe("thirteen weeks", () => {
  const measures = (apiHealth.body as DiaryHealth).health;
  const web = (webHealth.body as DiaryHealth).health;
  if (measures === null || web === null) throw new Error("the recordings hold a health");

  it("are a bar a week as a whole percent, and no bar for a week the server gave no share", () => {
    const bars = percentBars(web.fix_share);
    expect(bars).toHaveLength(13);
    expect(bars.map((bar) => bar.week)).toEqual(web.fix_share.weeks.map((week) => week.week_start));
    const shared = web.fix_share.weeks.filter((week) => week.share !== null);
    expect(shared.length).toBeGreaterThan(0);
    expect(shared.length).toBeLessThan(13);
    expect(bars.filter((bar) => bar.value !== null)).toHaveLength(shared.length);
    const last = web.fix_share.weeks[12]?.share;
    expect(bars[12]?.value).toBe(Math.round(((last?.part ?? 0) / (last?.whole ?? 1)) * 100));
    expect(bars[12]?.value).toBeGreaterThan(0);
    expect(bars[12]?.value).toBeLessThan(100);
  });

  it("count the changes each share was over, and a share of none is a bar of zero and not a missing one", () => {
    const counts = countBars(measures.fix_share);
    expect(counts.map((bar) => bar.value)).toEqual(measures.fix_share.weeks.map((week) => (week.share === null ? null : week.share.whole)));
    expect(percentBars(measures.fix_share).filter((bar) => bar.value === 0).length).toBeGreaterThan(0);
    // SHAPED BY HAND: a week whose share is over nothing has no percentage, and still counted no change
    const empty = { ...measures.fix_share, weeks: [{ week_start: "2026-11-30", share: { part: 0, whole: 0 }, thin: 0 }] };
    expect(percentBars(empty)[0]?.value).toBeNull();
    expect(countBars(empty)[0]?.value).toBe(0);
  });

  it("name the oldest and the newest week that have a bar", () => {
    const bars = percentBars(web.fix_share);
    const drawn = bars.filter((bar) => bar.value !== null);
    expect(endsOf(bars)).toEqual({ first: drawn[0], last: drawn[drawn.length - 1] });
    expect(endsOf(bars).first?.week).not.toBe(bars[0]?.week);
    expect(endsOf(percentBars(measures.warnings_fixed))).toEqual({ first: null, last: null });
  });
});

describe("a repository's address", () => {
  it("is its owner and its name as two parts of the path, with the period", () => {
    expect(repoAddress(21, "acme/api", 30)).toBe("/a/21/repos/acme/api?days=30");
    expect(repoAddress(21, "acme/a b#c", 7)).toBe("/a/21/repos/acme/a%20b%23c?days=7");
  });
});
