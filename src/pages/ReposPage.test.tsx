import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Dashboard, DiaryRepositories, RepositoryDiary, Security } from "../api/types";
import { dayOf, ofThem } from "../i18n/numbers";
import { tr } from "../i18n/tr";
import { cellsOf, kindsOf, percentOf, pooled, STAGE_ROWS, stepsOf, strengthOf } from "../repos/figures";
import { DIARY_DASHBOARD, show, world } from "../test/console";
import otherBoard from "../test/fixtures/dashboard_30.json";
import whole30 from "../test/fixtures/diary_repositories_30.json";
import more30 from "../test/fixtures/diary_repositories_30_more.json";
import scopeCut from "../test/fixtures/diary_repositories_30_scope_cut.json";
import whole7 from "../test/fixtures/diary_repositories_7.json";
import cut7 from "../test/fixtures/diary_repositories_7_cut.json";
import whole90 from "../test/fixtures/diary_repositories_90.json";
import member from "../test/fixtures/diary_repositories_member.json";
import unreadable from "../test/fixtures/diary_repositories_unreadable.json";
import checks from "../test/fixtures/security.json";
import notOn from "../test/fixtures/security_diary.json";
import memberChecks from "../test/fixtures/security_member.json";
import type { Asked, Recorded } from "../test/server";

