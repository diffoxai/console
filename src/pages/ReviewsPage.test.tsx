import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { PullEnding, PullItem } from "../api/types";
import { dayOf } from "../i18n/numbers";
import { tr } from "../i18n/tr";
import { byEnding, drawnColumns, pullColumns, pullSquares, pullsPerSquare } from "../reviews/days";
import { marksOf, shortName } from "../reviews/PullRows";
import { KEY_ALWAYS, KEY_RARE } from "../reviews/PullStage";
import { BASE, PULLS_Q, PULLS_REPOSITORY, show, world } from "../test/console";
import pullTitles from "../test/fixtures/pull_titles.json";
import whole from "../test/fixtures/pulls_30.json";
import critical from "../test/fixtures/pulls_30_critical.json";
import open from "../test/fixtures/pulls_30_open.json";
import second from "../test/fixtures/pulls_30_page_2.json";
import found from "../test/fixtures/pulls_30_q.json";
import web from "../test/fixtures/pulls_30_web.json";
import month from "../test/fixtures/pulls_summary_30.json";
import webMonth from "../test/fixtures/pulls_summary_30_web.json";
import quarter from "../test/fixtures/pulls_summary_90.json";
import noCounts from "../test/fixtures/pulls_summary_unreadable.json";
import noList from "../test/fixtures/pulls_unreadable.json";
import type { Recorded } from "../test/server";
import { addressed, PAGE_SIZE, pageOf, tabOf, TABS } from "./ReviewsPage";

