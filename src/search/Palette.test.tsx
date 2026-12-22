import { act, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FindingItem, PullItem, TimelineItem } from "../api/types";
import { askedAt } from "../ask/asks";
import { endOf, placeOf } from "../findings/FindingRows";
import { dayOf } from "../i18n/numbers";
import { tr } from "../i18n/tr";
import { refOf } from "../repolog/ChangeRows";
import { shortName } from "../reviews/PullRows";
import { show, world } from "../test/console";
import talks from "../test/fixtures/ask_conversations.json";
import talksCut from "../test/fixtures/ask_conversations_limit_3.json";
import talksNotAllowed from "../test/fixtures/ask_conversations_not_allowed.json";
import changesAll from "../test/fixtures/diary_timeline_30_all.json";
import changesFound from "../test/fixtures/diary_timeline_30_q.json";
import changesUnreadable from "../test/fixtures/diary_timeline_unreadable.json";
import sentences from "../test/fixtures/finding_sentences.json";
import findingsNone from "../test/fixtures/findings_30_none.json";
import findingsFound from "../test/fixtures/findings_30_q.json";
import findingsUnreadable from "../test/fixtures/findings_unreadable.json";
import titles from "../test/fixtures/pull_titles.json";
import pullsNone from "../test/fixtures/pulls_30_none.json";
import pullsFound from "../test/fixtures/pulls_30_q.json";
import type { Asked, Recorded } from "../test/server";
import { holds, SEARCH_DAYS, SEARCH_HITS, SEARCH_LEAST, useSettled } from "./search";