const say = (key: keyof typeof tr, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((words, [name, value]) => words.replaceAll(`{${name}}`, String(value)), tr[key] as string);
const bodyOf = (recorded: { body: unknown }) => recorded.body as DiaryRepositories;
const rowsOf = (recorded: { body: unknown }) => bodyOf(recorded).repositories ?? [];
const stage = () => screen.findByRole("region", { name: tr["repos.stage.label"] });
const table = () => screen.findByRole("region", { name: tr["repos.table.title"] });
const lineOf = (region: HTMLElement, name: string) => {
  const row = within(region).getByRole("link", { name }).closest("tr");
  if (row === null) throw new Error(`no row for ${name}`);
  return [...row.querySelectorAll("td")].map((cell) => cell.textContent);
};
/** The screen's own list answered by `list`, the dashboard by the one recorded in the diary's world, and the rest as recorded. */
const reply = (list: Recorded, over: { board?: Recorded; security?: Recorded } = {}) => (one: Asked) =>
  (one.path.includes("/diary/repositories") ? list
    : one.path.includes("/dashboard?") ? over.board ?? DIARY_DASHBOARD
      : one.path.includes("/security?") ? over.security : undefined);
const board = (DIARY_DASHBOARD.body as Dashboard);
const found = (name: string) => {
  const one = (board.by_repository ?? []).find((row) => row.repository.full_name === name)?.fixed_before_merge;
  if (one === undefined || one === null) throw new Error(`the dashboard names no ${name}`);
  return one;
};

describe("the repositories screen", () => {
  it("says how many changes merged in every repository, how that stands against the period before, and who made them", async () => {
    const { services, asked } = world({ reply: reply(whole30) });
    show("/a/21/repos", services);
    const region = await stage();
    const total = bodyOf(whole30).total;
    if (total === null || total.records.previous === null) throw new Error("the recording compares");
    expect(region.querySelector(".stage-figure")).toHaveTextContent(String(total.records.current));
    expect(total.records.current).toBeGreaterThan(total.records.previous);
    expect(region).toHaveTextContent(say("repos.delta.up", { days: 30, n: total.records.current - total.records.previous }));
    expect(total.automatic).toBeGreaterThan(0);
    expect(region).toHaveTextContent(say("repos.automatic", { n: ofThem(total.automatic) }));
    expect(region).toHaveTextContent(tr["repos.note"]);
    expect(region).not.toHaveTextContent("okuma en yeni");
    const stats = [...region.querySelectorAll(".stage-stats > div")].map((one) => one.textContent);
    const releases = rowsOf(whole30).reduce((n, row) => n + row.releases.count, 0);
    expect(releases).toBeGreaterThan(0);
    expect(stats).toEqual([
      `${tr["repos.stat.repositories"]}2${tr["repos.stat.active.all"]}`,
      `${tr["repos.stat.accounts"]}${say("repos.stat.people", { n: total.accounts })}`,
      `${tr["repos.stat.releases"]}${releases}${say("repos.stat.shipped", { n: 2 })}`,
    ]);
    const window = bodyOf(whole30).window;
    expect(screen.getByText(`${dayOf(window?.from ?? "")} – ${dayOf(window?.to ?? "")}, acme, ${say("repos.sub.count", { n: 2 })}`)).toBeInTheDocument();
    expect(asked.map((one) => one.path)).toContain("/api/v1/installations/21/diary/repositories?days=30");
  });

  it("draws a row of days a repository, a square a day, stronger the more merged in it", async () => {
    const { services } = world({ reply: reply(whole30) });
    show("/a/21/repos", services);
    const region = await stage();
    const days = bodyOf(whole30).days ?? [];
    const rows = rowsOf(whole30);
    const steps = stepsOf(Math.max(...rows.flatMap((row) => row.by_day.map((n) => n ?? 0))));
    const drawn = [...region.querySelectorAll(".heat-row:not(.dates)")];
    expect(drawn).toHaveLength(rows.length);
    rows.forEach((row, at) => {
      const line = drawn[at];
      expect(line?.querySelector(".heat-name")).toHaveTextContent(`${row.repository.full_name}${row.records.current}`);
      const squares = [...(line?.querySelectorAll("i.heat") ?? [])];
      expect(squares).toHaveLength(30);
      expect(squares.map((one) => one.className)).toEqual(row.by_day.map((n) => `heat h${strengthOf(n ?? 0, steps)}`));
      expect(squares[29]).toHaveAttribute("title", say("repos.cell", { name: row.repository.full_name, when: dayOf(days[29] ?? ""), n: row.by_day[29] ?? -1 }));
    });
    expect(region.querySelectorAll(".heat-row i.heat.h4").length).toBeGreaterThan(0);
    expect(region.querySelectorAll(".heat-row i.heat.h0").length).toBeGreaterThan(0);
    expect(region.querySelectorAll("[data-off-record]")).toHaveLength(0);
    expect(region.querySelector(".stage-key")).toHaveTextContent(tr["repos.key.day"]);
    expect(within(region).getByRole("img")).toHaveAccessibleName(say("repos.chart.label", { days: 30, n: rows.length }));
    expect(region.querySelector(".chart-dates")).toHaveTextContent(dayOf(days[0] ?? ""));
    expect(region.querySelector(".chart-dates .last")).toHaveTextContent(tr["chart.today"]);
    expect(region).not.toHaveTextContent("depo daha");
  });

  it("draws a square a week over ninety days, on the strengths of the busiest week", async () => {
    const { services } = world({ reply: reply(whole90) });
    show("/a/21/repos?days=90", services);
    const region = await stage();
    const days = bodyOf(whole90).days ?? [];
    const rows = rowsOf(whole90);
    const weeks = rows.map((row) => cellsOf(days, row.by_day));
    const steps = stepsOf(Math.max(...weeks.flatMap((cells) => cells.map((cell) => cell.changes ?? 0))));
    expect(steps[3]).toBeGreaterThan(6);
    const drawn = [...region.querySelectorAll(".heat-row:not(.dates)")];
    rows.forEach((_row, at) => {
      const squares = [...(drawn[at]?.querySelectorAll("i.heat") ?? [])];
      expect(squares).toHaveLength(13);
      expect(squares.map((one) => one.className)).toEqual((weeks[at] ?? []).map((cell) => `heat h${strengthOf(cell.changes ?? 0, steps)}`));
    });
    const last = weeks[0]?.[12];
    expect(drawn[0]?.querySelectorAll("i.heat")[12]).toHaveAttribute("title",
      say("repos.cell", { name: rows[0]?.repository.full_name ?? "", when: `${dayOf(last?.from ?? "")} – ${dayOf(last?.to ?? "")}`, n: last?.changes ?? -1 }));
    expect(region.querySelector(".stage-key")).toHaveTextContent(tr["repos.key.week"]);
    // ninety days back is as far as the diary was read: the period before is not held, and nothing is compared
    expect(bodyOf(whole90).total?.records.previous).toBeNull();
    expect(region).toHaveTextContent(say("repos.delta.none", { days: 90 }));
    // ... which is not a repository nobody read: both are read, and the table does not say otherwise
    expect(rows.every((row) => row.history.read && row.records.previous === null)).toBe(true);
    expect(await table()).not.toHaveTextContent("henüz okunmadı");
  });

  it("lists every repository with its own figures, and the whole account under them", async () => {
    const { services } = world({ reply: reply(whole30) });
    show("/a/21/repos", services);
    const region = await table();
    const rows = rowsOf(whole30);
    expect(within(region).getAllByRole("columnheader").map((one) => one.textContent)).toEqual([
      tr["repos.col.repository"], tr["repos.col.changes"], tr["repos.col.fix"], tr["repos.col.test"], tr["repos.col.findings"], tr["repos.col.security"],
    ]);
    const web = rows.find((row) => row.repository.full_name === "acme/web");
    const api = rows.find((row) => row.repository.full_name === "acme/api");
    if (web === undefined || api === undefined || api.records.previous === null) throw new Error("the recording holds both, and compares");
    const share = (row: RepositoryDiary, which: "fix_share" | "test_share") => `%${percentOf(row[which])}${row[which].part} / ${row[which].whole}`;
    expect(lineOf(region, "acme/web").slice(0, 3)).toEqual([`${web.records.current}+${web.records.current - (web.records.previous ?? 0)}`, share(web, "fix_share"), share(web, "test_share")]);
    expect(lineOf(region, "acme/api").slice(0, 3)).toEqual([`${api.records.current}+${api.records.current - api.records.previous}`, share(api, "fix_share"), share(api, "test_share")]);
    expect(web.fix_share.whole).not.toBe(web.records.current);
    expect(percentOf(web.fix_share)).not.toBe(percentOf(api.fix_share));
    const link = within(region).getByRole("link", { name: "acme/web" });
    expect(link).toHaveAttribute("href", "/a/21/repos/acme/web?days=30");
    const newest = web.releases.newest;
    expect(link.closest("th")).toHaveTextContent(`${say("repos.stat.people", { n: web.accounts })}, ${say("repos.row.release", { tag: newest?.tag ?? "", date: dayOf((newest?.at ?? "").slice(0, 10)) })}`);
    const foot = [...(region.querySelector("tfoot tr")?.children ?? [])].map((cell) => cell.textContent);
    const total = bodyOf(whole30).total;
    expect(foot).toEqual([
      tr["repos.row.all"], String(total?.records.current), `%${percentOf(pooled(rows.map((row) => row.fix_share)))}`,
      `%${percentOf(pooled(rows.map((row) => row.test_share)))}`,
      `%${Math.round(((board.fixed_before_merge?.numerator ?? 0) / (board.fixed_before_merge?.denominator ?? 1)) * 100)}`,
      say("repos.security.open", { n: (checks.body as unknown as Security).tabs?.all ?? -1 }),
    ]);
    expect(region).toHaveTextContent(tr["repos.table.note"]);
    expect(region).not.toHaveTextContent("burada listelenmedi");
    expect(rows.every((row) => row.history.read)).toBe(true);
    expect(region).not.toHaveTextContent("henüz okunmadı");
  });

  it("joins the findings and the security of each repository from the screens that hold them, by the repository's id", async () => {
    const { services } = world({ reply: reply(whole30) });
    show("/a/21/repos", services);
    const region = await table();
    await waitFor(() => expect(lineOf(region, "acme/web")[3]).toContain("%"));
    const web = found("acme/web");
    const api = found("acme/api");
    expect(lineOf(region, "acme/web")[3]).toBe(`%${Math.round((web.numerator / web.denominator) * 100)}${web.numerator} / ${web.denominator}${tr["repos.findings.unit"]}`);
    expect(lineOf(region, "acme/api")[3]).toBe(`%${Math.round((api.numerator / api.denominator) * 100)}${api.numerator} / ${api.denominator}${tr["repos.findings.unit"]}`);
    expect(web).not.toEqual(api);
    await waitFor(() => expect(lineOf(region, "acme/api")[4]).toBe(`${say("repos.security.open", { n: 6 })}${tr["repos.security.critical"]}`));
    expect(lineOf(region, "acme/web")[4]).toBe(`${say("repos.security.open", { n: 3 })}${tr["repos.security.none"]}`);
  });

  it("says a dash, and never a zero, for a repository the dashboard does not name and while security is not on", async () => {
    // ANOTHER WORLD'S DASHBOARD names the same two repositories under other ids: it says nothing of these.
    const { services } = world({ reply: reply(whole30, { board: otherBoard, security: notOn }) });
    show("/a/21/repos", services);
    const region = await table();
    await waitFor(() => expect(region.querySelector("tfoot")).toHaveTextContent("%52"));
    expect(Math.round((((otherBoard.body as Dashboard).fixed_before_merge?.numerator ?? 0) / ((otherBoard.body as Dashboard).fixed_before_merge?.denominator ?? 1)) * 100)).toBe(52);
    for (const name of ["acme/web", "acme/api"]) expect(lineOf(region, name).slice(3)).toEqual(["—", "—"]);
    expect((notOn.body as unknown as Security).state).toBe("not_on");
    expect([...(region.querySelector("tfoot tr")?.children ?? [])].at(-1)).toHaveTextContent(/^—$/);
  });

  it("draws its own figures before the other two answers come, and without them when they fail", async () => {
    const failing = (one: Asked) => (one.path.includes("/diary/repositories") ? whole30
      : one.path.includes("/dashboard?") || one.path.includes("/security?") ? new Response("{}", { status: 500 }) : undefined);
    const { services } = world({ reply: failing });
    show("/a/21/repos", services);
    const region = await table();
    const web = rowsOf(whole30).find((row) => row.repository.full_name === "acme/web");
    expect(lineOf(region, "acme/web")[0]).toContain(String(web?.records.current));
    expect(lineOf(region, "acme/web").slice(3)).toEqual(["—", "—"]);
    expect([...(region.querySelector("tfoot tr")?.children ?? [])].slice(4).map((cell) => cell.textContent)).toEqual(["—", "—"]);
    expect((await stage()).querySelector(".stage-figure")).toHaveTextContent(String(bodyOf(whole30).total?.records.current));
  });

  it("lists a repository the diary never read with what it holds, compares nothing for it, and counts the quiet ones", async () => {
    const { services } = world({ reply: reply(more30) });
    show("/a/21/repos", services);
    const region = await table();
    const body = bodyOf(more30);
    const rows = rowsOf(more30);
    expect(rows.map((row) => row.repository.full_name)).toEqual(["acme/web", "acme/api", "acme/infra", "acme/docs", "acme/mobile"]);
    expect(lineOf(region, "acme/infra").slice(0, 3)).toEqual([`1${tr["repos.row.delta.none"]}`, "%00 / 1", "%00 / 1"]);
    expect(lineOf(region, "acme/docs").slice(0, 3)).toEqual([`0${tr["repos.row.delta.none"]}`, "—", "—"]);
    // nobody made a change in it: the line under its name says its release and counts no people
    expect(within(region).getByRole("link", { name: "acme/docs" }).closest("th")?.textContent).toBe(`acme/docs${tr["repos.row.noRelease"]}`);
    expect(within(region).getByRole("link", { name: "acme/mobile" }).closest("th")?.textContent).toBe(`acme/mobile${say("repos.row.release", { tag: "v9.9", date: "4 Ara" })}`);
    expect(within(region).getByRole("link", { name: "acme/infra" }).closest("th")?.textContent).toBe(`acme/infra${say("repos.stat.people", { n: 1 })}, ${tr["repos.row.noRelease"]}`);
    expect(rows.filter((row) => !row.history.read).map((row) => row.repository.full_name)).toEqual(["acme/infra", "acme/docs", "acme/mobile"]);
    expect(region).toHaveTextContent(say("repos.unread", { n: 3 }));
    expect(body.quiet).toBe(1);
    expect(region).toHaveTextContent(say("repos.quiet", { n: 1, days: 30 }));
    const top = await stage();
    expect(body.total?.records.previous).toBeNull();
    expect(top).toHaveTextContent(say("repos.delta.none", { days: 30 }));
    const stats = [...top.querySelectorAll(".stage-stats > div")].map((one) => one.textContent);
    expect(body.repositories_offered).toHaveLength(6);
    expect(stats[0]).toBe(`${tr["repos.stat.repositories"]}6${say("repos.stat.active", { n: 3 })}`);
    // a row of days is drawn for a repository with a change in the period, and the two with none are the table's alone
    const drawn = [...top.querySelectorAll(".heat-row:not(.dates)")];
    expect(drawn.map((line) => line.querySelector(".heat-name .mono")?.getAttribute("title"))).toEqual(["acme/web", "acme/api", "acme/infra"]);
    expect(within(top).getByRole("img")).toHaveAccessibleName(say("repos.chart.label", { days: 30, n: 3 }));
    expect(top).not.toHaveTextContent("depo daha");
    // a day the diary does not hold of a repository draws no square, and says so to a pointer
    const infra = [...(drawn[2]?.querySelectorAll("i.heat") ?? [])];
    expect(infra.filter((one) => one.hasAttribute("data-off-record"))).toHaveLength(29);
    expect(infra[0]).toHaveAttribute("title", say("repos.cell.off", { name: "acme/infra", when: dayOf(body.days?.[0] ?? "") }));
    expect(infra[29]?.className).toBe("heat h1");
    const kinds = await screen.findByRole("region", { name: tr["repos.kinds.title"] });
    expect([...kinds.querySelectorAll(".kinds > li .mono")].map((one) => one.getAttribute("title"))).toEqual(["acme/web", "acme/api", "acme/infra"]);
  });

  it("says where a read that stopped at its bound stopped, and draws no day it may have lost", async () => {
    const { services } = world({ reply: reply(cut7) });
    show("/a/21/repos?days=7", services);
    const region = await stage();
    const body = bodyOf(cut7);
    expect(body.rows).toMatchObject({ cut: true });
    expect(region).toHaveTextContent(say("repos.cut", { n: body.rows?.read ?? -1 }));
    expect(region).toHaveTextContent(say("repos.delta.none", { days: 7 }));
    for (const line of region.querySelectorAll(".heat-row:not(.dates)")) {
      const squares = [...line.querySelectorAll("i.heat")];
      expect(squares.map((one) => one.hasAttribute("data-off-record"))).toEqual([true, true, true, true, false, false, false]);
    }
    // the read that stopped counted nobody quiet (`quiet` is `null`), and the table says nothing of quiet ones
    expect(body.quiet).toBeNull();
    expect(await table()).not.toHaveTextContent("burada listelenmedi");
    const whole = world({ reply: reply(whole7) });
    show("/a/21/repos?days=7", whole.services);
    await waitFor(() => expect(screen.getAllByRole("region", { name: tr["repos.stage.label"] })).toHaveLength(2));
    const second = screen.getAllByRole("region", { name: tr["repos.stage.label"] })[1];
    expect(second?.querySelectorAll("[data-off-record]")).toHaveLength(0);
    expect(second).not.toHaveTextContent("okuma en yeni");
  });

  it("draws only the busiest repositories on the stage and says how many more the table lists", async () => {
    // SHAPED BY HAND: the recorded repository twelve times over, each under its own id and name and one change fewer.
    const base = rowsOf(whole30)[0];
    if (base === undefined) throw new Error("no recorded row");
    const many = Array.from({ length: 12 }, (_one, at) => ({
      ...base, repository: { repository_id: 9000 + at, full_name: `acme/r${at}` }, records: { ...base.records, current: base.records.current - at },
    }));
    const crowded: Recorded = { ...whole30, body: { ...whole30.body, repositories: many, repositories_offered: many.map((row) => row.repository.full_name) } };
    const { services } = world({ reply: reply(crowded) });
    show("/a/21/repos", services);
    const region = await stage();
    expect(region.querySelectorAll(".heat-row:not(.dates)")).toHaveLength(STAGE_ROWS);
    expect(region).toHaveTextContent(say("repos.more", { n: 12 - STAGE_ROWS }));
    expect(within(await table()).getAllByRole("row")).toHaveLength(12 + 2);
    expect(within(region).getByRole("img")).toHaveAccessibleName(say("repos.chart.label", { days: 30, n: STAGE_ROWS }));
    // the kinds card draws the same busiest ones, says so, and its sentence is still over every repository
    const kinds = await screen.findByRole("region", { name: tr["repos.kinds.title"] });
    expect([...kinds.querySelectorAll(".kinds > li .mono")].map((one) => one.getAttribute("title"))).toEqual(many.slice(0, STAGE_ROWS).map((row) => row.repository.full_name));
    const all = many.map(kindsOf).reduce((sum, one) => ({ fix: sum.fix + one.fix, feat: sum.feat + one.feat, rest: sum.rest + one.rest }));
    expect(kinds.querySelector(".kinds-sum")?.textContent).toBe(`${say("repos.kinds.more", { n: STAGE_ROWS, all: 12 })} ${say("repos.kinds.sum", all)}`);
  });

  it("says a fall, a rise and no move against the period before, for the account and for each repository", async () => {
    // SHAPED BY HAND from the recorded rows: the first fell, the second held, and a third rose; the account fell with them.
    const [first, second] = rowsOf(whole30);
    if (first === undefined || second === undefined) throw new Error("no recorded rows");
    const shaped = [
      { ...first, records: { current: 150, previous: 170 } },
      { ...second, records: { current: 57, previous: 57 } },
      { ...second, repository: { repository_id: 9001, full_name: "acme/rose" }, records: { current: 9, previous: 2 } },
    ];
    const total = { ...bodyOf(whole30).total, records: { current: 216, previous: 229 } };
    const fell: Recorded = { ...whole30, body: { ...whole30.body, repositories: shaped, total } };
    const { services } = world({ reply: reply(fell) });
    show("/a/21/repos", services);
    expect(await stage()).toHaveTextContent(say("repos.delta.down", { days: 30, n: 13 }));
    const region = await table();
    expect(lineOf(region, first.repository.full_name)[0]).toBe("150−20");
    expect(lineOf(region, second.repository.full_name)[0]).toBe(`57${tr["repos.row.delta.same"]}`);
    expect(lineOf(region, "acme/rose")[0]).toBe("9+7");
    const same: Recorded = { ...whole30, body: { ...whole30.body, total: { ...total, records: { current: 216, previous: 216 } } } };
    const held = world({ reply: reply(same) });
    show("/a/21/repos", held.services);
    await waitFor(() => expect(screen.getAllByRole("region", { name: tr["repos.stage.label"] })).toHaveLength(2));
    expect(screen.getAllByRole("region", { name: tr["repos.stage.label"] })[1]).toHaveTextContent(say("repos.delta.same", { days: 30 }));
  });

  it("reads the strengths off the busiest square of any row, and writes a release that has no tag by its day", async () => {
    // SHAPED BY HAND from the recorded rows: the second repository holds the busiest day of all, and its newest release
    // is one GitHub gave no tag (a release pull request).
    const [first, second] = rowsOf(whole30);
    if (first === undefined || second === undefined || second.releases.newest === null) throw new Error("no recorded rows");
    const busy = { ...second, by_day: second.by_day.map((n, at) => (at === 3 ? 60 : n)), releases: { ...second.releases, newest: { ...second.releases.newest, tag: null } } };
    const shaped: Recorded = { ...whole30, body: { ...whole30.body, repositories: [first, busy] } };
    const { services } = world({ reply: reply(shaped) });
    show("/a/21/repos", services);
    const region = await stage();
    const steps = stepsOf(60);
    const firstMost = Math.max(...first.by_day.map((n) => n ?? 0));
    expect(strengthOf(firstMost, steps)).toBeLessThan(strengthOf(firstMost, stepsOf(firstMost)));
    const drawn = [...region.querySelectorAll(".heat-row:not(.dates)")];
    expect([...(drawn[0]?.querySelectorAll("i.heat") ?? [])].map((one) => one.className)).toEqual(first.by_day.map((n) => `heat h${strengthOf(n ?? 0, steps)}`));
    expect(drawn[0]?.querySelectorAll("i.heat.h4")).toHaveLength(0);
    expect(drawn[1]?.querySelectorAll("i.heat.h4")).toHaveLength(1);
    const named = within(await table()).getByRole("link", { name: second.repository.full_name }).closest("th");
    expect(named?.textContent).toBe(`${second.repository.full_name}${say("repos.stat.people", { n: second.accounts })}, ${say("repos.row.release.plain", { date: dayOf(second.releases.newest.at.slice(0, 10)) })}`);
  });

  it("says that nothing merged where no repository has a change, and draws no table and no kinds", async () => {
    // SHAPED BY HAND from the recording: the answer of an account whose two repositories held no change in either period.
    const none: Recorded = { ...whole30, body: { ...whole30.body, repositories: [], quiet: 2, total: { records: { current: 0, previous: 0 }, automatic: 0, changes: 0, accounts: 0 } } };
    const { services } = world({ reply: reply(none) });
    show("/a/21/repos", services);
    const region = await stage();
    expect(region.querySelector(".stage-figure")).toHaveTextContent(/^0$/);
    expect(region).toHaveTextContent(say("repos.empty", { days: 30 }));
    expect(region.querySelector(".heat-rows")).toBeNull();
    expect(region.querySelectorAll(".stage-stats > div")[0]?.textContent).toBe(`${tr["repos.stat.repositories"]}2${say("repos.stat.active", { n: 0 })}`);
    expect(screen.queryByRole("region", { name: tr["repos.table.title"] })).toBeNull();
    expect(screen.queryByRole("region", { name: tr["repos.kinds.title"] })).toBeNull();
  });

  it("says what kind of work each repository's changes were", async () => {
    const { services } = world({ reply: reply(whole30) });
    show("/a/21/repos", services);
    const region = await screen.findByRole("region", { name: tr["repos.kinds.title"] });
    const rows = rowsOf(whole30);
    const lines = [...region.querySelectorAll(".kinds > li")];
    expect(lines).toHaveLength(rows.length);
    const most = Math.max(...rows.map((row) => row.records.current));
    rows.forEach((row, at) => {
      const kinds = kindsOf(row);
      expect(lines[at]).toHaveTextContent(`${row.repository.full_name}${say("repos.kinds.count", kinds)}`);
      const bar = lines[at]?.querySelector<HTMLElement>(".kinds-bar");
      expect(bar?.style.width).toBe(`${(row.records.current / most) * 100}%`);
      const parts = [...(bar?.querySelectorAll("i") ?? [])].map((one) => [one.className, one.style.flexGrow]);
      expect(parts).toEqual((["fix", "feat", "rest"] as const).filter((kind) => kinds[kind] > 0).map((kind) => [`kind-${kind}`, String(kinds[kind])]));
    });
    expect(rows.some((row) => kindsOf(row).fix === 0)).toBe(true);
    expect(region).not.toHaveTextContent("depo çizildi");
    // a name is whole to a pointer, and its owner is a part of its own a narrow screen can leave out
    const name = lines[0]?.querySelector(".mono");
    expect(name).toHaveAttribute("title", rows[0]?.repository.full_name);
    expect(name?.querySelector(".repo-owner")?.textContent).toBe("acme/");
    expect(name?.textContent).toBe(rows[0]?.repository.full_name);
    const all = rows.map(kindsOf).reduce((sum, one) => ({ fix: sum.fix + one.fix, feat: sum.feat + one.feat, rest: sum.rest + one.rest }));
    expect(region).toHaveTextContent(say("repos.kinds.sum", all));
  });

  it("says why there is nothing to draw where GitHub would not give the list, and draws no table", async () => {
    const { services } = world({ reply: reply(unreadable) });
    show("/a/22/repos", services);
    const region = await stage();
    expect(within(region).getByRole("status")).toHaveTextContent(tr["repos.state.unreadable"]);
    expect(region.querySelector(".stage-figure")).toBeNull();
    expect(screen.queryByRole("region", { name: tr["repos.table.title"] })).toBeNull();
    expect(screen.queryByRole("region", { name: tr["repos.kinds.title"] })).toBeNull();
  });

  it("says that GitHub's list went on past what was read", async () => {
    const { services } = world({ reply: reply(scopeCut) });
    show("/a/21/repos", services);
    await stage();
    expect(bodyOf(scopeCut).scope.state).toBe("cut");
    expect(screen.getByText(say("repos.scope.cut", { n: 1 }))).toBeInTheDocument();
    // one repository was read, and it shipped: the stage names it instead of counting one
    const only = rowsOf(scopeCut)[0];
    expect(rowsOf(scopeCut)).toHaveLength(1);
    expect((await stage()).querySelectorAll(".stage-stats > div")[2]?.textContent).toBe(`${tr["repos.stat.releases"]}${only?.releases.count}${only?.repository.full_name}`);
    expect(only?.releases.count).toBeGreaterThan(1);
    const whole = world({ reply: reply(whole30) });
    show("/a/21/repos", whole.services);
    await waitFor(() => expect(screen.getAllByRole("region", { name: tr["repos.stage.label"] })).toHaveLength(2));
    expect(screen.getAllByText(/GitHub’ın listesi uzun/)).toHaveLength(1);
  });

  it("draws the member's one repository, whose history nobody read", async () => {
    const { services, asked } = world({ reply: (one) => (one.path.includes("/security?") ? memberChecks : undefined) });
    show("/a/22/repos", services);
    const region = await table();
    const row = rowsOf(member)[0];
    expect(row?.history.read).toBe(false);
    expect(lineOf(region, "beta/site").slice(0, 3)).toEqual([`1${tr["repos.row.delta.none"]}`, "%00 / 1", "%00 / 1"]);
    await waitFor(() => expect(lineOf(region, "beta/site")[4]).toBe(`${say("repos.security.open", { n: 4 })}${tr["repos.security.critical"]}`));
    expect(asked.map((one) => one.path)).toContain("/api/v1/installations/22/diary/repositories?days=30");
    expect((await stage()).querySelectorAll(".stage-stats > div")[2]).toHaveTextContent(`${tr["repos.stat.releases"]}0`);
    expect(bodyOf(member).total?.automatic).toBe(0);
    expect(await stage()).not.toHaveTextContent("otomatik hesaplardan");
  });

  it("reads another period when it is chosen, and keeps it in the address", async () => {
    const { services, asked } = world();
    show("/a/21/repos", services);
    const first = await stage();
    expect(first.querySelector(".stage-figure")).toHaveTextContent(String(bodyOf(whole30).total?.records.current));
    await userEvent.click(screen.getByRole("link", { name: say("period.days", { n: 7 }) }));
    await waitFor(async () => expect((await stage()).querySelector(".stage-figure")).toHaveTextContent(String(bodyOf(whole7).total?.records.current)));
    expect(bodyOf(whole7).total?.records.current).not.toBe(bodyOf(whole30).total?.records.current);
    expect(asked.map((one) => one.path)).toContain("/api/v1/installations/21/diary/repositories?days=7");
    expect(asked.map((one) => one.path)).toContain("/api/v1/installations/21/dashboard?days=7");
    expect(within(await table()).getByRole("link", { name: "acme/web" })).toHaveAttribute("href", "/a/21/repos/acme/web?days=7");
  });

  it("says the list could not be read, and reads it again when asked", async () => {
    let down = true;
    const { services } = world({ reply: (one) => (one.path.includes("/diary/repositories") && down ? new Response("{}", { status: 500 }) : undefined) });
    show("/a/21/repos", services);
    const again = await screen.findByRole("button", { name: tr["load.retry"] });
    expect(screen.queryByRole("region", { name: tr["repos.stage.label"] })).toBeNull();
    down = false;
    await userEvent.click(again);
    expect((await stage()).querySelector(".stage-figure")).toHaveTextContent(String(bodyOf(whole30).total?.records.current));
  });

  it("is in the menu, between what diffox did and the repository log", async () => {
    const { services } = world();
    show("/a/21/home", services);
    const menu = await screen.findByRole("navigation", { name: tr["frame.nav"] });
    const names = within(menu).getAllByRole("link").map((one) => one.textContent);
    expect(names.slice(names.indexOf(tr["nav.security"]), names.indexOf(tr["nav.repolog"]) + 1)).toEqual([tr["nav.security"], tr["nav.repos"], tr["nav.team"], tr["nav.repolog"]]);
    await userEvent.click(within(menu).getByRole("link", { name: tr["nav.repos"] }));
    expect(await screen.findByRole("heading", { level: 1, name: tr["repos.title"] })).toBeInTheDocument();
    expect(within(menu).getByRole("link", { name: tr["nav.repos"] })).toHaveAttribute("aria-current", "page");
  });
});
