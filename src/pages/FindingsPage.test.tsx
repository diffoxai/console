import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { FindingItem } from "../api/types";
import { endOf, placeOf } from "../findings/FindingRows";
import { categoryOf } from "../home/FindingBlock";
import { dayOf } from "../i18n/numbers";
import { tr } from "../i18n/tr";
import { FINDINGS_Q, PULLS_REPOSITORY, show, world } from "../test/console";
import findingLines from "../test/fixtures/finding_lines.json";
import findingSentences from "../test/fixtures/finding_sentences.json";
import whole from "../test/fixtures/findings_30.json";
import blocking from "../test/fixtures/findings_30_blocking.json";
import second from "../test/fixtures/findings_30_page_2.json";
import found from "../test/fixtures/findings_30_q.json";
import security from "../test/fixtures/findings_30_security.json";
import unchanged from "../test/fixtures/findings_30_unchanged.json";
import web from "../test/fixtures/findings_30_web.json";
import month from "../test/fixtures/findings_summary_30.json";
import webMonth from "../test/fixtures/findings_summary_30_web.json";
import noCounts from "../test/fixtures/findings_summary_unreadable.json";
import noList from "../test/fixtures/findings_unreadable.json";
import type { Recorded } from "../test/server";
import { classOf, CLASSES, outcomeOf, PAGE_SIZE } from "./FindingsPage";