const say = (key: keyof typeof tr, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((words, [name, value]) => words.replace(`{${name}}`, String(value)), tr[key] as string);
const stage = () => screen.findByRole("region", { name: tr["pulls.label"] });
const list = () => screen.findByRole("region", { name: tr["pulls.list"] });
const rows = async () => within(await list()).findAllByRole("listitem");
const names = (items: { repository: { full_name: string }; pr: number }[]) => items.map((one) => shortName(one as PullItem));
/** Every recorded pull request by its newest review, which is where a row's link goes (`/a/21/reviews/{review_id}`). */
const BY_REVIEW = new Map([whole, critical, open, second, found, web].flatMap((one) => one.body.items)
  .map((one) => [one.review_id, shortName(one as PullItem)]));
const nameOf = (row: HTMLElement) => {
  const at = /\/reviews\/([^/?]+)$/.exec(row.querySelector("a")?.getAttribute("href") ?? "");
  return at === null ? undefined : BY_REVIEW.get(decodeURIComponent(at[1] ?? ""));
};
const shown = async () => (await rows()).map(nameOf);
const reads = (all: { path: string }[], of: "list" | "summary") => all.map((one) => one.path)
  .filter((path) => (of === "summary" ? path.includes("/pulls/summary") : /\/pulls\?/.test(path)));
const last = (all: { path: string }[], of: "list" | "summary") => new URLSearchParams(reads(all, of).at(-1)?.split("?")[1] ?? "");
const rowOf = async (name: string) => {
  const row = (await rows()).find((one) => nameOf(one) === name);
  if (row === undefined) throw new Error(`no row for ${name}`);
  return row;
};
const marks = (row: HTMLElement) => [...row.querySelectorAll(".found .mark")].map((mark) => mark.className.replace("mark big ", ""));
const item = (name: string) => {
  const one = whole.body.items.find((pull) => shortName(pull as PullItem) === name);
  if (one === undefined) throw new Error(`the recording has no ${name}`);
  return one as PullItem;
};

describe("the reviews screen", () => {
  it("draws how many pull requests were reviewed and a square for each, by how it ended", async () => {
    const { services } = world();
    show("/a/21/reviews", services);
    const region = await stage();
    const by = byEnding(month.body.by_day);
    const reviewed = month.body.pull_requests_reviewed.current;
    expect(region.querySelector(".stage-figure")).toHaveTextContent(String(reviewed));
    expect(region.querySelectorAll(".chart .sq")).toHaveLength(reviewed);
    const drawn = (kind: string) => region.querySelectorAll(`.chart .sq.${kind}`).length;
    expect([drawn("critical"), drawn("unchanged"), drawn("fixed"), drawn("clean"), drawn("open"), drawn("other")])
      .toEqual([by.critical, by.unchanged, by.fixed, by.clean, by.open, by.closed + by.not_run + by.unread]);
    // THE KEY NAMES FIVE ENDINGS AND COUNTS THE REST AS ONE: the three rare ones are one figure, and what they are is
    // said where a pointer rests on it
    const key = region.querySelector(".stage-key") as HTMLElement;
    for (const ending of Object.keys(by) as PullEnding[]) expect(by[ending]).toBeGreaterThan(0);
    expect([...key.children].map((one) => one.textContent)).toEqual([
      ...KEY_ALWAYS.map((ending) => say(`pulls.key.${ending}`, { n: by[ending] })),
      say("pulls.key.rest", { n: by.closed + by.not_run + by.unread }),
    ]);
    expect(key.lastElementChild).toHaveAttribute("title", KEY_RARE.map((ending) => say(`pulls.key.${ending}`, { n: by[ending] })).join(", "));
    expect(key.querySelectorAll("[title]")).toHaveLength(1);
    expect(region).toHaveTextContent(say("pulls.unchanged", { n: "11’i" }));
    expect(by.unchanged + by.critical).toBe(11);
    expect(region).toHaveTextContent(`${say("pulls.critical", { n: "4’ü" })}, ${say("pulls.open", { n: "3’ü" })}`);
    expect([by.critical, by.open]).toEqual([4, 3]);
    expect(region).toHaveTextContent(tr["pulls.note"]);
    expect(region).toHaveTextContent(say("stage.before", { days: 30, n: month.body.pull_requests_reviewed.previous ?? "none recorded" }));
    expect(screen.getByText(`${dayOf(month.body.by_day[0]?.day ?? "")} – ${dayOf(month.body.by_day.at(-1)?.day ?? "")}, acme, 3 depo`)).toBeInTheDocument();
  });

  it("says of the rare endings only the ones that happened, under one figure for them all", async () => {
    const days = month.body.by_day.map((one, at) => ({ ...one, by_ending: { ...one.by_ending, not_run: 0, closed: at === 0 ? 2 : 0 } }));
    const some: Recorded = { ...month, body: { ...month.body, by_day: days } };
    const { services } = world({ reply: (one) => (one.path.includes("/pulls/summary") ? some : undefined) });
    show("/a/21/reviews", services);
    const by = byEnding(days);
    expect([by.closed, by.not_run, by.unread]).toEqual([2, 0, 1]);
    const rest = (await stage()).querySelector(".stage-key")?.lastElementChild;
    expect(rest?.textContent).toBe(say("pulls.key.rest", { n: 3 }));
    expect(rest).toHaveAttribute("title", `${say("pulls.key.closed", { n: 2 })}, ${say("pulls.key.unread", { n: 1 })}`);
  });

  it("counts the rare endings in the key only when there is one, and draws no square nobody counted", async () => {
    const { services } = world();
    show(`/a/21/reviews?repo=${PULLS_REPOSITORY}`, services);
    const region = await stage();
    const by = byEnding(webMonth.body.by_day);
    expect([by.closed, by.not_run, by.unread]).toEqual([0, 0, 0]);
    const key = region.querySelector(".stage-key");
    expect(key).toHaveTextContent(say("pulls.key.clean", { n: by.clean }));
    expect(key).toHaveTextContent(say("pulls.key.critical", { n: by.critical }));
    // the figure for the rest is not drawn at all: not as a zero, and not as a word with nothing to count
    const rest = say("pulls.key.rest", { n: 0 }).replace(/^0 /, "");
    expect(rest).toMatch(/^\p{L}+$/u);
    expect(key).not.toHaveTextContent(rest);
    expect(key?.children).toHaveLength(KEY_ALWAYS.length);
    expect(key?.querySelector("[title]")).toBeNull();
    expect(region.querySelectorAll(".chart .sq")).toHaveLength(webMonth.body.pull_requests_reviewed.current);
    expect(region.querySelectorAll(".chart .sq.other")).toHaveLength(0);
  });

  it("says the three figures beside it, each with what it stands on", async () => {
    const { services } = world();
    show("/a/21/reviews", services);
    const stats = within(await stage()).getAllByRole("definition");
    // the recording: a median of 21600 seconds over 35 merges; the oldest open one first reviewed on 7 Dec, two days
    // before the summary's last; a median of 14400 seconds over 27 fixes
    expect([month.body.first_review_to_merge, month.body.open.oldest_first_review_at.slice(0, 10), month.body.by_day.at(-1)?.day,
            month.body.time_to_fix.median_s, month.body.time_to_fix.measured])
      .toEqual([{ measured: 35, median_s: 21600 }, "2026-12-07", "2026-12-09", 14400, 27]);
    expect(stats.map((one) => one.textContent)).toEqual([
      `${say("duration.hours", { n: 6 })}${say("pulls.toMerge.note", { n: 35 })}`,
      `${month.body.open.count}${say("pulls.stillOpen.since", { n: 2 })}`,
      `${say("duration.hours", { n: 4 })}${say("stage.time.note", { n: 27 })}`,
    ]);
  });

  it("says how many it measured and no time where the server gave none, and nothing about an open one where none is", async () => {
    const few: Recorded = { ...month, body: { ...month.body, first_review_to_merge: { measured: 3, median_s: null },
                                              open: { count: 0, oldest_first_review_at: null } } };
    const { services } = world({ reply: (one) => (one.path.includes("/pulls/summary") ? few : undefined) });
    show("/a/21/reviews", services);
    const stats = within(await stage()).getAllByRole("definition");
    expect(stats[0]).toHaveTextContent(`—${say("pulls.toMerge.few", { n: 3 })}`);
    expect(stats[1]?.textContent).toBe("0");
  });

  it("draws weeks over ninety days, and no tick where nobody was looking", async () => {
    const { services } = world();
    show("/a/21/reviews?days=90", services);
    const region = await stage();
    expect(region.querySelectorAll(".chart .tick")).toHaveLength(13);
    expect(region.querySelectorAll(".chart .tick[data-off-record]").length).toBeGreaterThan(0);
    expect(region.querySelectorAll(".chart .tick[data-off-record]").length).toBeLessThan(13);
    // its busiest week outgrows the chart's room: a square stands for more than one pull request, and the stage says so
    const weeks = pullColumns(quarter.body.by_day as Parameters<typeof pullColumns>[0]);
    const each = pullsPerSquare(weeks);
    expect(each).toBeGreaterThan(1);
    expect(region).toHaveTextContent(say("pulls.note.each", { n: each }));
    expect(region.querySelectorAll(".chart .sq")).toHaveLength(pullSquares(drawnColumns(weeks, each)).length);
    expect(region.querySelectorAll(".chart .sq").length).toBeLessThan(quarter.body.pull_requests_reviewed.current);
    // the ninety days hold the thirty's pull requests and days nobody was looking on, which add nothing to the key
    expect(quarter.body.by_day.some((one) => one.by_ending === null)).toBe(true);
    const by = byEnding(month.body.by_day);
    expect(month.body.by_day.every((one) => one.by_ending !== null)).toBe(true);
    expect(region.querySelector(".stage-key")).toHaveTextContent(say("pulls.key.clean", { n: by.clean }));
    expect(region.querySelector(".stage-key")).toHaveTextContent(say("pulls.key.fixed", { n: by.fixed }));
    // the ninety days before are not on record for this account: no count over them is drawn, where thirty days has one
    expect(quarter.body.pull_requests_reviewed.previous).toBeNull();
    expect(region).not.toHaveTextContent(say("stage.before", { days: 90, n: "" }).trim());
  });

  it("lists a row a pull request, the one reviewed last first, each under its title as GitHub says it now", async () => {
    const { services, asked } = world();
    show("/a/21/reviews", services);
    expect(await shown()).toEqual(names(whole.body.items));
    expect(whole.body.items).toHaveLength(PAGE_SIZE);
    const titled = pullTitles.body.items.find((one) => one.repository === "acme/api" && one.pr === 11);
    const first = await rowOf("api#11");
    await waitFor(() => expect(first.querySelector(".row-title")).toHaveTextContent(titled?.title ?? "no title recorded"));
    // a row opens the pull request's newest review in the console, in this tab
    expect(within(first).getByRole("link")).toHaveAttribute("href", "/a/21/reviews/a-api");
    expect(within(first).getByRole("link")).not.toHaveAttribute("target");
    expect(item("api#11").review_id).toBe("a-api");
    expect(first.querySelector(".row-sub .mono")?.textContent).toBe("api#11");
    // GitHub gave no title for these: the row stands on the whole name, said once
    expect((await rowOf("web#15")).querySelector(".row-title")).toHaveTextContent("acme/web#15");
    expect((await rowOf("web#15")).querySelector(".row-sub .mono")).toBeNull();
    expect((await rowOf("api#14")).querySelector(".row-title")).toHaveTextContent("acme/api#14");
    expect((await rowOf("api#14")).querySelector(".row-sub")).toBeNull();
    const titles = asked.map((one) => one.path).filter((path) => path.includes("/github/pull-titles"));
    const wanted = new URLSearchParams(titles.at(-1)?.split("?")[1] ?? "").getAll("pr");
    expect(wanted).toEqual(whole.body.items.map((one) => `${one.repository.full_name}#${one.pr}`));
    expect(last(asked, "list").toString()).toBe(`days=30&page=1&page_size=${PAGE_SIZE}`);
  });

  it("paints a row's findings by how each ended, and says how the pull request did", async () => {
    const { services } = world();
    show("/a/21/reviews", services);
    const ended = async (name: string) => (await rowOf(name)).querySelector(".pull-end");
    expect(marks(await rowOf("api#11"))).toEqual(["critical"]);
    expect(await ended("api#11")).toHaveTextContent(tr["pulls.end.critical"]);
    expect((await ended("api#11"))?.querySelector(".mark")).toHaveClass("critical");
    // one merged as it was and one was changed before the merge
    expect(marks(await rowOf("api#15"))).toEqual(["unchanged", "fixed"]);
    expect(await ended("api#15")).toHaveTextContent(tr["pulls.end.unchanged"]);
    // two were changed before the merge, and the check has no word on the third: it is not painted as fixed
    expect(item("api#14").at_merge).toEqual({ judged: 2, changed: 2, unchanged: 0, unchanged_blocking: 0 });
    expect(item("api#14").findings?.total).toBe(3);
    expect(marks(await rowOf("api#14"))).toEqual(["fixed", "fixed", "open"]);
    expect(await ended("api#14")).toHaveTextContent(tr["pulls.end.fixed"]);
    // nothing is said yet of an open one's finding, nor of one the merge check has no word on
    expect(marks(await rowOf("web#12"))).toEqual(["open"]);
    expect(await ended("web#12")).toHaveTextContent(tr["pulls.end.open"]);
    expect(marks(await rowOf("api#18"))).toEqual(["open"]);
    expect(await ended("api#18")).toHaveTextContent(tr["pulls.end.unread"]);
    expect(await ended("api#16")).toHaveTextContent(tr["pulls.end.closed"]);
    expect(await rowOf("vault#13")).toHaveTextContent(tr["pulls.found.none"]);
    expect(await ended("vault#13")).toHaveTextContent(tr["pulls.end.clean"]);
    expect(await rowOf("api#11")).toHaveTextContent("1 kritik");
    expect(marksOf(item("api#15"))).toHaveLength(item("api#15").findings?.total ?? -1);
  });

  it("never says nothing was found of a pull request no review ran on", async () => {
    const { services } = world();
    show("/a/21/reviews", services);
    const unread = await rowOf("api#17");
    expect(item("api#17").findings).toBeNull();
    expect(unread.querySelector(".pull-meta")).toHaveTextContent(tr["pulls.found.notRun"]);
    expect(unread).toHaveTextContent(tr["pulls.end.not_run"]);
    expect(unread).not.toHaveTextContent(tr["pulls.found.none"]);
    expect(await rowOf("vault#13")).toHaveTextContent(tr["pulls.found.none"]);
  });

  it("says since when an open one is open, counted to the server's day, and a review that could not read it all", async () => {
    const { services } = world();
    show("/a/21/reviews", services);
    await stage();
    const old = item("web#15");
    expect([old.ending, old.partial, old.first_review_at.slice(0, 10)]).toEqual(["open", true, "2026-12-08"]);
    await waitFor(async () => expect((await rowOf("web#15")).querySelector(".pull-note")).toHaveTextContent(
      `${say("pulls.note.first", { date: "8 Ara" })}, ${say("pulls.note.openFor", { n: 1 })}, ${tr["pulls.note.partial"]}`));
    // first reviewed on the summary's last day: open, and not yet a day
    const fresh = item("web#12");
    expect(fresh.first_review_at.slice(0, 10)).toBe(month.body.by_day.at(-1)?.day);
    expect((await rowOf("web#12")).querySelector(".pull-note")?.textContent).toBe(say("pulls.note.first", { date: "9 Ara" }));
    expect((await rowOf("api#11")).querySelector(".pull-note")).toBeNull();
  });

  it("counts every tab, and a tab lists what it counts", async () => {
    const { services, asked } = world();
    show("/a/21/reviews", services);
    const tabs = within(await screen.findByRole("navigation", { name: tr["pulls.tabs"] }));
    await waitFor(() => expect(tabs.getAllByRole("link").map((one) => one.textContent)).toEqual(
      TABS.map((one) => `${tr[`pulls.tab.${one}`]}${whole.body.tabs[one]}`)));
    expect(tabs.getByRole("link", { current: true })).toHaveTextContent(tr["pulls.tab.all"]);
    await userEvent.click(tabs.getByRole("link", { name: new RegExp(`^${tr["pulls.tab.open"]}`) }));
    await waitFor(async () => expect(await shown()).toEqual(names(open.body.items)));
    expect(open.body.items).toHaveLength(whole.body.tabs.open);
    expect(last(asked, "list").get("tab")).toBe("open");
    expect(tabs.getByRole("link", { current: true })).toHaveTextContent(tr["pulls.tab.open"]);
    expect(await list()).toHaveTextContent(say("pager.shown", { from: 1, to: open.body.items.length, total: open.body.total }));
    await userEvent.click(tabs.getByRole("link", { name: new RegExp(`^${tr["pulls.tab.critical"]}`) }));
    await waitFor(async () => expect(await shown()).toEqual(names(critical.body.items)));
    await userEvent.click(tabs.getByRole("link", { name: new RegExp(`^${tr["pulls.tab.all"]}`) }));
    await waitFor(async () => expect(await shown()).toEqual(names(whole.body.items)));
    expect(tabs.getByRole("link", { current: true })).toHaveTextContent(tr["pulls.tab.all"]);
    // every list asked for was asked with its own tab, and the whole one with none
    expect(reads(asked, "list").map((path) => new URLSearchParams(path.split("?")[1]).get("tab")))
      .toEqual([null, "open", "critical"]);
  });

  it("turns a page at a time, and goes back to the first when what is listed changes", async () => {
    const { services, asked } = world();
    show("/a/21/reviews", services);
    const region = await list();
    const pager = within(await within(region).findByRole("navigation", { name: tr["pager.label"] }));
    expect(region).toHaveTextContent(say("pager.shown", { from: 1, to: PAGE_SIZE, total: whole.body.total }));
    expect(pager.queryByRole("link", { name: tr["pager.prev"] })).toBeNull();
    expect(pager.getByText(tr["pager.prev"])).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(pager.getByRole("link", { name: tr["pager.next"] }));
    await waitFor(async () => expect(await shown()).toEqual(names(second.body.items)));
    expect(last(asked, "list").get("page")).toBe("2");
    expect(await list()).toHaveTextContent(say("pager.shown", { from: PAGE_SIZE + 1, to: 2 * PAGE_SIZE, total: second.body.total }));
    expect(within(await list()).getByRole("link", { name: tr["pager.prev"] })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: new RegExp(`^${tr["pulls.tab.open"]}`) }));
    await waitFor(async () => expect(await shown()).toEqual(names(open.body.items)));
    expect(last(asked, "list").get("page")).toBe("1");
    // one page of them: neither way to go
    const alone = within(within(await list()).getByRole("navigation", { name: tr["pager.label"] }));
    expect(alone.queryAllByRole("link")).toHaveLength(0);
  });

  it("opens on the page the address names, and the last page has no next", async () => {
    const { services, asked } = world();
    show("/a/21/reviews?page=2", services);
    expect(await shown()).toEqual(names(second.body.items));
    expect(last(asked, "list").get("page")).toBe("2");
    const lastPage: Recorded = { ...second, body: { ...second.body, page: second.body.pages, items: second.body.items.slice(0, 9) } };
    const end = world({ reply: (one) => (/\/pulls\?/.test(one.path) ? lastPage : undefined) });
    show(`/a/21/reviews?page=${second.body.pages}`, end.services);
    const from = (second.body.pages - 1) * PAGE_SIZE + 1;
    await waitFor(() => expect(screen.getAllByRole("region", { name: tr["pulls.list"] }).at(-1))
      .toHaveTextContent(say("pager.shown", { from, to: from + 8, total: second.body.total })));
    const pager = within(screen.getAllByRole("navigation", { name: tr["pager.label"] }).at(-1) as HTMLElement);
    expect(pager.queryByRole("link", { name: tr["pager.next"] })).toBeNull();
    expect(pager.getByRole("link", { name: tr["pager.prev"] })).toBeInTheDocument();
  });

  it("searches when the box is sent, and says so when nothing is found", async () => {
    const { services, asked } = world();
    show("/a/21/reviews?page=2", services);
    const box = await screen.findByRole("searchbox", { name: tr["pulls.search"] });
    await userEvent.type(box, `  ${PULLS_Q} {Enter}`);
    await waitFor(async () => expect(await shown()).toEqual(names(found.body.items)));
    expect(found.body.items).toHaveLength(2);
    expect([last(asked, "list").get("q"), last(asked, "list").get("page")]).toEqual([PULLS_Q, "1"]);
    const again = await screen.findByRole("searchbox", { name: tr["pulls.search"] });
    expect(again).toHaveValue(PULLS_Q);
    await userEvent.clear(again);
    await userEvent.type(again, "acme/api#9999{Enter}");
    expect(await within(await list()).findByText(tr["pulls.empty.filtered"])).toBeInTheDocument();
    expect(within(await list()).queryByRole("navigation", { name: tr["pager.label"] })).toBeNull();
    const empty = await screen.findByRole("searchbox", { name: tr["pulls.search"] });
    await userEvent.clear(empty);
    await userEvent.type(empty, "{Enter}");
    await waitFor(async () => expect(await shown()).toEqual(names(whole.body.items)));
    expect(last(asked, "list").has("q")).toBe(false);
  });

  it("reads one repository when one is chosen, the stage and the list alike, and keeps it across a period", async () => {
    const { services, asked } = world();
    show("/a/21/reviews?page=2", services);
    const picker = await screen.findByRole("combobox", { name: tr["repo.label"] });
    await waitFor(() => expect(within(picker).getAllByRole("option").map((one) => one.textContent))
      .toEqual([tr["repo.all"], ...whole.body.repositories]));
    await userEvent.selectOptions(picker, PULLS_REPOSITORY);
    await waitFor(async () => expect(await shown()).toEqual(names(web.body.items)));
    expect([last(asked, "list").get("repository"), last(asked, "list").get("page")]).toEqual([PULLS_REPOSITORY, "1"]);
    expect(last(asked, "summary").get("repository")).toBe(PULLS_REPOSITORY);
    await waitFor(async () => expect((await stage()).querySelector(".stage-figure"))
      .toHaveTextContent(String(webMonth.body.pull_requests_reviewed.current)));
    expect(webMonth.body.pull_requests_reviewed.current).toBeLessThan(month.body.pull_requests_reviewed.current);
    await userEvent.click(within(screen.getByRole("navigation", { name: tr["period.label"] })).getByRole("link", { name: say("period.days", { n: 7 }) }));
    await waitFor(() => expect(last(asked, "summary").get("days")).toBe("7"));
    expect(last(asked, "summary").get("repository")).toBe(PULLS_REPOSITORY);
    await waitFor(() => expect([last(asked, "list").get("days"), last(asked, "list").get("repository")]).toEqual(["7", PULLS_REPOSITORY]));
  });

  it("keeps the repository the address names among the choices, where the period holds no review of it", async () => {
    const { services, asked } = world();
    show("/a/21/reviews?repo=acme/ghost", services);
    const picker = await screen.findByRole("combobox", { name: tr["repo.label"] });
    await waitFor(() => expect(within(picker).getAllByRole("option").map((one) => one.textContent))
      .toEqual([tr["repo.all"], ...[...whole.body.repositories, "acme/ghost"].sort()]));
    expect(picker).toHaveValue("acme/ghost");
    expect(last(asked, "list").get("repository")).toBe("acme/ghost");
  });

  it("says a list GitHub would not give is not there to show, and counts nothing", async () => {
    const { services } = world({ reply: (one) => (one.path.includes("/installations/22/pulls/summary") ? noCounts
      : /\/installations\/22\/pulls\?/.test(one.path) ? noList : undefined) });
    show("/a/22/reviews", services);
    expect(noList.body.total).toBeNull();
    expect(await within(await list()).findByText(tr["pulls.unread"])).toBeInTheDocument();
    expect(await stage()).toHaveTextContent(tr["stage.unread"]);
    expect((await stage()).querySelector(".chart")).toBeNull();
    const tabs = within(screen.getByRole("navigation", { name: tr["pulls.tabs"] }));
    expect(tabs.getAllByRole("link").map((one) => one.textContent)).toEqual(TABS.map((one) => tr[`pulls.tab.${one}`]));
    expect(within(await list()).queryByText(tr["pulls.empty"].replace("{days}", "30"))).toBeNull();
  });

  it("says a read that failed as a failure, each on its own", async () => {
    const broken = new Response(JSON.stringify({ type: "about:blank", title: "boom", status: 500 }),
                                { status: 500, headers: { "content-type": "application/problem+json" } });
    const { services } = world({ reply: (one) => (one.path.includes("/pulls/summary") ? broken.clone() : undefined) });
    show("/a/21/reviews", services);
    expect(await screen.findByRole("alert")).toHaveTextContent(tr["load.failed"]);
    expect(await shown()).toEqual(names(whole.body.items));
    expect(screen.queryByRole("region", { name: tr["pulls.label"] })).toBeNull();
  });

  it("is in the menu, and the menu says which screen is open", async () => {
    const { services } = world();
    show("/a/21/reviews", services);
    const menu = within(await screen.findByRole("navigation", { name: tr["frame.nav"] }));
    expect(menu.getByRole("link", { name: tr["nav.reviews"] })).toHaveAttribute("aria-current", "page");
    expect(menu.getByRole("link", { name: tr["nav.home"] })).not.toHaveAttribute("aria-current");
    await userEvent.click(menu.getByRole("link", { name: tr["nav.home"] }));
    expect(await screen.findByRole("heading", { level: 1, name: tr["home.title"] })).toBeInTheDocument();
    expect(menu.getByRole("link", { name: tr["nav.reviews"] })).not.toHaveAttribute("aria-current");
  });

  it("is where the home page's count of reviews leads, over the period the home page was read over", async () => {
    const { services, asked } = world();
    show("/a/21/home?days=7", services);
    const recent = within(await screen.findByRole("region", { name: tr["recent.title"] }));
    const more = await recent.findByRole("link", { name: /7 günde \d+ inceleme/ });
    expect(more).toHaveAttribute("href", "/a/21/reviews?days=7");
    await userEvent.click(more);
    expect(await screen.findByRole("heading", { level: 1, name: tr["reviews.title"] })).toBeInTheDocument();
    await waitFor(() => expect(last(asked, "list").get("days")).toBe("7"));
  });

  it("reads the address as what it offers and nothing wider", () => {
    expect(TABS.map((one) => tabOf(one))).toEqual([...TABS]);
    expect([tabOf(null), tabOf("merged"), tabOf("")]).toEqual(["all", "all", "all"]);
    expect([pageOf("3"), pageOf(null), pageOf("0"), pageOf("-2"), pageOf("1.5"), pageOf("x")]).toEqual([3, 1, 1, 1, 1, 1]);
    const now = new URLSearchParams("days=7&repo=acme%2Fweb&page=3");
    expect(addressed(now, { tab: "open" })).toBe("?days=7&repo=acme%2Fweb&tab=open");
    expect(addressed(now, { page: "4" })).toBe("?days=7&repo=acme%2Fweb&page=4");
    expect(addressed(now, { repo: "" })).toBe("?days=7");
    expect(addressed(new URLSearchParams("tab=open"), { tab: "" })).toBe("");
    expect(BASE).toBe("/api/v1");
  });
});
