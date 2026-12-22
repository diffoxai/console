import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { DiaryAreas, DiaryFiles, DiaryHealth, DiaryPeople, DiaryRepositories, Timeline } from "../api/types";
import { dayOf, ofThem, toThem } from "../i18n/numbers";
import { tr } from "../i18n/tr";
import { drawnAs, SQUARE_GAP } from "../chart/grid";
import { changesPerLaneSquare, LANE_ROOM, lanesOf, laneSquare, tallestOf, type LaneRow } from "../repo/lanes";
import { PLACES_SHOWN } from "../repo/Places";
import { percentBars } from "../repo/weeks";
import { REPO_API, REPO_MEMBER, REPO_WEB, show, world } from "../test/console";
import apiTimeline from "../test/fixtures/diary_timeline_30_api.json";
import apiAreas from "../test/fixtures/repo_api_areas_30.json";
import apiHealth from "../test/fixtures/repo_api_health_30.json";
import apiPeople from "../test/fixtures/repo_api_people_30.json";
import apiRow from "../test/fixtures/repo_api_row_30.json";
import apiRow90 from "../test/fixtures/repo_api_row_90.json";
import apiTimeline90 from "../test/fixtures/repo_api_timeline_90.json";
import memberRow from "../test/fixtures/repo_member_row_30.json";
import webFiles from "../test/fixtures/repo_web_files_30.json";
import webHealth from "../test/fixtures/repo_web_health_30.json";
import webPeople from "../test/fixtures/repo_web_people_30.json";
import webRow from "../test/fixtures/repo_web_row_30.json";
import webTimeline from "../test/fixtures/repo_web_timeline_30.json";
import type { Asked, Recorded } from "../test/server";