const say = (key: keyof typeof tr, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((words, [name, value]) => words.replace(`{${name}}`, String(value)), tr[key] as string);
const stage = () => screen.findByRole("region", { name: tr["stage.findings"] });
const list = () => screen.findByRole("region", { name: tr["findings.list"] });
const rows = async () => within(await list()).findAllByRole("button", { expanded: false });
const items = (body: { items: unknown[] }) => body.items as FindingItem[];
const places = (all: FindingItem[]) => all.map(placeOf);
const shown = async () => [...(await list()).querySelectorAll(".finding-row .row-title")].map((one) => one.textContent);
const reads = (all: { path: string }[], of: "list" | "summary") => all.map((one) => one.path)
  .filter((path) => (of === "summary" ? path.includes("/findings/summary") : /\/findings\?.*page_size=/.test(path)));
const last = (all: { path: string }[], of: "list" | "summary") => new URLSearchParams(reads(all, of).at(-1)?.split("?")[1] ?? "");
const FIRST = items(whole.body)[0] as FindingItem;
/** The recorded sentences and lines, said of this world's first finding: the shape is the recording's. */
const SENTENCE = "The cart total is read before the discount is applied";
const sentencesFor = (ref: string): Recorded => ({ ...findingSentences, body: { ...findingSentences.body, items: [{ finding_ref: ref, sentence: SENTENCE }] } });
const linesFor = (ref: string): Recorded => {
  const recorded = findingLines.body.items[0];
  if (recorded === undefined) throw new Error("no lines were recorded");
  return { ...findingLines, body: { ...findingLines.body, items: [{ ...recorded, finding_ref: ref }] } };
};
const live = (ref: string) => (one: { path: string }) => (one.path.includes("/github/finding-sentences") ? sentencesFor(ref)
  : one.path.includes("/github/finding-lines") ? linesFor(ref) : undefined);

describe("the findings screen", () => {
  it("draws how many findings were written, of which classes, and what the team answered", async () => {
    const { services } = world();
    show("/a/21/findings", services);
    const region = await stage();
    expect(region.querySelector(".stage-figure")).toHaveTextContent(String(month.body.findings_on_prs.current));
    expect(month.body.by_class).toEqual({ blocking: 16, minor: 22, suggestion: 8 });
    expect(region).toHaveTextContent("16 kritik, 22 uyarı, 8 öneri");
    expect(month.body.positive_reaction).toEqual({ numerator: 9, denominator: 17 });
    expect(region).toHaveTextContent(say("findings.reacted", { of: 17, n: "9’u" }));
    expect(region).toHaveTextContent(say("stage.before", { days: 30, n: 0 }));
    expect(region).toHaveTextContent(tr["stage.note"]);
    expect(screen.getByText("acme, 3 depo")).toBeInTheDocument();
  });

  it("draws no count over a window before that is not on record", async () => {
    const { services } = world();
    show("/a/21/findings?days=90", services);
    const region = await stage();
    expect(region).toHaveTextContent(tr["stage.note"]);
    expect(region).not.toHaveTextContent(say("stage.before", { days: 90, n: "" }).trim());
  });

  it("draws a row a category and a square a finding, painted by what became of it, none left out", async () => {
    const { services } = world();
    show("/a/21/findings", services);
    const region = await stage();
    const bars = within(within(region).getByRole("list", { name: tr["findings.bars"] })).getAllByRole("listitem");
    expect(bars.map((one) => one.querySelector(".bar-name")?.textContent))
      .toEqual(month.body.by_category.map((one) => categoryOf(one.category)));
    expect(month.body.by_category.map((one) => one.category)).toContain("reliability");
    expect(bars.map((one) => one.querySelector(".bar-name")?.textContent)).toEqual(expect.arrayContaining(["sağlamlık", "diğer"]));
    expect(bars.map((one) => one.querySelectorAll(".mark.bar").length)).toEqual(month.body.by_category.map((one) => one.caught));
    const drawn = (kind: string) => region.querySelectorAll(`.bars .mark.${kind}`).length;
    const judged = month.body.fixed_before_merge;
    // 30 changed, 11 unchanged of which 4 blocking, 2 open, and 3 of the 46 with no outcome
    expect([drawn("fixed"), drawn("unchanged"), drawn("critical"), drawn("open"), drawn("other")]).toEqual([30, 7, 4, 2, 3]);
    expect([judged.numerator, judged.denominator - judged.numerator, month.body.critical_merged_unchanged]).toEqual([30, 11, 4]);
    const key = region.querySelector(".stage-key");
    expect(key).toHaveTextContent(say("key.fixed", { n: 30 }));
    expect(key).toHaveTextContent(say("key.same", { n: 7 }));
    expect(key).toHaveTextContent(say("key.critical", { n: 4 }));
    expect(key).toHaveTextContent(say("pulls.key.open", { n: 2 }));
    expect(key).toHaveTextContent(say("findings.key.other", { n: 3 }));
    const first = month.body.by_category[0];
    expect(bars[0]).toHaveAccessibleName(say("findings.bar", {
      name: "güvenlik", caught: first?.caught ?? -1, fixed: first?.changed ?? -1, same: (first?.unchanged ?? 0) - (first?.unchanged_blocking ?? 0),
      critical: first?.unchanged_blocking ?? -1, open: first?.open ?? -1, other: 3,
    }));
  });

  it("names the findings with no outcome in the key only when there is one", async () => {
    const { services } = world();
    show(`/a/21/findings?repo=${PULLS_REPOSITORY}`, services);
    const region = await stage();
    const left = webMonth.body.by_category.reduce((sum, one) => sum + one.caught - one.changed - one.unchanged - one.open, 0);
    expect(left).toBe(0);
    const none = say("findings.key.other", { n: 0 }).replace(/^0 /, "");
    expect(none).not.toMatch(/\d/);
    expect(region.querySelector(".stage-key")).not.toHaveTextContent(none);
    expect(region.querySelectorAll(".bars .mark.other")).toHaveLength(0);
    expect(region.querySelector(".stage-figure")).toHaveTextContent(String(webMonth.body.findings_on_prs.current));
  });

  it("says of the ones that merged unchanged what the team answered, a comment nobody has read yet on its own", async () => {
    const { services } = world();
    show("/a/21/findings", services);
    const by = month.body.unchanged_by_reaction;
    expect(by).toEqual({ unread: { count: 3, blocking: 1 }, down: { count: 2, blocking: 0 }, up: { count: 4, blocking: 2 },
                         none: { count: 2, blocking: 1 } });
    const card = await screen.findByRole("region", { name: say("unfixed.title", { n: 11 }) });
    const said = within(card).getAllByRole("listitem");
    expect(said.map((one) => one.querySelector(".row-title")?.textContent))
      .toEqual([tr["unfixed.up"], tr["unfixed.down"], tr["unfixed.none"], tr["unfixed.unread"]]);
    expect(said.map((one) => one.querySelector(".said-n")?.textContent)).toEqual(["4", "2", "2", "3"]);
    expect(said[0]).toHaveTextContent(`${tr["unfixed.up.note"]}, ${say("unfixed.critical", { n: 2 })}`);
    expect(said[1]).toHaveTextContent(tr["unfixed.down.note"]);
    expect(said[1]).not.toHaveTextContent("kritik");
    expect(said[3]).toHaveTextContent(`${tr["unfixed.unread.note"]}, ${say("unfixed.critical", { n: 1 })}`);
    const widths = said.map((one) => parseFloat((one.querySelector(".share > i") as HTMLElement).style.width));
    [4, 2, 2, 3].forEach((n, at) => expect(widths[at]).toBeCloseTo((n / 11) * 100, 2));
  });

  it("draws no row for unread comments where every one was read", async () => {
    const read: Recorded = { ...month, body: { ...month.body, unchanged_by_reaction: { ...month.body.unchanged_by_reaction, unread: { count: 0, blocking: 0 } } } };
    const { services } = world({ reply: (one) => (one.path.includes("/findings/summary") ? read : undefined) });
    show("/a/21/findings", services);
    const card = await screen.findByRole("region", { name: say("unfixed.title", { n: 8 }) });
    expect(within(card).getAllByRole("listitem")).toHaveLength(3);
    expect(card).not.toHaveTextContent(tr["unfixed.unread"]);
  });

  it("draws no card where nothing merged unchanged", async () => {
    const zero = { count: 0, blocking: 0 };
    const none: Recorded = { ...month, body: { ...month.body, unchanged_by_reaction: { unread: zero, down: zero, up: zero, none: zero } } };
    const { services } = world({ reply: (one) => (one.path.includes("/findings/summary") ? none : undefined) });
    show("/a/21/findings", services);
    await stage();
    await rows();
    expect(screen.queryByRole("region", { name: /Değişmeden birleşen/ })).toBeNull();
    expect(document.getElementById("unfixed-h")).toBeNull();
    // control: the same page with the recorded answer draws it
    const drawn = world();
    show("/a/21/findings", drawn.services);
    expect(await screen.findByRole("region", { name: say("unfixed.title", { n: 11 }) })).toBeInTheDocument();
  });

  it("lists the findings newest first, each by its place until GitHub gives its sentence", async () => {
    const { services, asked } = world({ reply: live(FIRST.finding_ref) });
    show("/a/21/findings", services);
    await waitFor(async () => expect(await shown()).toEqual([SENTENCE, ...places(items(whole.body)).slice(1)]));
    expect(items(whole.body)).toHaveLength(PAGE_SIZE);
    const first = (await rows())[0] as HTMLElement;
    expect(first.querySelector(".row-sub")).toHaveTextContent(placeOf(FIRST));
    expect(first).toHaveAccessibleName(say("findings.row.open", { title: SENTENCE }));
    // the others have no sentence: the place is the title, said once
    expect((await rows())[1]?.querySelector(".row-sub")).toBeNull();
    const sentences = asked.map((one) => one.path).filter((path) => path.includes("/github/finding-sentences"));
    expect(new URLSearchParams(sentences.at(-1)?.split("?")[1] ?? "").getAll("finding")).toEqual(items(whole.body).map((one) => one.finding_ref));
    expect(last(asked, "list").toString()).toBe(`days=30&page=1&page_size=${PAGE_SIZE}`);
  });

  it("says what each is about, where it was written, what became of it and when", async () => {
    const { services } = world();
    show("/a/21/findings", services);
    const drawn = await rows();
    const meta = (at: number) => drawn[at]?.querySelector(".finding-meta");
    const [open, lost, , fixed, , merged] = items(whole.body);
    expect([open?.outcome, lost?.outcome, fixed?.outcome, merged?.outcome]).toEqual(["open", null, "changed", "unchanged"]);
    expect(meta(0)).toHaveTextContent(`güvenlikweb#12${tr["pulls.end.open"]}${dayOf(open?.created_at.slice(0, 10) ?? "")}`);
    expect(meta(0)?.querySelector(".mark")).toHaveClass("open");
    // a finding with no outcome says so and wears the faint mark: it is not drawn as fixed
    expect(meta(1)).toHaveTextContent(tr["findings.end.none"]);
    expect(meta(1)?.querySelector(".mark")).toHaveClass("other");
    expect(meta(3)).toHaveTextContent(tr["pulls.end.fixed"]);
    expect(meta(3)?.querySelector(".mark")).toHaveClass("fixed");
    expect(meta(5)).toHaveTextContent(tr["pulls.end.unchanged"]);
    expect(meta(5)?.querySelector(".mark")).toHaveClass("unchanged");
    const grave = items(whole.body)[8];
    expect([grave?.severity, grave?.outcome]).toEqual(["blocking", "unchanged"]);
    expect(meta(8)).toHaveTextContent(tr["findings.end.critical"]);
    expect(meta(8)?.querySelector(".mark")).toHaveClass("critical");
    // HOW GRAVE EACH IS LEADS ITS ROW AS A WORD, under a head that names the column; the colour beside the word says
    // the same and is never the only thing saying it
    const classes = items(whole.body).map((one) => one.severity);
    expect(new Set(classes)).toEqual(new Set(["blocking", "minor", "suggestion"]));
    expect(drawn.map((row) => row.firstElementChild?.textContent)).toEqual(classes.map((one) => tr[`class.${one}`]));
    expect(drawn.map((row) => row.querySelector(".sev .mark")?.className))
      .toEqual(classes.map((one) => ({ blocking: "mark critical", minor: "mark warn", suggestion: "mark info" })[one]));
    expect([...(await list()).querySelectorAll(".finding-head > span")].map((one) => one.textContent).slice(0, 2))
      .toEqual([tr["findings.col.class"], tr["findings.col.finding"]]);
    expect(endOf({ outcome: null, severity: "blocking" }).kind).toBe("other");
  });

  it("opens a row in place: the finding with its lines read for that one, what the team answered, and the ways out", async () => {
    const answered = items(whole.body)[5] as FindingItem;
    expect(answered.reactions).toEqual({ up: 1, down: 0 });
    const { services, asked } = world({ reply: live(answered.finding_ref) });
    show("/a/21/findings", services);
    await waitFor(async () => expect((await shown())[5]).toBe(SENTENCE));
    const lines = () => asked.map((one) => one.path).filter((path) => path.includes("/github/finding-lines"));
    expect(lines()).toHaveLength(0);
    await userEvent.click((await rows())[5] as HTMLElement);
    const opened = within(await list()).getByRole("button", { expanded: true });
    const panel = document.getElementById(opened.getAttribute("aria-controls") ?? "") as HTMLElement;
    expect(panel.querySelector(".finding-place")?.textContent).toBe(`${tr["class.minor"]} güvenlik ${placeOf(answered)}`);
    expect(within(panel).getByRole("heading", { level: 3 })).toHaveTextContent(SENTENCE);
    const recorded = findingLines.body.items[0]?.excerpt;
    await waitFor(() => expect(within(panel).getByRole("list", { name: say("finding.lines", { place: placeOf(answered) }) })
      .querySelectorAll("li")).toHaveLength(recorded?.lines.length ?? -1));
    expect(new URLSearchParams(lines().at(-1)?.split("?")[1] ?? "").getAll("finding")).toEqual([answered.finding_ref]);
    expect(panel).toHaveTextContent(say("findings.up", { n: 1 }));
    expect(within(panel).getByRole("link", { name: new RegExp(tr["finding.open"]) })).toHaveAttribute("href", answered.comment_url);
    expect(within(panel).getByRole("link", { name: new RegExp(tr["findings.pull"]) }))
      .toHaveAttribute("href", `https://github.com/${answered.repository.full_name}/pull/${answered.pr}`);
    expect(within(panel).getByRole("link", { name: tr["findings.review"] })).toHaveAttribute("href", `/a/21/reviews/${answered.review_id}`);
    expect(answered.review_id).toBe("a-15");
    // the place is in the opened block, so the row does not say it a second time
    expect(opened.querySelector(".row-sub")).toBeNull();
    // one row is open at a time, and a second click closes it
    await userEvent.click(within(await list()).getAllByRole("button", { expanded: false })[0] as HTMLElement);
    expect(within(await list()).getAllByRole("button", { expanded: true })).toHaveLength(1);
    expect(panel).toBeEmptyDOMElement();
    await userEvent.click(within(await list()).getByRole("button", { expanded: true }));
    expect(within(await list()).queryByRole("button", { expanded: true })).toBeNull();
  });

  it("opens the finding its address names, keeps the page it is on, and closes it when what is listed changes", async () => {
    const onSecond = items(second.body)[2] as FindingItem;
    const { services, asked } = world();
    show(`/a/21/findings?page=2&open=${encodeURIComponent(onSecond.finding_ref)}`, services);
    const opened = await within(await list()).findByRole("button", { expanded: true });
    expect(opened.querySelector(".row-title")).toHaveTextContent(placeOf(onSecond));
    expect(last(asked, "list").get("page")).toBe("2");
    // closing it and opening another stay on the second page
    await userEvent.click(opened);
    await userEvent.click((await rows())[0] as HTMLElement);
    expect(await shown()).toEqual(places(items(second.body)));
    expect(reads(asked, "list").every((path) => new URLSearchParams(path.split("?")[1]).get("page") === "2")).toBe(true);
    expect(within(await list()).getAllByRole("button", { expanded: true })).toHaveLength(1);
  });

  it("closes the open finding when a tab or a picker changes what is listed, even where the new list holds it too", async () => {
    // a blocking finding that merged unchanged: the whole list, the blocking tab and the unchanged outcome all hold it
    const kept = items(whole.body)[8] as FindingItem;
    expect([items(blocking.body), items(unchanged.body)].every((all) => all.some((one) => one.finding_ref === kept.finding_ref))).toBe(true);
    const at = `/a/21/findings?open=${encodeURIComponent(kept.finding_ref)}`;
    const byTab = world();
    show(at, byTab.services);
    expect(await within(await list()).findByRole("button", { expanded: true })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: new RegExp(`^${tr["findings.tab.blocking"]}`) }));
    await waitFor(async () => expect(await shown()).toEqual(places(items(blocking.body))));
    expect(within(await list()).queryByRole("button", { expanded: true })).toBeNull();
    await userEvent.click(screen.getByRole("link", { name: new RegExp(`^${tr["findings.tab.all"]}`) }));
    await userEvent.click((await rows())[8] as HTMLElement);
    expect(within(await list()).getAllByRole("button", { expanded: true })).toHaveLength(1);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: tr["findings.outcome.label"] }), "unchanged");
    await waitFor(async () => expect(await shown()).toEqual(places(items(unchanged.body))));
    expect(within(await list()).queryByRole("button", { expanded: true })).toBeNull();
  });

  it("says nothing about reactions where no scan has read the comment, and that none came where one has", async () => {
    const { services } = world();
    show("/a/21/findings", services);
    const unread = items(whole.body)[0] as FindingItem;
    expect(unread.reactions).toEqual({ up: null, down: null });
    await userEvent.click((await rows())[0] as HTMLElement);
    const panel = (await list()).querySelector(".finding-open") as HTMLElement;
    expect(panel.querySelector(".finding-foot")).not.toBeNull();
    expect(panel.querySelector(".finding-foot .quiet-3")).toBeNull();
  });

  it("says that no reaction came where a scan read the comment and found none, and a thumbs down where it found one", async () => {
    const unread = items(whole.body)[0] as FindingItem;
    const quiet: Recorded = { ...whole, body: { ...whole.body, items: [
      { ...unread, reactions: { up: 0, down: 0 } }, { ...unread, finding_ref: "a-web:99", reactions: { up: 2, down: 1 } }] } };
    const { services } = world({ reply: (one) => (/\/findings\?.*page_size=/.test(one.path) ? quiet : undefined) });
    show("/a/21/findings", services);
    await userEvent.click((await rows())[0] as HTMLElement);
    expect((await list()).querySelector(".finding-foot .quiet-3")?.textContent).toBe(tr["findings.noReaction"]);
    await userEvent.click((await rows())[0] as HTMLElement);
    expect((await list()).querySelector(".finding-foot .quiet-3")?.textContent)
      .toBe(`${say("findings.up", { n: 2 })}, ${say("findings.down", { n: 1 })}`);
  });

  it("counts every class, and a class lists what it counts", async () => {
    const { services, asked } = world();
    show("/a/21/findings?page=2", services);
    const tabs = within(await screen.findByRole("navigation", { name: tr["findings.tabs"] }));
    await waitFor(() => expect(tabs.getAllByRole("link").map((one) => one.textContent)).toEqual(
      CLASSES.map((one) => `${tr[`findings.tab.${one}`]}${whole.body.counts.classes[one]}`)));
    expect(tabs.getByRole("link", { current: true })).toHaveTextContent(tr["findings.tab.all"]);
    await userEvent.click(tabs.getByRole("link", { name: new RegExp(`^${tr["findings.tab.blocking"]}`) }));
    await waitFor(async () => expect(await shown()).toEqual(places(items(blocking.body))));
    expect([last(asked, "list").get("class"), last(asked, "list").get("page")]).toEqual(["blocking", "1"]);
    expect(items(blocking.body).every((one) => one.severity === "blocking")).toBe(true);
    expect(tabs.getByRole("link", { current: true })).toHaveTextContent(tr["findings.tab.blocking"]);
    expect(await list()).toHaveTextContent(say("pager.shown", { from: 1, to: PAGE_SIZE, total: blocking.body.total }));
  });

  it("narrows by what became of a finding and by what it is about, each choice with its count", async () => {
    const { services, asked } = world();
    show("/a/21/findings", services);
    const outcome = await screen.findByRole("combobox", { name: tr["findings.outcome.label"] });
    await waitFor(() => expect(within(outcome).getAllByRole("option").map((one) => one.textContent)).toEqual([
      tr["findings.outcome.all"],
      say("findings.option", { name: tr["findings.outcome.unchanged"], n: whole.body.counts.outcomes.unchanged }),
      say("findings.option", { name: tr["findings.outcome.changed"], n: whole.body.counts.outcomes.changed }),
      say("findings.option", { name: tr["findings.outcome.open"], n: whole.body.counts.outcomes.open }),
    ]));
    await userEvent.selectOptions(outcome, "unchanged");
    await waitFor(async () => expect(await shown()).toEqual(places(items(unchanged.body))));
    expect(last(asked, "list").get("outcome")).toBe("unchanged");
    await userEvent.selectOptions(await screen.findByRole("combobox", { name: tr["findings.outcome.label"] }), "");
    await waitFor(async () => expect(await shown()).toEqual(places(items(whole.body))));
    const category = await screen.findByRole("combobox", { name: tr["findings.category.label"] });
    expect(within(category).getAllByRole("option").map((one) => one.textContent)).toEqual([
      tr["findings.category.all"],
      ...whole.body.counts.categories.map((one) => say("findings.option", { name: categoryOf(one.category), n: one.count })),
    ]);
    await userEvent.selectOptions(category, "security");
    await waitFor(async () => expect(await shown()).toEqual(places(items(security.body))));
    expect([last(asked, "list").get("category"), last(asked, "list").has("outcome")]).toEqual(["security", false]);
  });

  it("keeps a category the address names among the choices, where the period holds none of it", async () => {
    const { services, asked } = world();
    show("/a/21/findings?category=tests", services);
    const category = await screen.findByRole("combobox", { name: tr["findings.category.label"] });
    await waitFor(() => expect(category).toHaveValue("tests"));
    expect(within(category).getByRole("option", { name: say("findings.option", { name: "testler", n: 0 }) })).toBeInTheDocument();
    expect(last(asked, "list").get("category")).toBe("tests");
  });

  it("searches when the box is sent, turns a page, and says so when nothing is found", async () => {
    const { services, asked } = world();
    show("/a/21/findings", services);
    const pager = within(await within(await list()).findByRole("navigation", { name: tr["pager.label"] }));
    await userEvent.click(pager.getByRole("link", { name: tr["pager.next"] }));
    await waitFor(async () => expect(await shown()).toEqual(places(items(second.body))));
    expect(await list()).toHaveTextContent(say("pager.shown", { from: PAGE_SIZE + 1, to: 2 * PAGE_SIZE, total: second.body.total }));
    await userEvent.type(await screen.findByRole("searchbox", { name: tr["findings.search"] }), ` ${FINDINGS_Q} {Enter}`);
    await waitFor(async () => expect(await shown()).toEqual(places(items(found.body))));
    expect([last(asked, "list").get("q"), last(asked, "list").get("page")]).toEqual([FINDINGS_Q, "1"]);
    const again = await screen.findByRole("searchbox", { name: tr["findings.search"] });
    await userEvent.clear(again);
    await userEvent.type(again, "no-such-file{Enter}");
    expect(await within(await list()).findByText(tr["findings.empty.filtered"])).toBeInTheDocument();
  });

  it("reads one repository when one is chosen, the stage, the card and the list alike, and keeps it across a period", async () => {
    const { services, asked } = world();
    show("/a/21/findings", services);
    const picker = await screen.findByRole("combobox", { name: tr["repo.label"] });
    await waitFor(() => expect(within(picker).getAllByRole("option").map((one) => one.textContent))
      .toEqual([tr["repo.all"], ...whole.body.repositories]));
    await userEvent.selectOptions(picker, PULLS_REPOSITORY);
    await waitFor(async () => expect(await shown()).toEqual(places(items(web.body))));
    expect(last(asked, "list").get("repository")).toBe(PULLS_REPOSITORY);
    expect(last(asked, "summary").get("repository")).toBe(PULLS_REPOSITORY);
    await userEvent.click(within(screen.getByRole("navigation", { name: tr["period.label"] })).getByRole("link", { name: say("period.days", { n: 7 }) }));
    await waitFor(() => expect([last(asked, "summary").get("days"), last(asked, "summary").get("repository")]).toEqual(["7", PULLS_REPOSITORY]));
    await waitFor(() => expect([last(asked, "list").get("days"), last(asked, "list").get("repository")]).toEqual(["7", PULLS_REPOSITORY]));
  });

  it("says a list GitHub would not give is not there to show, and counts nothing", async () => {
    const { services } = world({ reply: (one) => (one.path.includes("/installations/22/findings/summary") ? noCounts
      : /\/installations\/22\/findings\?/.test(one.path) ? noList : undefined) });
    show("/a/22/findings", services);
    expect(noList.body.total).toBeNull();
    expect(await within(await list()).findByText(tr["findings.unread"])).toBeInTheDocument();
    expect(await stage()).toHaveTextContent(tr["stage.unread"]);
    expect((await stage()).querySelector(".bars")).toBeNull();
    expect(screen.queryByRole("region", { name: /Değişmeden birleşen/ })).toBeNull();
    const tabs = within(screen.getByRole("navigation", { name: tr["findings.tabs"] }));
    expect(tabs.getAllByRole("link").map((one) => one.textContent)).toEqual(CLASSES.map((one) => tr[`findings.tab.${one}`]));
  });

  it("is in the menu, and reads the address as what it offers and nothing wider", async () => {
    const { services } = world();
    show("/a/21/findings", services);
    const menu = within(await screen.findByRole("navigation", { name: tr["frame.nav"] }));
    expect(menu.getByRole("link", { name: tr["nav.findings"] })).toHaveAttribute("aria-current", "page");
    expect(menu.getByRole("link", { name: tr["nav.reviews"] })).not.toHaveAttribute("aria-current");
    expect([classOf("blocking"), classOf("minor"), classOf("suggestion"), classOf("all"), classOf("grave"), classOf(null)])
      .toEqual(["blocking", "minor", "suggestion", "", "", ""]);
    expect([outcomeOf("unchanged"), outcomeOf("changed"), outcomeOf("open"), outcomeOf("fixed"), outcomeOf(null)])
      .toEqual(["unchanged", "changed", "open", "", ""]);
  });
});