const say = (key: keyof typeof tr, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((words, [name, value]) => words.replace(`{${name}}`, String(value)), tr[key] as string);
const finding = findingsFound.body.items[0] as unknown as FindingItem;
const pulls = pullsFound.body.items as unknown as PullItem[];
const change = changesFound.body.list.items[0] as unknown as TimelineItem;
const noChanges: Recorded = { ...changesFound, body: { ...changesFound.body, list: { ...changesFound.body.list, items: [], total: 0 } } };
/** The three reads of a search, by the list each asks. */
const searches = (all: Asked[]) => all.filter((one) => one.path.includes("&q=") && one.path.includes(`page_size=${SEARCH_HITS}`));
/**
 * A world whose three lists answer a search with what is given. THE RECORDED ANSWERS ARE EACH A SEARCH OF ITS OWN LIST
 * FOR ITS OWN WORDS (`pay`, `#15`, `reviewed`); here they are served for whatever is typed, so one word finds something in
 * each group. The palette reads their rows and nothing of what was asked for.
 */
function searching(found: { findings?: Recorded | Response; pulls?: Recorded; changes?: Recorded; talks?: Recorded; sentences?: Recorded } = {}) {
  return world({
    reply: (one) => {
      if (one.method !== "GET") return undefined;
      if (one.path.endsWith("/21/conversations") && found.talks !== undefined) return found.talks;
      if (one.path.includes("/github/finding-sentences?") && found.sentences !== undefined) return found.sentences;
      if (!one.path.includes("&q=") || !one.path.includes(`page_size=${SEARCH_HITS}`)) return undefined;
      if (one.path.includes("/findings?")) return found.findings ?? findingsFound;
      if (one.path.includes("/pulls?")) return found.pulls ?? pullsFound;
      return found.changes ?? changesFound;
    },
  });
}
const openIt = async () => {
  await userEvent.click(await screen.findByRole("button", { name: new RegExp(`^${tr["search.open"]}`) }));
  return screen.getByRole("dialog", { name: tr["search.label"] });
};
const box = () => screen.getByRole("combobox", { name: tr["search.label"] });
/** The palette's own lines: the screen behind it has pickers with options of their own. */
const options = () => within(screen.getByRole("dialog")).queryAllByRole("option");
const marked = () => options().filter((one) => one.getAttribute("aria-selected") === "true").map((one) => one.querySelector(".hit-main")?.textContent);

afterEach(() => { vi.useRealTimers(); });

describe("the search", () => {
  it("opens from the menu and with the shortcut, and closes with Escape, the shortcut, or a press outside", async () => {
    const { services, asked } = world();
    show("/a/21/reviews", services);
    const dialog = await openIt();
    expect(box()).toHaveFocus();
    expect(dialog).toHaveTextContent(say("search.short", { n: SEARCH_LEAST }));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: new RegExp(`^${tr["search.open"]}`) })).toHaveFocus();
    await userEvent.keyboard("{Meta>}k{/Meta}");
    expect(screen.getByRole("dialog", { name: tr["search.label"] })).toBeInTheDocument();
    await userEvent.keyboard("{Control>}K{/Control}");
    expect(screen.queryByRole("dialog")).toBeNull();
    await userEvent.keyboard("{Control>}k{/Control}");
    await userEvent.click(document.querySelector(".palette-back") as HTMLElement);
    expect(screen.queryByRole("dialog")).toBeNull();
    // a press inside it does not close it, and a plain k is a letter
    await userEvent.keyboard("k");
    expect(screen.queryByRole("dialog")).toBeNull();
    await openIt();
    await userEvent.click(screen.getByRole("dialog"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(searches(asked)).toEqual([]);
  });

  it("asks nothing for fewer letters than a search takes, and then the three lists for the words typed", async () => {
    const { services, asked } = searching();
    show("/a/21/reviews", services);
    await openIt();
    await userEvent.type(box(), " d ");
    expect(searches(asked)).toEqual([]);
    expect(options()).toEqual([]);
    await userEvent.clear(box());
    await userEvent.type(box(), "deploy");
    await waitFor(() => expect(screen.getAllByRole("group")).toHaveLength(4));
    const last = searches(asked).slice(-3).map((one) => one.path.replace("/api/v1/installations/21/", "")).sort();
    expect(last).toEqual([
      `diary/timeline?days=${SEARCH_DAYS}&q=deploy&all=true&page=1&page_size=${SEARCH_HITS}`,
      `findings?days=${SEARCH_DAYS}&q=deploy&page=1&page_size=${SEARCH_HITS}`,
      `pulls?days=${SEARCH_DAYS}&q=deploy&page=1&page_size=${SEARCH_HITS}`,
    ]);
    expect(searches(asked).every((one) => /[?&]q=(de|dep|depl|deplo|deploy)&/.test(one.path))).toBe(true);
  });

  it("groups what it finds by what it is, each line saying what the screens say of it", async () => {
    const { services } = searching();
    show("/a/21/reviews", services);
    const dialog = await openIt();
    await userEvent.type(box(), "deploy");
    await waitFor(() => expect(screen.getAllByRole("group")).toHaveLength(4));
    const group = (name: keyof typeof tr) => within(within(dialog).getByRole("group", { name: tr[name] })).getAllByRole("option");
    // the first line hands the words to the question box, and is marked
    expect(options()[0]).toHaveTextContent(say("search.ask", { q: "deploy" }));
    expect(marked()).toEqual([say("search.ask", { q: "deploy" })]);
    // a finding: no sentence was read for it, so it stands on its place, and says its class and how it ended. This one
    // is critical and merged as it was, which is one phrase that holds both, said once
    const [found] = group("search.group.findings") as [HTMLElement];
    expect(found.querySelector(".hit-main")).toHaveTextContent(placeOf(finding));
    expect([finding.severity, finding.outcome]).toEqual(["blocking", "unchanged"]);
    expect(found.querySelector(".hit-sub")?.textContent).toBe(tr["findings.end.critical"]);
    expect(tr["findings.end.critical"]).toContain(tr["class.blocking"]);
    expect(found.querySelector(".hit-right")).toHaveTextContent(shortName(finding));
    // pull requests GitHub gave no title for: each stands on its whole name, said once; what was found and how it ended
    const rows = group("search.group.pulls");
    expect(rows).toHaveLength(pulls.length);
    for (const [index, pull] of pulls.entries()) {
      const name = `${pull.repository.full_name}#${pull.pr}`;
      expect(titles.body.items.some((item) => `${item.repository}#${item.pr}` === name)).toBe(false);
      expect(rows[index]?.querySelector(".hit-main")?.textContent).toBe(name);
      expect(rows[index]?.querySelector(".hit-sub")?.textContent)
        .toBe(`${say("search.pull.found", { n: pull.findings?.total ?? -1 })}, ${tr[`pulls.end.${pull.ending}`]}`);
      expect(rows[index]?.querySelector(".hit-right")).toBeNull();
    }
    expect(new Set(pulls.map((pull) => pull.ending)).size).toBe(pulls.length);
    // a change: its headline, its kind of work, who and when
    const [changed] = group("search.group.changes") as [HTMLElement];
    expect(changed.querySelector(".hit-main")).toHaveTextContent(change.headline);
    expect(changed.querySelector(".hit-sub")?.textContent)
      .toBe(`${tr[`repolog.kind.${change.kind}`]}, ${change.author}, ${dayOf(change.at.slice(0, 10))}`);
    expect(changed.querySelector(".hit-right")).toHaveTextContent(refOf(change));
    // the person's own conversations whose first question holds the words, the one asked in last first, a few of them
    const mine = talks.body.items.filter((item) => item.first_question.toLowerCase().includes("deploy"));
    expect(mine.length).toBeGreaterThan(SEARCH_HITS);
    const spoken = group("search.group.talks");
    expect(spoken.map((one) => one.querySelector(".hit-main")?.textContent)).toEqual(mine.slice(0, SEARCH_HITS).map((item) => item.first_question));
    expect(spoken[0]?.querySelector(".hit-sub")?.textContent)
      .toBe(`${mine[0]?.repository.full_name}, ${askedAt(mine[0]?.last_asked_at ?? "", dayOf)}`);
    expect(dialog).not.toHaveTextContent(tr["search.unread"]);
    expect(dialog).not.toHaveTextContent(say("search.none", { q: "deploy" }));
  });

  it("draws a few of each kind, however many an answer holds", async () => {
    const { services } = searching({ changes: changesAll });
    show("/a/21/reviews", services);
    const dialog = await openIt();
    await userEvent.type(box(), "deploy");
    await waitFor(() => expect(screen.getAllByRole("group")).toHaveLength(4));
    expect(changesAll.body.list.items.length).toBeGreaterThan(SEARCH_HITS);
    const drawn = within(within(dialog).getByRole("group", { name: tr["search.group.changes"] })).getAllByRole("option");
    expect(drawn.map((one) => one.querySelector(".hit-main")?.textContent))
      .toEqual(changesAll.body.list.items.slice(0, SEARCH_HITS).map((item) => item.headline));
  });

  it("names a pull request by the title GitHub gave, with its short name beside it", async () => {
    // THE RECORDED TITLES, ONE OF THEM SAID OF A PULL REQUEST THE SEARCH FOUND: the recording holds titles of six others
    const [first, other] = pulls as [PullItem, PullItem];
    const given = { ...titles, body: { ...titles.body, items: [{ ...titles.body.items[0], repository: first.repository.full_name, pr: first.pr }] } };
    const { services } = world({
      reply: (one) => (one.path.includes("/github/pull-titles?") ? given
        : one.path.includes("/pulls?") && one.path.includes("&q=") ? pullsFound : undefined),
    });
    show("/a/21/reviews", services);
    await openIt();
    await userEvent.type(box(), "#15");
    const line = (await within(screen.getByRole("dialog")).findByText(titles.body.items[0]?.title ?? "")).closest("li") as HTMLElement;
    expect(line.querySelector(".hit-right")).toHaveTextContent(shortName(first));
    const untitled = within(screen.getByRole("dialog")).getByText(`${other.repository.full_name}#${other.pr}`).closest("li") as HTMLElement;
    expect(untitled.querySelector(".hit-right")).toBeNull();
  });

  it("names a finding by the sentence diffox wrote where one was read, and its place under it", async () => {
    // THE RECORDED SENTENCES, SAID OF THE FINDING THE SEARCH FOUND: the recording holds sentences of four other findings
    const said = { ...sentences, body: { ...sentences.body, items: [{ ...sentences.body.items[0], finding_ref: finding.finding_ref }] } };
    const { services } = searching({ sentences: said });
    show("/a/21/reviews", services);
    await openIt();
    await userEvent.type(box(), "pay");
    const main = await screen.findByText(sentences.body.items[0]?.sentence ?? "");
    const line = main.closest("li") as HTMLElement;
    expect(line.querySelector(".hit-sub")?.textContent).toBe(`${placeOf(finding)}, ${endOf(finding).words}`);
  });

  it("says a finding's class and how it ended where the ending does not name the class itself", async () => {
    const fixed = { ...finding, severity: "blocking", outcome: "changed" } as FindingItem;
    const advice = { ...finding, finding_ref: `${finding.finding_ref}-2`, severity: "suggestion", outcome: "unchanged" } as FindingItem;
    const two: Recorded = { ...findingsFound, body: { ...findingsFound.body, items: [fixed, advice], total: 2 } };
    const { services } = searching({ findings: two });
    show("/a/21/reviews", services);
    const dialog = await openIt();
    await userEvent.type(box(), "pay");
    await waitFor(() => expect(within(dialog).getByRole("group", { name: tr["search.group.findings"] })).toBeInTheDocument());
    const lines = within(within(dialog).getByRole("group", { name: tr["search.group.findings"] })).getAllByRole("option");
    expect(lines.map((line) => line.querySelector(".hit-sub")?.textContent)).toEqual([
      `${tr["class.blocking"]}, ${tr["pulls.end.fixed"]}`, `${tr["class.suggestion"]}, ${tr["pulls.end.unchanged"]}`]);
  });

  it("moves through the lines with the arrows, round and round, and Enter opens the one marked", async () => {
    const { services, asked } = searching();
    show("/a/21/reviews", services);
    await openIt();
    await userEvent.type(box(), "deploy");
    await waitFor(() => expect(screen.getAllByRole("group")).toHaveLength(4));
    const all = options().map((one) => one.querySelector(".hit-main")?.textContent);
    expect(all).toHaveLength(1 + 1 + pulls.length + 1 + SEARCH_HITS);
    await userEvent.keyboard("{ArrowUp}");
    expect(marked()).toEqual([all.at(-1)]);
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    expect(marked()).toEqual([all[1]]);
    expect(box()).toHaveAttribute("aria-activedescendant", options()[1]?.id);
    // another letter is another search: the mark goes back to its first line
    await userEvent.keyboard("{ArrowDown}");
    expect(marked()).toEqual([all[2]]);
    await userEvent.type(box(), "s");
    await waitFor(() => expect(marked()).toEqual([say("search.ask", { q: "deploys" })]));
    await userEvent.keyboard("{Backspace}{ArrowDown}");
    await waitFor(() => expect(marked()).toEqual([all[1]]));
    // the finding's line: the findings screen, narrowed by the words
    await userEvent.keyboard("{Enter}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await screen.findByRole("heading", { level: 1, name: tr["findings.title"] })).toBeInTheDocument();
    await waitFor(() => expect(asked.some((one) => one.path.includes(`/findings?days=${SEARCH_DAYS}`) && one.path.includes("q=deploy") && one.path.includes("page_size=10"))).toBe(true));
  });

  it("opens the findings screen on the finding its line names, with that finding open", async () => {
    // `pay` is the search the findings were recorded for, so the screen that opens lists the finding the palette named
    const { services } = searching();
    show("/a/21/reviews", services);
    await openIt();
    await userEvent.type(box(), "pay");
    await userEvent.click(await within(screen.getByRole("dialog")).findByText(placeOf(finding)));
    expect(await screen.findByRole("heading", { level: 1, name: tr["findings.title"] })).toBeInTheDocument();
    const rows = await screen.findAllByRole("button", { expanded: true });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveAttribute("aria-controls", `finding-${finding.finding_ref}`);
  });

  it("opens a pull request's review, a change's log and a conversation from their lines", async () => {
    const { services, asked } = searching();
    show("/a/21/reviews", services);
    const pick = async (name: string) => {
      await openIt();
      await userEvent.type(box(), "deploy");
      await waitFor(() => expect(screen.getAllByRole("group")).toHaveLength(4));
      await userEvent.click(within(screen.getByRole("dialog")).getByText(name));
      expect(screen.queryByRole("dialog")).toBeNull();
    };
    const first = pulls[1] as PullItem;
    await pick(`${first.repository.full_name}#${first.pr}`);
    await waitFor(() => expect(asked.some((one) => one.path.endsWith(`/reviews/${first.review_id}`))).toBe(true));
    await pick(change.headline);
    expect(await screen.findByRole("heading", { level: 1, name: tr["repolog.title"] })).toBeInTheDocument();
    await waitFor(() => expect(asked.some((one) => one.path.includes(`/diary/timeline?days=${SEARCH_DAYS}&q=deploy`) && one.path.includes("page_size=25"))).toBe(true));
    const talk = talks.body.items.find((item) => item.first_question.includes("deploy"));
    await pick(talk?.first_question ?? "");
    await waitFor(() => expect(asked.some((one) => one.path.endsWith(`/conversations/${talk?.conversation_id}`))).toBe(true));
  });

  it("hands the words to the question box, which holds them and asks nothing", async () => {
    const { services, asked } = searching();
    show("/a/21/reviews", services);
    await openIt();
    await userEvent.type(box(), "why deploy?");
    await waitFor(() => expect(options()[0]).toHaveTextContent(say("search.ask", { q: "why deploy?" })));
    await userEvent.keyboard("{Enter}");
    expect(await screen.findByRole("heading", { level: 1, name: tr["ask.title"] })).toBeInTheDocument();
    expect(await screen.findByRole("textbox", { name: tr["ask.box.label"] })).toHaveValue("why deploy?");
    expect(asked.filter((one) => one.method !== "GET")).toEqual([]);
  });

  it("offers no line to the question box where the person can ask nothing", async () => {
    const { services } = searching({ talks: talksNotAllowed });
    show("/a/21/reviews", services);
    await openIt();
    await userEvent.type(box(), "deploy");
    await waitFor(() => expect(screen.getAllByRole("group").length).toBeGreaterThanOrEqual(3));
    expect(talksNotAllowed.body.ask).toBeNull();
    expect(screen.getByRole("dialog")).not.toHaveTextContent(say("search.ask", { q: "deploy" }));
    expect(options()[0]?.querySelector(".hit-main")).toHaveTextContent(placeOf(finding));
  });

  it("says nothing was found only when every list was read and held nothing", async () => {
    const none = searching({ findings: findingsNone, pulls: pullsNone, changes: noChanges });
    const first = show("/a/21/reviews", none.services);
    await openIt();
    await userEvent.type(box(), "zzzz");
    expect(await screen.findByText(say("search.none", { q: "zzzz" }))).toBeInTheDocument();
    expect(talks.body.limited).toBe(false);
    expect(screen.getByRole("dialog")).not.toHaveTextContent(say("search.talks.cut", { n: talks.body.items.length }));
    expect(options().map((one) => one.querySelector(".hit-main")?.textContent)).toEqual([say("search.ask", { q: "zzzz" })]);
    expect(screen.queryAllByRole("group")).toEqual([]);
    first.unmount();
    // one list GitHub would not give: what the others found is drawn, and the palette says some was not read
    const cut = searching({ findings: findingsUnreadable, pulls: pullsNone, changes: noChanges });
    const second = show("/a/21/reviews", cut.services);
    await openIt();
    await userEvent.type(box(), "zzzz");
    expect(await screen.findByText(tr["search.unread"])).toBeInTheDocument();
    expect(screen.queryByText(say("search.none", { q: "zzzz" }))).toBeNull();
    second.unmount();
    const silent = searching({ findings: findingsNone, pulls: pullsNone, changes: changesUnreadable });
    const third = show("/a/21/reviews", silent.services);
    await openIt();
    await userEvent.type(box(), "zzzz");
    expect(await screen.findByText(tr["search.unread"])).toBeInTheDocument();
    third.unmount();
    // the person's conversations were cut by the server: what was searched is the newest of them, and that is what is said
    expect(talksCut.body.limited).toBe(true);
    const fewer = searching({ findings: findingsNone, pulls: pullsNone, changes: noChanges, talks: talksCut });
    const fourth = show("/a/21/reviews", fewer.services);
    await openIt();
    await userEvent.type(box(), "zzzz");
    expect(await screen.findByText(say("search.talks.cut", { n: talksCut.body.items.length }))).toBeInTheDocument();
    expect(screen.queryByText(say("search.none", { q: "zzzz" }))).toBeNull();
    fourth.unmount();
    // and a read that failed outright is not a list of none either
    const failed = searching({ findings: new Response("{}", { status: 500, headers: { "content-type": "application/json" } }), pulls: pullsNone, changes: noChanges });
    show("/a/21/reviews", failed.services);
    await openIt();
    await userEvent.type(box(), "zzzz");
    expect(await screen.findByText(tr["search.unread"])).toBeInTheDocument();
    expect(screen.queryByText(say("search.none", { q: "zzzz" }))).toBeNull();
  });
});

describe("what the search reads of what is typed", () => {
  it("waits for the typing to stop before it hands the words over, and not at all where no wait is asked", () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ value, wait }) => useSettled(value, wait), { initialProps: { value: "a", wait: 200 } });
    rerender({ value: "ab", wait: 200 });
    act(() => { vi.advanceTimersByTime(150); });
    rerender({ value: "abc", wait: 200 });
    act(() => { vi.advanceTimersByTime(150); });
    expect(result.current).toBe("a");
    act(() => { vi.advanceTimersByTime(60); });
    expect(result.current).toBe("abc");
    rerender({ value: "abcd", wait: 0 });
    expect(result.current).toBe("abcd");
  });

  it("finds words whatever their case, the way a reader of Turkish would", () => {
    expect(holds("İade ISI nerede?", "iade ısı")).toBe(true);
    expect(holds("Why did DEPLOY 5 fail?", "deploy")).toBe(true);
    expect(holds("ILIK", "ilik")).toBe(true);
    expect(holds("Why did deploy 5 fail?", "refund")).toBe(false);
  });
});