const say = (key: keyof typeof tr, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((words, [name, value]) => words.replaceAll(`{${name}}`, String(value)), tr[key] as string);
const rowOf = (recorded: { body: unknown }) => {
  const row = (recorded.body as DiaryRepositories).repositories?.[0];
  if (row === undefined) throw new Error("the recording holds a row");
  return row;
};
const dotsOf = (recorded: { body: unknown }) => (recorded.body as Timeline).dots ?? [];
const stage = () => screen.findByRole("region", { name: tr["repo.stage.label"] });
const card = (title: keyof typeof tr) => screen.findByRole("region", { name: tr[title] });
const lanes = (region: HTMLElement) => [...region.querySelectorAll(".lane:not(.dates):not(.releases)")];
/** A length a style holds as a percentage, as a number: a browser keeps fewer digits of it than the arithmetic gave. */
const percentIn = (length: string | undefined) => Number.parseFloat(/([\d.]+)%/.exec(length ?? "")?.[1] ?? "NaN");
/** The lanes as the chart draws them when a square stands for `each` changes: each mark rounded up on its own. */
const drawnLanes = (rows: LaneRow[], each: number): LaneRow[] =>
  rows.map((lane) => ({ ...lane, cols: lane.cols.map((col) => ({ ...col, attention: drawnAs(col.attention, each), plain: drawnAs(col.plain, each) })) }));
const squaresOf = (lane: LaneRow) => lane.cols.reduce((n, col) => n + col.attention + col.plain, 0);
const marked = (recorded: { body: unknown }, days: string[]) => dotsOf(recorded).filter((dot) => (dot.attention ?? []).length > 0 && days.includes(dot.day)).length;

describe("a repository's screen", () => {
  it("says what merged in it, how that stands against the period before, its shares and who made the changes", async () => {
    const { services, asked } = world();
    show("/a/21/repos/acme/api", services);
    const region = await stage();
    const row = rowOf(apiRow);
    if (row.records.previous === null) throw new Error("the recording compares");
    expect(region.querySelector(".stage-figure")).toHaveTextContent(String(row.records.current));
    expect(region).toHaveTextContent(say("repos.delta.up", { days: 30, n: row.records.current - row.records.previous }));
    const wants = marked(apiTimeline, (apiRow.body as DiaryRepositories).days ?? []);
    expect(wants).toBeGreaterThan(0);
    await waitFor(() => expect(region).toHaveTextContent(say("repolog.attention", { n: toThem(wants) })));
    // no change of it was a fix: nothing is said of fixes, and its share is a zero over what it was counted over
    expect(row.kinds.fix).toBe(0);
    expect(region.querySelector(".stage-lines")).not.toHaveTextContent(/\d+ düzeltme/);
    expect([...region.querySelectorAll(".stage-stats > div")].map((one) => one.textContent)).toEqual([
      `${tr["repos.col.fix"]}%0${row.fix_share.part} / ${row.fix_share.whole}`,
      `${tr["repos.col.test"]}%97${row.test_share.part} / ${row.test_share.whole}`,
      `${tr["repos.stat.accounts"]}${say("repos.stat.people", { n: row.accounts })}${say("repo.automatic", { n: ofThem(row.automatic) })}`,
    ]);
    expect(region).not.toHaveTextContent("henüz okunmadı");
    expect(asked.map((one) => one.path)).toContain("/api/v1/installations/21/diary/repositories?days=30&repository=acme%2Fapi");
  });

  it("draws a square a change in the lane of its kind, the ones that want a look in orange, and a mark where a release shipped", async () => {
    const { services } = world();
    show("/a/21/repos/acme/web", services);
    const region = await stage();
    const row = rowOf(webRow);
    const days = (webRow.body as DiaryRepositories).days ?? [];
    await waitFor(() => expect(lanes(region)).toHaveLength(3));
    const rest = row.records.current - row.kinds.fix - row.kinds.feat;
    expect(lanes(region).map((lane) => lane.querySelector(".lane-name")?.textContent)).toEqual([
      `${tr["repo.lane.fix"]}${row.kinds.fix}`, `${tr["repo.lane.feat"]}${row.kinds.feat}`, `${tr["repo.lane.rest"]}${rest}`,
    ]);
    // THE RECORDED MONTH OUTGROWS A LANE'S ROOM: a square stands for more than one change, in every lane alike, the
    // stage says how many, and the lanes' own counts are every change
    const counted = lanesOf(dotsOf(webTimeline), days);
    expect(counted.map((lane) => lane.total)).toEqual([row.kinds.fix, row.kinds.feat, rest]);
    const each = changesPerLaneSquare(counted);
    expect(each).toBeGreaterThan(1);
    expect(region.querySelector(".stage-lines")).toHaveTextContent(say("repolog.note.each", { n: each }));
    const drawn = drawnLanes(counted, each);
    expect(lanes(region).map((lane) => lane.querySelectorAll(".sq").length)).toEqual(drawn.map(squaresOf));
    const wants = marked(webTimeline, days);
    expect(region.querySelectorAll(".lanes .sq.critical")).toHaveLength(drawn.reduce((n, lane) => n + lane.cols.reduce((m, col) => m + col.attention, 0), 0));
    expect(wants).toBeGreaterThan(0);
    expect(region.querySelector(".stage-key")).toHaveTextContent(`${say("repolog.key.plain", { n: row.records.current - wants })}${say("repolog.key.attention", { n: wants })}`);
    expect(region.querySelector(".stage-lines")).toHaveTextContent(say("repo.fixes", { n: row.kinds.fix }));
    expect(within(region).getByRole("img")).toHaveAccessibleName(say("repo.chart.label", { plain: row.records.current - wants, attention: wants }));
    // the releases of the period, a mark a day one shipped
    const shipped = ((webTimeline.body as unknown as Timeline).releases ?? []).filter((one) => days.includes(one.day));
    expect(shipped).toHaveLength(row.releases.count);
    expect(region.querySelector(".lane.releases .lane-name")?.textContent).toBe(`${tr["repo.lane.releases"]}${shipped.length}`);
    expect(region.querySelectorAll(".tag-mark")).toHaveLength(new Set(shipped.map((one) => one.day)).size);
    const today = shipped.filter((one) => one.day === days[29]).sort((a, b) => a.at.localeCompare(b.at)).map((one) => one.tag);
    expect(today.length).toBeGreaterThan(0);
    expect([...region.querySelectorAll(".tag-mark")].at(-1)).toHaveAttribute("title", `${dayOf(days[29] ?? "")}, ${today.join(", ")}`);
    expect(region.querySelector(".lane.dates .chart-dates .last")).toHaveTextContent(tr["chart.today"]);
    // these lanes say nothing of which days are on the record, and so draw no tick for any
    expect(region.querySelectorAll(".lanes .tick")).toHaveLength(0);
    // one side for every lane's squares, the one the tallest stack of any lane leaves
    const own = drawn.map((lane) => laneSquare(tallestOf(lane)));
    expect(new Set(own).size).toBeGreaterThan(1);
    expect(lanes(region).map((lane) => lane.querySelector<HTMLElement>(".chart")?.style.getPropertyValue("--most"))).toEqual(drawn.map(() => `${Math.min(...own)}px`));
  });

  it("stacks what wants a look nearest the line", async () => {
    const { services } = world();
    show("/a/21/repos/acme/api", services);
    const region = await stage();
    await waitFor(() => expect(lanes(region)).toHaveLength(3));
    // its first lane holds no change and would leave a square all its room: the side is still the busiest lane's
    const counted = lanesOf(dotsOf(apiTimeline), (apiRow.body as DiaryRepositories).days ?? []);
    const drawn = drawnLanes(counted, changesPerLaneSquare(counted));
    const own = drawn.map((lane) => laneSquare(tallestOf(lane)));
    expect(own[0]).toBeGreaterThan(Math.min(...own));
    expect(lanes(region).map((lane) => lane.querySelector<HTMLElement>(".chart")?.style.getPropertyValue("--most"))).toEqual(drawn.map(() => `${Math.min(...own)}px`));
    const rest = lanes(region)[2];
    const squares = [...(rest?.querySelectorAll<HTMLElement>(".sq") ?? [])];
    const byColumn = new Map<string, HTMLElement[]>();
    for (const square of squares) byColumn.set(square.style.left, [...(byColumn.get(square.style.left) ?? []), square]);
    const mixed = [...byColumn.values()].filter((column) => column.some((one) => one.classList.contains("critical")) && column.some((one) => !one.classList.contains("critical")));
    expect(mixed.length).toBeGreaterThan(0);
    for (const column of mixed) {
      const rows = (critical: boolean) => column.filter((one) => one.classList.contains("critical") === critical).map((one) => Number(one.style.getPropertyValue("--row")));
      expect(Math.max(...rows(true))).toBeLessThan(Math.min(...rows(false)));
    }
  });

  it("draws a column a week over ninety days and compares nothing where the diary holds no period before", async () => {
    const { services, asked } = world();
    show("/a/21/repos/acme/api?days=90", services);
    const region = await stage();
    const row = rowOf(apiRow90);
    expect(region.querySelector(".stage-figure")).toHaveTextContent(String(row.records.current));
    expect(row.records.previous).toBeNull();
    expect(region).toHaveTextContent(say("repos.delta.none", { days: 90 }));
    expect(row.history.read).toBe(true);
    expect(region).not.toHaveTextContent("henüz okunmadı");
    expect(dotsOf(apiTimeline90)).toHaveLength(row.records.current);
    // ITS BUSIEST WEEK OUTGROWS A LANE'S ROOM: a square stands for more than one change, in every lane alike, and the
    // stage says how many; each mark of a column is rounded up on its own, so a lone change is still a square
    const weeks = lanesOf(dotsOf(apiTimeline90), (apiRow90.body as DiaryRepositories).days ?? []);
    const each = changesPerLaneSquare(weeks);
    expect(each).toBeGreaterThan(1);
    await waitFor(() => expect(region.querySelectorAll(".lanes .sq")).toHaveLength(
      weeks.reduce((n, lane) => n + lane.cols.reduce((m, col) => m + drawnAs(col.attention, each) + drawnAs(col.plain, each), 0), 0)));
    expect(region.querySelectorAll(".lanes .sq").length).toBeLessThan(dotsOf(apiTimeline90).length);
    expect(weeks.find((lane) => lane.total === 1)?.cols.filter((col) => col.attention + col.plain > 0)).toHaveLength(1);
    expect(lanes(region)[1]?.querySelectorAll(".sq")).toHaveLength(1);
    expect(region.querySelector(".stage-lines")).toHaveTextContent(say("repolog.note.each", { n: each }));
    expect(region.querySelector(".stage-lines")).not.toHaveTextContent(tr["repolog.note"]);
    const heights = lanes(region).map((lane) => Number.parseFloat(lane.querySelector<HTMLElement>(".chart-up")?.style.height ?? "NaN"));
    expect(heights).toHaveLength(3);
    // never taller than a lane's own room
    for (const height of heights) expect(height).toBeLessThanOrEqual(LANE_ROOM + SQUARE_GAP);
    // the label still counts every change, not the squares
    const wants = marked(apiTimeline90, (apiRow90.body as DiaryRepositories).days ?? []);
    expect(within(region).getByRole("img")).toHaveAccessibleName(say("repo.chart.label", { plain: row.records.current - wants, attention: wants }));
    expect(new Set([...region.querySelectorAll<HTMLElement>(".lanes .sq")].map((one) => one.style.left)).size).toBeLessThanOrEqual(13);
    for (const view of ["health", "areas", "files", "people"]) {
      expect(asked.map((one) => one.path)).toContain(`/api/v1/installations/21/diary/insights/${view}?days=90&repository=acme%2Fapi`);
    }
  });

  it("draws thirteen weeks of how the work is going, each measure over what the server pooled", async () => {
    const { services } = world();
    show("/a/21/repos/acme/web", services);
    const region = await card("repo.health.title");
    const health = (webHealth.body as DiaryHealth).health;
    if (health === null || health.fix_share.pooled === null || health.test_share.pooled === null) throw new Error("the recording holds a health");
    const measures = [...region.querySelectorAll(".measure")];
    expect(measures.map((one) => one.querySelector(".measure-name")?.textContent)).toEqual([
      tr["repo.health.changes"], tr["repos.col.fix"], tr["repos.col.test"], tr["repo.health.findings"],
    ]);
    const fix = health.fix_share.pooled;
    const tested = health.test_share.pooled;
    const lastWeek = health.fix_share.weeks[12]?.share;
    expect(measures.map((one) => one.querySelector(".measure-figure")?.textContent)).toEqual([
      `${lastWeek?.whole}${tr["repo.health.thisWeek"]}`,
      `%${Math.round((fix.part / fix.whole) * 100)}${fix.part} / ${fix.whole}`,
      `%${Math.round((tested.part / tested.whole) * 100)}${tested.part} / ${tested.whole}`,
      "—",
    ]);
    // a week the server gave no share draws no bar; the newest is in full ink
    const bars = percentBars(health.fix_share);
    const drawn = bars.filter((bar) => bar.value !== null).length;
    expect(drawn).toBeGreaterThan(0);
    expect(drawn).toBeLessThan(13);
    expect(measures[1]?.querySelectorAll(".trend-bar")).toHaveLength(13);
    expect(measures[1]?.querySelectorAll(".trend-bar[data-off-record]")).toHaveLength(13 - drawn);
    expect(measures[1]?.querySelectorAll(".trend-bar.now")).toHaveLength(1);
    const now = measures[1]?.querySelector<HTMLElement>(".trend-bar.now");
    expect(now?.style.height).toBe(`max(2px, ${bars[12]?.value}%)`);
    expect(now).toHaveAttribute("title", `${dayOf(bars[12]?.week ?? "")}, %${bars[12]?.value}`);
    expect(within(measures[1] as HTMLElement).getByRole("img")).toHaveAccessibleName(say("repo.health.chart", { name: tr["repos.col.fix"] }));
    // nobody judged a finding in it: the fourth measure has no bar, and says so instead of drawing an empty chart
    expect(health.warnings_fixed.weeks.every((week) => week.share === null)).toBe(true);
    expect(measures[3]).toHaveTextContent(tr["repo.health.none"]);
    expect(measures[3]?.querySelector(".trend")).toBeNull();
    // the changes a week are counted on their own scale: the busiest week fills the chart
    const counts = health.fix_share.weeks.map((week) => week.share?.whole ?? null);
    const most = Math.max(...counts.map((n) => n ?? 0));
    const heights = [...(measures[0]?.querySelectorAll<HTMLElement>(".trend-bar:not(.off)") ?? [])].map((one) => percentIn(one.style.height));
    const wanted = counts.filter((n): n is number => n !== null).map((n) => (n / most) * 100);
    expect(heights).toHaveLength(wanted.length);
    heights.forEach((height, at) => expect(height).toBeCloseTo(wanted[at] ?? -1, 3));
    expect(heights).toContain(100);
    expect(new Set(heights).size).toBeGreaterThan(1);
  });

  it("draws each measure from its own weeks, and the changes' figure from the newest of them", async () => {
    const { services } = world();
    show("/a/21/repos/acme/api", services);
    const region = await card("repo.health.title");
    const health = (apiHealth.body as DiaryHealth).health;
    if (health === null) throw new Error("the recording holds a health");
    const wholes = health.fix_share.weeks.map((week) => week.share?.whole ?? null).filter((n): n is number => n !== null);
    expect(wholes[0]).not.toBe(wholes[wholes.length - 1]);
    const measures = [...region.querySelectorAll(".measure")];
    expect(measures[0]?.querySelector(".measure-figure")?.textContent).toBe(`${wholes[wholes.length - 1]}${tr["repo.health.thisWeek"]}`);
    const fix = percentBars(health.fix_share)[12];
    const tested = percentBars(health.test_share)[12];
    expect(fix?.value).not.toBe(tested?.value);
    expect(measures[1]?.querySelector(".trend-bar.now")).toHaveAttribute("title", `${dayOf(fix?.week ?? "")}, %${fix?.value}`);
    expect(measures[2]?.querySelector(".trend-bar.now")).toHaveAttribute("title", `${dayOf(tested?.week ?? "")}, %${tested?.value}`);
  });

  it("says where a read of the repository stopped at its bound, and that nothing merged where the period holds no change", async () => {
    // SHAPED BY HAND from the recording: the same answer as a read that stopped at its bound gives it.
    const cut: Recorded = { ...apiRow, body: { ...apiRow.body, rows: { read: 33, most: 33, cut: true } } };
    const { services } = world({ reply: (one) => (one.path.includes("/diary/repositories") ? cut : undefined) });
    show("/a/21/repos/acme/api", services);
    expect(await stage()).toHaveTextContent(say("repos.cut", { n: 33 }));
    // SHAPED BY HAND: a repository listed for the period before's changes, with none in this one, and a log with no dot.
    const row = rowOf(apiRow);
    const none: Recorded = { ...apiRow, body: { ...apiRow.body, repositories: [{ ...row, records: { current: 0, previous: 12 }, kinds: { ...row.kinds, fix: 0, feat: 0, other: 0, auto: 0 }, by_day: row.by_day.map(() => 0) }] } };
    const empty: Recorded = { ...apiTimeline, body: { ...apiTimeline.body, matches: 0, dots: [], releases: [] } };
    const quiet = world({ reply: (one) => (one.path.includes("/diary/repositories") ? none : one.path.includes("/diary/timeline") ? empty : undefined) });
    show("/a/21/repos/acme/api", quiet.services);
    await waitFor(() => expect(screen.getAllByRole("region", { name: tr["repo.stage.label"] })).toHaveLength(2));
    const second = screen.getAllByRole("region", { name: tr["repo.stage.label"] })[1];
    await waitFor(() => expect(second).toHaveTextContent(say("repolog.empty", { days: 30 })));
    expect(second?.querySelector(".lanes")).toBeNull();
    expect(second?.querySelector(".stage-key")).toBeNull();
    expect(second).toHaveTextContent(say("repos.delta.down", { days: 30, n: 12 }));
    expect(second).not.toHaveTextContent("okuma en yeni");
  });

  it("draws no health card where the server answers none", async () => {
    // SHAPED BY HAND: the health view's answer while GitHub would not give the list, as the server gives every view then.
    const unread: Recorded = { ...apiHealth, body: { ...apiHealth.body, state: "unreadable", window: null, health: null } };
    const { services } = world({ reply: (one) => (one.path.includes("/insights/health") ? unread : undefined) });
    show("/a/21/repos/acme/api", services);
    await card("repo.people.title");
    await card("repo.areas.title");
    expect(screen.queryByRole("region", { name: tr["repo.health.title"] })).toBeNull();
    expect(screen.queryByText(tr["repo.health.title"])).toBeNull();
  });

  it("lists where the work landed and the files that keep changing, the busiest first, each over what it was counted over", async () => {
    const { services } = world();
    show("/a/21/repos/acme/web", services);
    const files = await card("repo.files.title");
    const recorded = (webFiles.body as DiaryFiles).files;
    if (recorded === null) throw new Error("the recording holds files");
    expect(recorded.items.length).toBeGreaterThan(PLACES_SHOWN);
    const rows = [...files.querySelectorAll(".places > li")];
    expect(rows).toHaveLength(PLACES_SHOWN);
    const top = recorded.items[0];
    expect(rows[0]?.textContent).toBe(`${top?.path}${say("repo.changes", { n: top?.changes ?? -1 })}${say("repo.files.fixes", { n: top?.fixes ?? -1 })}`);
    const parts = [...(rows[0]?.querySelectorAll<HTMLElement>(".place-bar i") ?? [])].map((one) => [one.className, one.style.flexGrow]);
    expect(parts).toEqual([["kind-fix", String(top?.fixes)], ["kind-rest", String((top?.changes ?? 0) - (top?.fixes ?? 0))]]);
    expect(rows[0]?.querySelector<HTMLElement>(".place-bar")?.style.width).toBe("100%");
    const second = recorded.items[1];
    expect(second?.changes).toBeLessThan(top?.changes ?? 0);
    expect(percentIn(rows[1]?.querySelector<HTMLElement>(".place-bar")?.style.width)).toBeCloseTo(((second?.changes ?? 0) / (top?.changes ?? 1)) * 100, 3);
    expect(files).toHaveTextContent(say("repo.over", { n: recorded.over }));
  });

  it("says a file nobody fixed has no fix, and draws its bar in one tone", async () => {
    const { services } = world();
    show("/a/21/repos/acme/api", services);
    const areas = await card("repo.areas.title");
    const recorded = (apiAreas.body as DiaryAreas).areas;
    if (recorded === null) throw new Error("the recording holds areas");
    const rows = [...areas.querySelectorAll(".places > li")];
    expect(rows.map((one) => one.textContent)).toEqual(recorded.areas.slice(0, PLACES_SHOWN).map((one) => `${one.area}${say("repo.changes", { n: one.changes })}`));
    expect(areas).toHaveTextContent(say("repo.over", { n: recorded.over }));
    const files = await card("repo.files.title");
    const first = files.querySelector(".places > li");
    expect(first).toHaveTextContent(tr["repo.files.noFix"]);
    expect([...(first?.querySelectorAll(".place-bar i") ?? [])].map((one) => one.className)).toEqual(["kind-rest"]);
  });

  it("names who made the changes in the alphabet's order, each with their part and never a rank", async () => {
    const { services } = world();
    show("/a/21/repos/acme/web", services);
    const region = await card("repo.people.title");
    const recorded = (webPeople.body as DiaryPeople).people;
    if (recorded === null) throw new Error("the recording holds people");
    const byChanges = recorded.accounts.map((one) => one.login);
    const byName = [...byChanges].sort((a, b) => (a ?? "").localeCompare(b ?? "", "en"));
    expect(byName).not.toEqual(byChanges);
    const rows = [...region.querySelectorAll(".people > li")];
    expect(rows.map((one) => one.querySelector(".person-name")?.textContent)).toEqual(byName);
    const first = recorded.accounts.find((one) => one.login === byName[0]);
    expect(rows[0]?.querySelector(".person-count")?.textContent).toBe(String(first?.changes));
    expect(percentIn(rows[0]?.querySelector<HTMLElement>(".share-line i")?.style.width)).toBeCloseTo(((first?.changes ?? 0) / recorded.over) * 100, 3);
    expect(first?.changes).toBeLessThan(recorded.over);
    expect(rows[0]?.querySelector(".tile")?.textContent).toBe((byName[0] ?? "").slice(0, 1).toUpperCase());
    expect(region).toHaveTextContent(say("repo.over", { n: recorded.over }));
    expect((apiPeople.body as DiaryPeople).people?.accounts).toHaveLength(2);
  });

  it("leads back to the repositories with the period, to the repository's log, and to the repository on GitHub", async () => {
    const { services } = world();
    show("/a/21/repos/acme/api?days=90", services);
    await stage();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("acme/api");
    expect(screen.getByRole("link", { name: tr["repo.back"] })).toHaveAttribute("href", "/a/21/repos?days=90");
    const main = screen.getByRole("main");
    expect(within(main).getByRole("link", { name: tr["nav.repolog"] })).toHaveAttribute("href", "/a/21/log?days=90&repo=acme%2Fapi");
    const out = within(main).getByRole("link", { name: new RegExp(tr["repo.github"]) });
    expect(out).toHaveAttribute("href", "https://github.com/acme/api");
    expect(out).toHaveAttribute("rel", "noreferrer");
    const window = (apiRow90.body as DiaryRepositories).window;
    const newest = rowOf(apiRow90).releases.newest;
    expect(screen.getByText(`${dayOf(window?.from ?? "")} – ${dayOf(window?.to ?? "")}, ${say("repos.row.release", { tag: newest?.tag ?? "", date: dayOf((newest?.at ?? "").slice(0, 10)) })}`)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: say("period.days", { n: 30 }) }));
    await waitFor(async () => expect((await stage()).querySelector(".stage-figure")).toHaveTextContent(String(rowOf(apiRow).records.current)));
    expect(screen.getByRole("link", { name: tr["repo.back"] })).toHaveAttribute("href", "/a/21/repos?days=30");
  });

  it("opens from the repositories' table", async () => {
    const { services } = world();
    show("/a/21/repos", services);
    const table = await screen.findByRole("region", { name: tr["repos.table.title"] });
    await userEvent.click(within(table).getByRole("link", { name: REPO_WEB }));
    expect(await screen.findByRole("heading", { level: 1, name: REPO_WEB })).toBeInTheDocument();
    expect((await stage()).querySelector(".stage-figure")).toHaveTextContent(String(rowOf(webRow).records.current));
    expect(within(screen.getByRole("navigation", { name: tr["frame.nav"] })).getByRole("link", { name: tr["nav.repos"] })).toHaveAttribute("aria-current", "page");
  });

  it("says of a repository nobody read that the diary holds only what it saw, and draws what it holds", async () => {
    const { services } = world();
    show(`/a/22/repos/${REPO_MEMBER}`, services);
    const region = await stage();
    const row = rowOf(memberRow);
    expect(row.history.read).toBe(false);
    expect(region).toHaveTextContent(tr["repo.unread"]);
    expect(region).toHaveTextContent(say("repos.delta.none", { days: 30 }));
    await waitFor(() => expect(region.querySelectorAll(".lanes .sq")).toHaveLength(1));
    expect(region.querySelector(".lane.releases")).toBeNull();
    expect(region.querySelector(".stage-key")?.textContent).toBe(say("repolog.key.plain", { n: 1 }));
    expect(region.querySelectorAll(".lanes .sq.critical")).toHaveLength(0);
    expect(region.querySelectorAll(".stage-stats > div")[2]?.textContent).toBe(`${tr["repos.stat.accounts"]}${say("repos.stat.people", { n: 1 })}`);
    // no week of it is on record: each measure says so, and none draws an empty chart
    const health = await card("repo.health.title");
    expect(health.querySelectorAll(".trend")).toHaveLength(0);
    expect(health.querySelectorAll(".measure-none")).toHaveLength(4);
    // the views nobody recorded for it failed, and their cards are simply not there
    expect(screen.queryByRole("region", { name: tr["repo.files.title"] })).toBeNull();
    expect(await card("repo.people.title")).toHaveTextContent("someone");
  });

  it("says a repository the reader's list does not offer is none of theirs", async () => {
    const { services } = world();
    show("/a/21/repos/acme/vault", services);
    expect(await screen.findByText(tr["repo.unknown"])).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: tr["repo.stage.label"] })).toBeNull();
    expect(screen.queryByRole("button", { name: tr["load.retry"] })).toBeNull();
    expect(screen.getByRole("link", { name: tr["repo.back"] })).toHaveAttribute("href", "/a/21/repos?days=30");
  });

  it("says a repository with nothing in the period and the one before has nothing, and draws no stage", async () => {
    // SHAPED BY HAND from the recording: the server's answer for a repository it offers and holds no change of.
    const quiet: Recorded = { ...apiRow, body: { ...apiRow.body, repositories: [], quiet: 1, total: { records: { current: 0, previous: 0 }, automatic: 0, changes: 0, accounts: 0 } } };
    const { services } = world({ reply: (one) => (one.path.includes("/diary/repositories") ? quiet : undefined) });
    show("/a/21/repos/acme/api", services);
    expect(await screen.findByText(say("repo.quiet", { days: 30 }))).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: tr["repo.stage.label"] })).toBeNull();
    expect(screen.queryByRole("region", { name: tr["repo.health.title"] })).toBeNull();
  });

  it("draws the figures without the lanes where the repository's log could not be read", async () => {
    const failing = (one: Asked) => (one.path.includes("/diary/timeline") ? new Response("{}", { status: 500 }) : undefined);
    const { services } = world({ reply: failing });
    show("/a/21/repos/acme/web", services);
    const region = await stage();
    expect(region.querySelector(".stage-figure")).toHaveTextContent(String(rowOf(webRow).records.current));
    expect(region.querySelectorAll(".stage-stats > div")).toHaveLength(3);
    await card("repo.health.title");
    expect(region.querySelector(".lanes")).toBeNull();
    expect(region.querySelector(".stage-key")).toBeNull();
    expect(region).not.toHaveTextContent("bakılmalı");
    // ... and a log that could not be read is not a log with nothing in it
    expect(region).not.toHaveTextContent(say("repolog.empty", { days: 30 }));
  });

  it("says the repository could not be read, and reads it again when asked", async () => {
    let down = true;
    const { services } = world({ reply: (one) => (one.path.includes("/diary/repositories") && down ? new Response("{}", { status: 500 }) : undefined) });
    show("/a/21/repos/acme/api", services);
    const again = await screen.findByRole("button", { name: tr["load.retry"] });
    expect(screen.queryByText(tr["repo.unknown"])).toBeNull();
    down = false;
    await userEvent.click(again);
    expect((await stage()).querySelector(".stage-figure")).toHaveTextContent(String(rowOf(apiRow).records.current));
  });

  it("says why there is nothing to draw where GitHub would not give the list", async () => {
    // SHAPED BY HAND: the recorded answer of a list GitHub did not give, as the server answers it for any repository asked.
    const unreadable: Recorded = { ...apiRow, body: { ...apiRow.body, state: "unreadable", scope: { kind: "visible", state: "unreadable" }, window: null, rows: null, days: null, repositories: null, quiet: null, total: null } };
    const { services } = world({ reply: (one) => (one.path.includes("/diary/repositories") ? unreadable : undefined) });
    show("/a/21/repos/acme/api", services);
    expect(within(await stage()).getByRole("status")).toHaveTextContent(tr["repos.state.unreadable"]);
    expect(screen.queryByRole("region", { name: tr["repo.health.title"] })).toBeNull();
  });
});

// the recorded health of a repository whose every change is counted: a control the tests above lean on
describe("the recordings", () => {
  it("hold a repository with fixes and one with none, and a health with weeks on record", () => {
    expect(rowOf(webRow).kinds.fix).toBeGreaterThan(0);
    expect(rowOf(apiRow).kinds.fix).toBe(0);
    expect((apiHealth.body as DiaryHealth).health?.fix_share.weeks.some((week) => week.share !== null)).toBe(true);
    expect(REPO_API).toBe("acme/api");
  });
});
