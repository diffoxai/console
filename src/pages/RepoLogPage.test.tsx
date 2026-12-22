import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Timeline, TimelineDot, TimelineItem } from "../api/types";
import { dayOf, toThem } from "../i18n/numbers";
import { tr } from "../i18n/tr";
import { addressOf, refOf } from "../repolog/ChangeRows";
import { changeColumns, changesPerSquare, dayBefore, drawnChanges, type ChangeColumn } from "../repolog/days";
import { SECURITY_REPOSITORY, show, TIMELINE_KIND, TIMELINE_Q, world } from "../test/console";
import whole from "../test/fixtures/diary_timeline_30_all.json";
import second from "../test/fixtures/diary_timeline_30_all_page_2.json";
import oneRepository from "../test/fixtures/diary_timeline_30_api.json";
import fixes from "../test/fixtures/diary_timeline_30_fix.json";
import found from "../test/fixtures/diary_timeline_30_q.json";
import week from "../test/fixtures/diary_timeline_7.json";
import unreadable from "../test/fixtures/diary_timeline_unreadable.json";
import type { Recorded } from "../test/server";
import { kindOf, KINDS, PAGE_SIZE, ruleOf, RULES } from "./RepoLogPage";

const say = (key: keyof typeof tr, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((words, [name, value]) => words.replace(`{${name}}`, String(value)), tr[key] as string);
/** A recorded log's columns as the chart draws them, and how many changes a square of them stands for. */
const columnsOf = (body: unknown) => {
  const one = body as Timeline;
  return changeColumns(one.dots ?? [], one.window?.to ?? "", one.window?.days ?? 0, one.history?.since?.slice(0, 10) ?? null);
};
const eachOf = (body: unknown) => changesPerSquare(columnsOf(body));
const drawnOf = (body: unknown) => drawnChanges(columnsOf(body), eachOf(body));
const sumOf = (cols: ChangeColumn[], count: (col: ChangeColumn) => number) => cols.reduce((n, col) => n + count(col), 0);
const stage = () => screen.findByRole("region", { name: tr["repolog.label"] });
const list = () => screen.findByRole("region", { name: tr["repolog.list"] });
const dots = whole.body.dots as TimelineDot[];
const items = (body: unknown) => (body as Timeline).list?.items ?? [];
/** The changes' own rows: the list's head is drawn as a row too, and is no link. */
const changeRows = async () => [...(await list()).querySelectorAll<HTMLElement>("a.change-row")];
const shown = async () => (await changeRows()).map((row) => row.querySelector(".change-cols .mono")?.textContent);
const cells = (row: HTMLElement) => [...row.querySelectorAll(".change-cols > span")].map((one) => one.textContent);
const refs = (all: TimelineItem[]) => all.map(refOf);
const reads = (all: { path: string }[]) => all.map((one) => one.path).filter((path) => path.includes("/diary/timeline"));
const last = (all: { path: string }[]) => new URLSearchParams(reads(all).at(-1)?.split("?")[1] ?? "");
const marked = dots.filter((one) => (one.attention ?? []).length > 0).length;

describe("the repository log", () => {
  it("draws how many changes the period holds, the releases, and how many want a look and why", async () => {
    const { services } = world();
    show("/a/21/log", services);
    const region = await stage();
    expect(region.querySelector(".stage-figure")).toHaveTextContent(String(dots.length));
    const from = dayBefore(whole.body.window.to, 30);
    const releases = whole.body.releases.filter((one) => one.day >= from).length;
    expect(releases).toBeGreaterThan(0);
    expect(whole.body.releases.length).toBeGreaterThan(releases);
    expect(region).toHaveTextContent(say("repolog.releases", { n: releases }));
    expect(region).toHaveTextContent(say("repolog.attention", { n: toThem(marked) }));
    // its busiest day outgrows the chart's room: a square stands for more than one change, and the stage says how many
    expect(eachOf(whole.body)).toBeGreaterThan(1);
    expect(region).toHaveTextContent(say("repolog.note.each", { n: eachOf(whole.body) }));
    const key = region.querySelector(".stage-key");
    expect(key).toHaveTextContent(say("repolog.key.plain", { n: dots.length - marked }));
    expect(key).toHaveTextContent(`${say("repolog.key.attention", { n: marked })}: ${say("repolog.key.rules", { n: `${marked}’si` })}`);
    expect(marked).toBe(42);
    expect(key).not.toHaveTextContent("kritik bulguyla");
    // the diary began before the period: nothing is said about when
    expect(whole.body.history.since.slice(0, 10) < from).toBe(true);
    expect(region).not.toHaveTextContent("gününden beri");
    expect(screen.getByText(`${dayOf(from)} – ${dayOf(whole.body.window.to)}, acme, 2 depo`)).toBeInTheDocument();
  });

  it("draws a square a change, the ones that want a look in orange, and a tick a day the diary holds", async () => {
    const { services } = world();
    show("/a/21/log", services);
    const region = await stage();
    const drawn = drawnOf(whole.body);
    expect(region.querySelectorAll(".chart .sq")).toHaveLength(sumOf(drawn, (col) => col.marks.attention + col.marks.plain));
    expect(region.querySelectorAll(".chart .sq.critical")).toHaveLength(sumOf(drawn, (col) => col.marks.attention));
    expect(region.querySelectorAll(".chart .sq").length).toBeLessThan(dots.length);
    expect(region.querySelectorAll(".chart .tick")).toHaveLength(31);
    expect(region.querySelectorAll(".chart .tick[data-off-record]")).toHaveLength(0);
    expect(within(region).getByRole("img")).toHaveAccessibleName(say("repolog.chart.label", { plain: dots.length - marked, attention: marked }));
  });

  it("says from when the diary holds changes where that is inside the period, and draws no tick before it", async () => {
    const young: Recorded = { ...whole, body: { ...whole.body, history: { ...whole.body.history, since: "2026-11-26T09:00:00Z" }, dots: dots.filter((one) => one.day >= "2026-11-26") } };
    const { services } = world({ reply: (one) => (one.path.includes("/diary/timeline") ? young : undefined) });
    show("/a/21/log", services);
    const region = await stage();
    expect(region).toHaveTextContent(say("repolog.since", { date: "26 Kas" }));
    expect(region.querySelectorAll(".chart .tick[data-off-record]")).toHaveLength(20);
    const reading: Recorded = { ...whole, body: { ...whole.body, history: { ...whole.body.history, since: null, reading: true } } };
    const still = world({ reply: (one) => (one.path.includes("/diary/timeline") ? reading : undefined) });
    const drawn = show("/a/21/log", still.services);
    expect(await within(drawn.container).findByText(tr["repolog.reading"])).toBeInTheDocument();
  });

  it("counts the changes a critical finding merged with apart from the ones a rule marked", async () => {
    const [first, next, ...rest] = dots;
    const grave = [{ ...first, attention: ["critical"] }, { ...next, attention: ["agent", "critical"] }, ...rest.map((one) => ({ ...one, attention: [] }))];
    const critical: Recorded = { ...whole, body: { ...whole.body, dots: grave } };
    const { services } = world({ reply: (one) => (one.path.includes("/diary/timeline") ? critical : undefined) });
    show("/a/21/log", services);
    expect((await stage()).querySelector(".stage-key")).toHaveTextContent(
      `${say("repolog.key.attention", { n: 2 })}: ${say("repolog.key.rules", { n: "1’i" })}, ${say("repolog.key.critical", { n: "2’si" })}`);
  });

  it("lists the changes day by day, newest first, each with what it is, who made it and how large it is", async () => {
    const { services, asked } = world();
    show("/a/21/log", services);
    const all = items(whole.body);
    expect(await shown()).toEqual(refs(all));
    expect(all).toHaveLength(PAGE_SIZE);
    const days = within(await list()).getAllByRole("region");
    expect(days[0]).toHaveAccessibleName(dayOf(all[0]?.at.slice(0, 10) ?? ""));
    expect(new Set(all.map((one) => one.at.slice(0, 10))).size).toBe(days.length);
    const first = within(days[0] as HTMLElement).getAllByRole("link")[0] as HTMLElement;
    const reviewed = all[0] as TimelineItem;
    expect(first.querySelector(".row-title")).toHaveTextContent(reviewed.headline);
    expect(first).toHaveAttribute("href", addressOf(reviewed));
    expect(first).toHaveAttribute("target", "_blank");
    // WHAT IT IS, WHO MADE IT AND HOW LARGE IT IS, EACH IN A COLUMN OF ITS OWN under a head that names it once for
    // the whole list; what a review found stays under the headline, since most rows have nothing there
    expect([reviewed.additions, reviewed.deletions, reviewed.files_changed, reviewed.review?.finding_count]).toEqual([3, 1, 1, 2]);
    expect(cells(first)).toEqual([refOf(reviewed), reviewed.author, say("repolog.size", { add: 3, del: 1 }), "1", tr["repolog.kind.feat"]]);
    expect(first.querySelector(".row-sub")?.textContent).toBe(say("repolog.findings", { n: 2 }));
    const heads = [...(await list()).querySelectorAll(".change-head")];
    expect(heads).toHaveLength(1);
    expect(heads[0]).toHaveAttribute("aria-hidden", "true");
    expect([heads[0]?.querySelector(":scope > span:not(.change-cols)")?.textContent, ...cells(heads[0] as HTMLElement)]).toEqual([
      tr["repolog.col.change"], tr["repolog.col.ref"], tr["repolog.col.who"], tr["repolog.col.size"], tr["repolog.col.files"], tr["repolog.col.kind"]]);
    // every row has the head's five cells, so a column is the same thing all the way down
    expect((await changeRows()).map((row) => cells(row).length)).toEqual(all.map(() => 5));
    // read aloud or copied, a row is its parts with a space between them, and not one run of letters
    expect(first.textContent).toBe(
      `${reviewed.headline}${say("repolog.findings", { n: 2 })} ${cells(first).join(" ")} ${tr["menu.newTab"]}`);
    expect(last(asked).toString()).toBe(`days=30&all=true&page=1&page_size=${PAGE_SIZE}`);
  });

  it("says the rules a change tripped on its row, and marks it; a change that tripped none wears no orange", async () => {
    const { services } = world();
    show("/a/21/log", services);
    const all = items(whole.body);
    const tripped = all.find((one) => (dots.find((dot) => dot.sha === one.sha)?.attention ?? []).includes("agent")) as TimelineItem;
    const quiet = all.find((one) => (dots.find((dot) => dot.sha === one.sha)?.attention ?? ["x"]).length === 0) as TimelineItem;
    const rowOf = async (item: TimelineItem) => (await list()).querySelector(`a[href="${addressOf(item)}"]`) as HTMLElement;
    expect((await rowOf(tripped)).querySelector(".change-rules")).toHaveTextContent(tr["repolog.rule.agent"]);
    expect((await rowOf(tripped)).querySelector(".mark")).toHaveClass("critical");
    expect((await rowOf(quiet)).querySelector(".change-rules")).toBeNull();
    expect((await rowOf(quiet)).querySelector(".mark")).toHaveClass("plain");
  });

  it("says nothing about findings for a change a review found none in, or whose count is not known", async () => {
    const [reviewed, ...rest] = items(whole.body);
    const none = { ...reviewed, sha: "a".repeat(40), review: { review_id: "r-0", finding_count: 0 } };
    const unknown = { ...reviewed, sha: "b".repeat(40), review: { review_id: "r-n", finding_count: null } };
    const quiet: Recorded = { ...whole, body: { ...whole.body, list: { ...whole.body.list, items: [none, unknown, reviewed, ...rest] } } };
    const { services } = world({ reply: (one) => (one.path.includes("/diary/timeline") ? quiet : undefined) });
    show("/a/21/log", services);
    await waitFor(async () => expect((await changeRows()).length).toBeGreaterThan(2));
    const rows = await changeRows();
    expect(rows[0]).not.toHaveTextContent("bulgu");
    expect(rows[1]).not.toHaveTextContent("bulgu");
    // with no rule tripped either, there is no line under the headline at all
    expect([rows[0]?.querySelector(".row-sub"), rows[1]?.querySelector(".row-sub")]).toEqual([null, null]);
    expect(rows[2]?.querySelector(".row-sub")?.textContent).toBe(say("repolog.findings", { n: 2 }));
  });

  it("says the rules a change tripped and what a review found in it in one line, and leaves a size nobody measured empty", async () => {
    const all = items(whole.body);
    const two = all.find((one) => (dots.find((dot) => dot.sha === one.sha)?.attention ?? []).length === 2) as TimelineItem;
    const one = all.find((item) => (dots.find((dot) => dot.sha === item.sha)?.attention ?? []).length === 1) as TimelineItem;
    expect([dots.find((dot) => dot.sha === two.sha)?.attention, two.review, one.review]).toEqual([["agent", "schema"], null, null]);
    const found = { ...two, review: { review_id: "r-3", finding_count: 3 } };
    const unmeasured = { ...one, additions: null, deletions: null, files_changed: null };
    const crafted: Recorded = { ...whole, body: { ...whole.body, list: { ...whole.body.list, items: [found, unmeasured] } } };
    const { services } = world({ reply: (asked_) => (asked_.path.includes("/diary/timeline") ? crafted : undefined) });
    show("/a/21/log", services);
    await waitFor(async () => expect(await changeRows()).toHaveLength(2));
    const [first, second_] = await changeRows() as [HTMLElement, HTMLElement];
    expect(first.querySelector(".row-sub")?.textContent)
      .toBe(`${tr["repolog.rule.agent"]}, ${tr["repolog.rule.schema"]}, ${say("repolog.findings", { n: 3 })}`);
    expect(second_.querySelector(".row-sub")?.textContent).toBe(tr[`repolog.rule.${(dots.find((dot) => dot.sha === one.sha)?.attention ?? [])[0] as "agent"}`]);
    expect(cells(second_)).toEqual([refOf(one), one.author, "", "", tr[`repolog.kind.${one.kind}`]]);
  });

  it("says nothing about what wants a look where the server does not say which rules a change tripped", async () => {
    const silent = dots.map(({ attention: _left, ...dot }) => dot);
    const old: Recorded = { ...whole, body: { ...whole.body, dots: silent } };
    const { services } = world({ reply: (one) => (one.path.includes("/diary/timeline") ? old : undefined) });
    show("/a/21/log", services);
    const region = await stage();
    expect(region.querySelector(".stage-figure")).toHaveTextContent(String(dots.length));
    expect(region.querySelectorAll(".chart .sq")).toHaveLength(sumOf(drawnOf(old.body), (col) => col.marks.attention + col.marks.plain));
    expect(region.querySelectorAll(".chart .sq").length).toBeGreaterThan(0);
    expect(region.querySelectorAll(".chart .sq.critical")).toHaveLength(0);
    expect(region).not.toHaveTextContent("bakılmalı");
    expect(region.querySelector(".stage-key")).toHaveTextContent(say("repolog.key.plain", { n: dots.length }));
    expect((await list()).querySelectorAll(".change-rules")).toHaveLength(0);
  });

  it("names a change with no pull request by its commit, and opens the commit", () => {
    const commit = { repository: { repository_id: 1, full_name: "acme/api" }, pr: null, sha: "0123456789abcdef0123456789abcdef01234567" };
    expect(refOf(commit)).toBe("api@0123456");
    expect(addressOf(commit)).toBe("https://github.com/acme/api/commit/0123456789abcdef0123456789abcdef01234567");
    expect(refOf({ ...commit, pr: 12 })).toBe("api#12");
    expect(addressOf({ ...commit, pr: 12 })).toBe("https://github.com/acme/api/pull/12");
  });

  it("counts every kind over the whole period, and a kind narrows the list while the stage and the counts stay", async () => {
    const { services, asked } = world();
    show("/a/21/log", services);
    const tabs = within(await screen.findByRole("navigation", { name: tr["repolog.tabs"] }));
    const counted = (kind: string) => dots.filter((one) => one.kind === kind).length;
    const every = [`${tr["repolog.tab.all"]}${dots.length}`, ...KINDS.map((one) => `${tr[`repolog.kind.${one}`]}${counted(one)}`)];
    expect(tabs.getAllByRole("link").map((one) => one.textContent)).toEqual(every);
    expect(KINDS.reduce((n, one) => n + counted(one), 0)).toBe(dots.length);
    await userEvent.click(tabs.getByRole("link", { name: new RegExp(`^${tr["repolog.kind.fix"]}`) }));
    await waitFor(async () => expect(await shown()).toEqual(refs(items(fixes.body))));
    expect([last(asked).get("kind"), last(asked).get("page")]).toEqual([TIMELINE_KIND, "1"]);
    expect(items(fixes.body).every((one) => one.kind === "fix")).toBe(true);
    expect(tabs.getAllByRole("link").map((one) => one.textContent)).toEqual(every);
    expect((await stage()).querySelector(".stage-figure")).toHaveTextContent(String(dots.length));
    expect(await list()).toHaveTextContent(say("pager.shown", { from: 1, to: PAGE_SIZE, total: fixes.body.list.total }));
  });

  it("searches when the box is sent, turns a page, and says so when nothing is found", async () => {
    const { services, asked } = world();
    show("/a/21/log", services);
    const pager = within(await within(await list()).findByRole("navigation", { name: tr["pager.label"] }));
    await userEvent.click(pager.getByRole("link", { name: tr["pager.next"] }));
    await waitFor(async () => expect(await shown()).toEqual(refs(items(second.body))));
    expect(await list()).toHaveTextContent(say("pager.shown", { from: PAGE_SIZE + 1, to: 2 * PAGE_SIZE, total: second.body.list.total }));
    await userEvent.type(await screen.findByRole("searchbox", { name: tr["repolog.search"] }), `${TIMELINE_Q}{Enter}`);
    await waitFor(async () => expect(await shown()).toEqual(refs(items(found.body))));
    expect([last(asked).get("q"), last(asked).get("page")]).toEqual([TIMELINE_Q, "1"]);
    const again = await screen.findByRole("searchbox", { name: tr["repolog.search"] });
    await userEvent.clear(again);
    await userEvent.type(again, "no-such-change{Enter}");
    expect(await within(await list()).findByText(tr["repolog.empty.filtered"])).toBeInTheDocument();
    expect((await stage()).querySelector(".stage-figure")).toHaveTextContent(String(dots.length));
  });

  it("reads one repository when one is chosen, the stage and the list alike, and keeps it across a period", async () => {
    const { services, asked } = world();
    show("/a/21/log", services);
    const picker = await screen.findByRole("combobox", { name: tr["repo.label"] });
    await waitFor(() => expect(within(picker).getAllByRole("option").map((one) => one.textContent))
      .toEqual([tr["repo.all"], ...whole.body.repositories_offered]));
    await userEvent.selectOptions(picker, SECURITY_REPOSITORY);
    await waitFor(async () => expect((await stage()).querySelector(".stage-figure")).toHaveTextContent(String(oneRepository.body.dots.length)));
    expect(reads(asked).slice(-1).every((path) => new URLSearchParams(path.split("?")[1]).get("repository") === SECURITY_REPOSITORY)).toBe(true);
    expect(oneRepository.body.dots.length).toBeLessThan(dots.length);
    await userEvent.click(within(screen.getByRole("navigation", { name: tr["period.label"] })).getByRole("link", { name: say("period.days", { n: 7 }) }));
    await waitFor(() => expect([last(asked).get("days"), last(asked).get("repository")]).toEqual(["7", SECURITY_REPOSITORY]));
    expect(week.body.window.days).toBe(7);
  });

  it("narrows the list to the changes that tripped a rule the address names, and the chip takes the rule off", async () => {
    const { services, asked } = world();
    show("/a/21/log?rule=agent&page=2", services);
    const chip = await screen.findByRole("link", { name: say("repolog.rule.chip", { rule: tr["repolog.rule.agent"] }) });
    await waitFor(() => expect(reads(asked).some((path) => new URLSearchParams(path.split("?")[1]).get("rule") === "agent")).toBe(true));
    const ruled = reads(asked).filter((path) => new URLSearchParams(path.split("?")[1]).get("rule") === "agent");
    expect(ruled.every((path) => new URLSearchParams(path.split("?")[1]).get("page") === "2")).toBe(true);
    // the stage and the tabs still read the whole period: one read carries no rule
    expect(reads(asked).some((path) => !new URLSearchParams(path.split("?")[1]).has("rule"))).toBe(true);
    expect((await stage()).querySelector(".stage-figure")).toHaveTextContent(String(dots.length));
    await userEvent.click(chip);
    await waitFor(() => expect(screen.queryByRole("link", { name: say("repolog.rule.chip", { rule: tr["repolog.rule.agent"] }) })).toBeNull());
    expect(await shown()).toEqual(refs(items(whole.body)));
    expect([...RULES.map((one) => ruleOf(one)), ruleOf("untested"), ruleOf("hotspot"), ruleOf(null)]).toEqual([...RULES, "", "", ""]);
  });

  it("lists what the server lists for a rule, on the first page too", async () => {
    // the server's list for a rule is its own: here the recording of another list stands in for it
    const { services } = world({ reply: (one) => (one.path.includes("/diary/timeline") && one.path.includes("rule=agent") ? fixes : undefined) });
    show("/a/21/log?rule=agent", services);
    await waitFor(async () => expect(await shown()).toEqual(refs(items(fixes.body))));
    expect(refs(items(fixes.body))).not.toEqual(refs(items(whole.body)));
    expect((await stage()).querySelector(".stage-figure")).toHaveTextContent(String(dots.length));
  });

  it("says why there is nothing to draw, and draws no list", async () => {
    for (const state of ["unreadable", "no_repository"] as const) {
      const said: Recorded = { ...unreadable, body: { ...unreadable.body, state } };
      const { services } = world({ reply: (one) => (one.path.includes("/diary/timeline") ? said : undefined) });
      const drawn = show("/a/22/log", services);
      expect(await within(drawn.container).findByText(tr[`repolog.state.${state}`])).toBeInTheDocument();
      expect(within(drawn.container).queryByRole("region", { name: tr["repolog.list"] })).toBeNull();
      expect(drawn.container.querySelector(".chart")).toBeNull();
      drawn.unmount();
    }
    expect(unreadable.body.state).toBe("unreadable");
  });

  it("is in the menu, and reads the address as what it offers and nothing wider", async () => {
    const { services } = world();
    show("/a/21/log", services);
    const menu = within(await screen.findByRole("navigation", { name: tr["frame.nav"] }));
    expect(menu.getByRole("link", { name: tr["nav.repolog"] })).toHaveAttribute("aria-current", "page");
    expect([...KINDS.map((one) => kindOf(one)), kindOf("all"), kindOf("chore"), kindOf(null)]).toEqual([...KINDS, "", "", ""]);
  });
});
