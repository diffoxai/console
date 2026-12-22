import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { tr } from "../i18n/tr";
import { BASE, DASHBOARDS, show, world } from "../test/console";
import month from "../test/fixtures/dashboard_30.json";
import week from "../test/fixtures/dashboard_7.json";
import findingLines from "../test/fixtures/finding_lines.json";
import findingSentences from "../test/fixtures/finding_sentences.json";
import criticalUnchanged from "../test/fixtures/findings_blocking_unchanged.json";
import homeNotes from "../test/fixtures/home.json";
import pullTitles from "../test/fixtures/pull_titles.json";
import reviews from "../test/fixtures/reviews.json";
import type { Recorded } from "../test/server";
import { githubAddress } from "../home/FindingBlock";
import { columns, SQUARE_GAP, squareSize, tallest } from "../home/days";
import { noteAddress, refOf } from "../home/Notes";
import { FLOOR } from "../home/Stage";
import { periodOf } from "./HomePage";

const say = (key: keyof typeof tr, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((words, [name, value]) => words.replace(`{${name}}`, String(value)), tr[key] as string);
const stage = () => screen.findByRole("region", { name: tr["stage.label"] });
const drawn = (within_: HTMLElement, kind: string) => within_.querySelectorAll(`.chart .sq.${kind}`).length;
const asked = (list: { path: string }[]) => list.map((one) => one.path).filter((path) => path.includes("/dashboard"));

describe("the home page", () => {
  it("draws the share fixed before the merge, what it is of, and a square for every finding that merged", async () => {
    const { services } = world();
    show("/a/21/home", services);
    const region = await stage();
    const judged = month.body.fixed_before_merge;
    expect(region.querySelector(".stage-figure")).toHaveTextContent("%52");
    expect(region).toHaveTextContent(say("stage.cap", { judged: 25, fixed: "13’ü" }));
    expect(region).toHaveTextContent(tr["stage.note"]);
    const critical = month.body.critical_merged_unchanged;
    expect([drawn(region, "fixed"), drawn(region, "critical"), drawn(region, "same")])
      .toEqual([judged.numerator, critical, judged.denominator - judged.numerator - critical]);
    expect(region).toHaveTextContent(say("key.fixed", { n: 13 }));
    expect(region).toHaveTextContent(say("key.same", { n: 5 }));
    expect(region).toHaveTextContent(say("key.critical", { n: 7 }));
    expect(screen.getByRole("img", { name: say("chart.label", { fixed: 13, same: 5, critical: 7 }) })).toBeInTheDocument();
    // the head says what days the page is over, as the server counted them
    expect(screen.getByText("9 Kas – 9 Ara, acme")).toBeInTheDocument();
  });

  it("says the three figures beside it, each with what it stands on", async () => {
    const { services } = world();
    show("/a/21/home", services);
    const stats = within(await stage()).getAllByRole("definition");
    expect(stats.map((one) => one.textContent)).toEqual([
      `33${say("stage.before", { days: 30, n: 0 })}`,
      "3015 kritik, 8 uyarı, 7 öneri",
      `4 saat${say("stage.time.note", { n: 13 })}`,
    ]);
  });

  it("says which way the share moved against the window before, or that there is nothing to compare", async () => {
    const seven = world();
    show("/a/21/home?days=7", seven.services);
    // 3 of 6 now, 3 of 7 before: 50 against 43
    expect(await stage()).toHaveTextContent(say("stage.delta.up", { days: 7, points: 7 }));
    expect(week.body.fixed_before_merge_previous).toEqual({ numerator: 3, denominator: 7 });
  });

  it("says nothing moved, moved down, or cannot be compared, each in its own words", async () => {
    const before = (previous: unknown): Recorded =>
      ({ ...month, body: { ...month.body, fixed_before_merge_previous: previous } });
    for (const [previous, words] of [
      [{ numerator: 3, denominator: 4 }, say("stage.delta.down", { days: 30, points: 23 })],
      [{ numerator: 13, denominator: 25 }, say("stage.delta.same", { days: 30 })],
      [null, say("stage.delta.none", { days: 30 })],
      [undefined, say("stage.delta.none", { days: 30 })],
    ] as const) {
      const { services } = world({ reply: (one) => (one.path.includes("/dashboard") ? before(previous) : undefined) });
      const view = show("/a/21/home", services);
      expect(await stage(), words).toHaveTextContent(words);
      view.unmount();
    }
  });

  it("under the server's floor of fixes says how many were measured, and no time", async () => {
    const { services } = world();
    show("/a/21/home?days=7", services);
    const stats = within(await stage()).getAllByRole("definition");
    expect(week.body.time_to_fix).toEqual({ measured: 3, median_s: null, p90_s: null });
    expect(stats[2]).toHaveTextContent(`—${say("stage.time.few", { n: 3 })}`);
    expect(stats[0]).toHaveTextContent(`10${say("stage.before", { days: 7, n: 8 })}`);
  });

  it("reads the period off the address, asks the server for it, and keeps it in every period's link", async () => {
    const { services, asked: list } = world();
    show("/a/21/home?days=7", services);
    await stage();
    expect(asked(list)).toEqual([`${BASE}/installations/21/dashboard?days=7`]);
    const periods = within(screen.getByRole("navigation", { name: tr["period.label"] }));
    expect(periods.getByRole("link", { name: say("period.days", { n: 7 }) })).toHaveAttribute("aria-current", "true");
    expect(periods.getByRole("link", { name: say("period.days", { n: 30 }) })).not.toHaveAttribute("aria-current");
    await userEvent.click(periods.getByRole("link", { name: say("period.days", { n: 90 }) }));
    expect(await screen.findByText("10 Eyl – 9 Ara, acme")).toBeInTheDocument();
    expect(asked(list)).toEqual([`${BASE}/installations/21/dashboard?days=7`, `${BASE}/installations/21/dashboard?days=90`]);
    expect(periods.getByRole("link", { name: say("period.days", { n: 90 }) })).toHaveAttribute("aria-current", "true");
    expect([periodOf("7"), periodOf("30"), periodOf("90"), periodOf("14"), periodOf(null), periodOf("x"), periodOf("")])
      .toEqual([7, 30, 90, 30, 30, 30, 30]);
  });

  it("gives the chart the room its tallest stacks need and no more, and one square's room to a side with nothing on it", async () => {
    // THE STAGE HUGS WHAT IT DRAWS. Read off the page and held against the stylesheet's own geometry: a stack's top
    // square ends inside the side's room, and what is left over it is less than one more square would take.
    const spare = async (days: typeof month.body.by_day) => {
      const crafted: Recorded = { ...month, body: { ...month.body, by_day: days } };
      const drawn_ = show("/a/21/home", world({ reply: (one) => (one.path.includes("/dashboard") ? crafted : undefined) }).services);
      const region = await stage();
      const tall = tallest(columns(days));
      const size = squareSize(tall);
      const left = (["up", "down"] as const).map((side) => {
        const room = Number.parseFloat(region.querySelector<HTMLElement>(`.chart-${side}`)?.style.height ?? "");
        const rows = Math.max(1, tall[side]);
        return { over: room - (FLOOR[side] + (rows - 1) * (size + SQUARE_GAP) + size), pitch: size + SQUARE_GAP };
      });
      drawn_.unmount();
      return { tall, left };
    };
    const hugs = (left: { over: number; pitch: number }[]) => left.every((side) => side.over >= 0 && side.over < side.pitch);
    // the recorded month: never more than one finding a day on either side
    const recorded = await spare(month.body.by_day);
    expect(recorded.tall).toEqual({ up: 1, down: 1 });
    expect(hugs(recorded.left)).toBe(true);
    // a day that stacks five over the line and three under it
    const busy = month.body.by_day.map((one, at) => (at === 3 ? { ...one, changed: 5, unchanged: 3, unchanged_blocking: 1 } : one));
    const stacked = await spare(busy);
    expect(stacked.tall).toEqual({ up: 5, down: 3 });
    expect(hugs(stacked.left)).toBe(true);
    // nothing merged unchanged: the under side has no stack, and keeps one square's room for its ticks
    const none = await spare(busy.map((one) => ({ ...one, unchanged: 0, unchanged_blocking: 0 })));
    expect(none.tall).toEqual({ up: 5, down: 0 });
    expect(hugs(none.left)).toBe(true);
  });

  it("draws ninety days as weeks, and nothing at all in a week nobody was looking", async () => {
    const { services } = world();
    show("/a/21/home?days=90", services);
    const region = await stage();
    expect(region.querySelectorAll(".chart .tick")).toHaveLength(13);
    expect(region.querySelectorAll(".chart [data-off-record]")).toHaveLength(2);
    // the ninety days before are not on record: the count stands alone, with no "before" beside it
    expect(within(region).getAllByRole("definition")[0]?.textContent).toBe("33");
    expect(drawn(region, "fixed")).toBe(month.body.fixed_before_merge.numerator);
  });

  it("draws no figure as a zero when the server could not read the account's repositories", async () => {
    // what `api_dashboard` answers when GitHub does not give the reader's list: the scope, the period, and every figure null
    const unread: Recorded = { ...month, body: {
      scope: { kind: "visible", state: "unreadable" }, days: 30, pull_requests_reviewed: null, findings_on_prs: null,
      by_class: null, critical_merged_unchanged: null, fixed_before_merge: null, fixed_before_merge_previous: null,
      time_to_fix: null, by_repository: null, by_day: null, trend: null } };
    const { services } = world({ reply: (one) => (one.path.includes("/dashboard") ? unread : undefined) });
    show("/a/21/home", services);
    const region = await stage();
    expect(within(region).getByRole("status")).toHaveTextContent(tr["stage.unread"]);
    expect(region).not.toHaveTextContent("%");
    expect(region.querySelector(".chart")).toBeNull();
    expect(screen.getByText("acme", { selector: ".page-sub" })).toBeInTheDocument();
  });

  it("says so when nothing that merged was read yet, and draws an older server's answer without its days", async () => {
    const { by_day: _days, fixed_before_merge_previous: _before, ...older } = month.body;
    const none: Recorded = { ...month, body: { ...older, fixed_before_merge: null, critical_merged_unchanged: 0 } };
    const { services } = world({ reply: (one) => (one.path.includes("/dashboard") ? none : undefined) });
    show("/a/21/home", services);
    const region = await stage();
    expect(region.querySelector(".stage-figure")).toHaveTextContent("—");
    expect(region).toHaveTextContent(tr["stage.none"]);
    expect(region).not.toHaveTextContent(tr["stage.note"]);
    expect(region.querySelector(".chart")).toBeNull();
    expect(region.querySelector(".stage-key")).toBeNull();
    expect(Object.keys(DASHBOARDS)).toEqual(["7", "30", "90"]);
  });

  it("says the dashboard could not be read, and reads it again when asked", async () => {
    let down = true;
    const { services, asked: list } = world({ reply: (one) => {
      if (one.path.includes("/dashboard") && down) return new Response("{}", { status: 503, headers: { "content-type": "application/problem+json" } });
      return undefined;
    } });
    show("/a/21/home", services);
    expect(await screen.findByRole("alert")).toHaveTextContent(tr["load.failed"]);
    // the reviews were read, and stand under the notice: one read that failed takes nothing else down
    expect(await within(await recent()).findAllByRole("listitem")).not.toHaveLength(0);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    down = false;
    await userEvent.click(screen.getByRole("button", { name: tr["load.retry"] }));
    expect(await stage()).toHaveTextContent("%52");
    // THE PRESS READS WHAT FAILED: the reviews had come, and are not asked for a second time
    expect(asked(list)).toHaveLength(2);
    expect(list.filter((one) => /\/reviews\?days=/.test(one.path))).toHaveLength(1);
  });

  it("says once that nothing could be read where neither the dashboard nor the reviews came, and asks for both again", async () => {
    let down = true;
    const { services, asked: list } = world({ reply: (one) => {
      if ((one.path.includes("/dashboard") || /\/reviews\?days=/.test(one.path)) && down) {
        return new Response("{}", { status: 503, headers: { "content-type": "application/problem+json" } });
      }
      return undefined;
    } });
    const reads = () => list.map((one) => one.path).filter((path) => path.includes("/dashboard") || /\/reviews\?days=/.test(path));
    show("/a/21/home", services);
    await waitFor(() => expect(reads()).toHaveLength(2));
    expect(await screen.findByRole("alert")).toHaveTextContent(tr["load.failed"]);
    // ONE NOTICE, NOT ONE A CARD: the reviews' card is not drawn to say the same thing again under it
    await waitFor(() => expect(screen.queryByRole("region", { name: tr["recent.title"] })).not.toBeInTheDocument());
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: tr["load.retry"] })).toHaveLength(1);
    down = false;
    await userEvent.click(screen.getByRole("button", { name: tr["load.retry"] }));
    expect(await stage()).toHaveTextContent("%52");
    expect(await within(await recent()).findAllByRole("listitem")).not.toHaveLength(0);
    expect(reads().sort()).toEqual([`${BASE}/installations/21/dashboard?days=30`, `${BASE}/installations/21/dashboard?days=30`,
                                    `${BASE}/installations/21/reviews?days=30`, `${BASE}/installations/21/reviews?days=30`]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("draws the reviews where they alone came back on that one press, the dashboard still saying it could not be read", async () => {
    const gone = () => new Response("{}", { status: 503, headers: { "content-type": "application/problem+json" } });
    let reviewsDown = true;
    const { services, asked: list } = world({ reply: (one) => {
      if (one.path.includes("/dashboard")) return gone();
      if (/\/reviews\?days=/.test(one.path) && reviewsDown) return gone();
      return undefined;
    } });
    const reads = (part: RegExp) => list.filter((one) => part.test(one.path)).length;
    show("/a/21/home", services);
    expect(await screen.findByRole("alert")).toHaveTextContent(tr["load.failed"]);
    await waitFor(() => expect(reads(/\/reviews\?days=/)).toBe(1));
    await waitFor(() => expect(screen.queryByRole("region", { name: tr["recent.title"] })).not.toBeInTheDocument());
    reviewsDown = false;
    await userEvent.click(screen.getByRole("button", { name: tr["load.retry"] }));
    // THE PRESS ASKED FOR BOTH: the card under the notice is nobody's to ask for while the notice stands for it
    expect(await within(await recent()).findAllByRole("listitem")).not.toHaveLength(0);
    expect([reads(/\/dashboard\?days=/), reads(/\/reviews\?days=/)]).toEqual([2, 2]);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("alert")).toHaveTextContent(tr["load.failed"]);
    expect(screen.queryByRole("region", { name: tr["stage.label"] })).not.toBeInTheDocument();
  });

  it("stands on its title and its period while the account's first word is on its way, and asks for nothing more until it has come", async () => {
    let arrive: (answer: Recorded) => void = () => undefined;
    const coming = new Promise<Recorded>((resolve) => { arrive = resolve; });
    const { services, asked: list } = world({ reply: (one) => (/\/home\?days=/.test(one.path) ? coming : undefined) });
    show("/a/21/home", services);
    const title = await screen.findByRole("heading", { level: 1, name: tr["home.title"] });
    expect(screen.getByRole("navigation", { name: tr["period.label"] })).toBeInTheDocument();
    expect(screen.getByRole("status", { name: tr["load.working"] }).querySelectorAll(".sk-stage")).toHaveLength(1);
    await waitFor(() => expect(list.some((one) => /\/home\?days=30$/.test(one.path))).toBe(true));
    expect(list.filter((one) => one.path.includes("/dashboard") || /\/reviews\?days=/.test(one.path))).toEqual([]);
    arrive(homeNotes as Recorded);
    expect(await stage()).toHaveTextContent("%52");
    // THE SAME TITLE, NOT ANOTHER ONE IN ITS PLACE: what was drawn first is not taken down to draw the page
    expect(title).toBeInTheDocument();
    expect(asked(list)).toEqual([`${BASE}/installations/21/dashboard?days=30`]);
  });

  it("draws the page's own shape while the dashboard is on its way, and the reviews under it only once it has come", async () => {
    let arrive: (answer: Recorded) => void = () => undefined;
    const coming = new Promise<Recorded>((resolve) => { arrive = resolve; });
    const { services, asked: list } = world({ reply: (one) => (one.path.includes("/dashboard") ? coming : undefined) });
    show("/a/21/home", services);
    // the title and the period stand over it: the page is the account's every day's, and only its figures are missing
    const periods = await screen.findByRole("navigation", { name: tr["period.label"] });
    expect(within(periods).getByRole("link", { name: say("period.days", { n: 30 }) })).toHaveAttribute("aria-current", "true");
    const shape = screen.getByRole("status", { name: tr["load.working"] });
    expect([shape.querySelectorAll(".sk-stage").length, shape.querySelectorAll(".sk-card").length]).toEqual([1, 3]);
    expect(shape).toHaveTextContent("");
    // the reviews were asked for at once and have answered; their card waits for the page it belongs under
    await waitFor(() => expect(list.some((one) => /\/reviews\?days=30$/.test(one.path))).toBe(true));
    expect(screen.queryByRole("region", { name: tr["recent.title"] })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: tr["stage.label"] })).not.toBeInTheDocument();
    arrive(month as Recorded);
    expect(await stage()).toHaveTextContent("%52");
    expect(await within(await recent()).findAllByRole("listitem")).not.toHaveLength(0);
    expect(screen.queryByRole("status", { name: tr["load.working"] })).not.toBeInTheDocument();
  });
});

const recent = () => screen.findByRole("region", { name: tr["recent.title"] });
/** The card's rows: each review's own link. The card's head holds one more, the way to the reviews screen. */
const rows = async () => (await within(await recent()).findAllByRole("listitem")).map((row) => within(row).getByRole("link"));
const [FIRST, SECOND, THIRD, FOURTH] = reviews.body.items;
const nameOf = (one: { repository: { full_name: string }; pr: number }) => `${one.repository.full_name}#${one.pr}`;

describe("the home page's last reviews", () => {
  it("lists the last four with the titles GitHub gives, and asks GitHub about those four alone", async () => {
    const { services, asked: list } = world();
    show("/a/21/home", services);
    const links = await rows();
    await screen.findByText(pullTitles.body.items[0]!.title);
    expect(links).toHaveLength(4);
    expect(links.map((link) => link.querySelector(".row-title")?.textContent))
      .toEqual(pullTitles.body.items.slice(0, 4).map((one) => one.title));
    expect(links.map((link) => link.querySelector(".row-sub")?.textContent))
      .toEqual([FIRST!, SECOND!, THIRD!, FOURTH!].map(nameOf));
    expect(within(await recent()).getByText(say("recent.total", { days: 30, n: reviews.body.total }))).toBeInTheDocument();
    const titles = list.map((one) => one.path).filter((path) => path.includes("/github/pull-titles"));
    expect(titles).toEqual([`${BASE}/installations/21/github/pull-titles?${
      [FIRST!, SECOND!, THIRD!, FOURTH!].map((one) => `pr=${encodeURIComponent(nameOf(one))}`).join("&")}`]);
    expect(list.map((one) => one.path)).toContain(`${BASE}/installations/21/reviews?days=30`);
  });

  it("says what a review found, by class, and how much of it merged as it was", async () => {
    const { services } = world();
    show("/a/21/home", services);
    const links = await rows();
    // the fourth review found one blocking and one minor finding, and one of the two merged unchanged
    expect(FOURTH!.findings).toEqual({ blocking: 1, minor: 1, suggestion: 0, total: 2 });
    const fourth = links[3]!;
    expect(fourth.querySelectorAll(".mark.critical")).toHaveLength(1);
    expect(fourth.querySelectorAll(".mark.warn")).toHaveLength(1);
    expect(fourth).toHaveTextContent("1 kritik, 1 uyarı");
    expect(fourth.querySelector(".row-end")).toHaveTextContent(say("recent.unchanged", { n: "1’i" }));
    expect(fourth.querySelector(".row-date")).toHaveTextContent("9 Ara");
    const first = links[0]!;
    expect(first).toHaveTextContent(tr["recent.none"]);
    expect(first.querySelectorAll(".mark")).toHaveLength(0);
    expect(first.querySelector(".row-end")).toBeEmptyDOMElement();
  });

  it("opens the review in the console, in this tab", async () => {
    const { services } = world();
    show("/a/21/home", services);
    const [link] = await rows();
    expect(link).toHaveAttribute("href", `/a/21/reviews/${FIRST!.review_id}`);
    expect(link).not.toHaveAttribute("target");
    expect(link).not.toHaveTextContent(tr["menu.newTab"]);
  });

  it("stands on the pull request's own name where GitHub gave no title, and when the titles could not be read", async () => {
    const none: Recorded = { ...pullTitles, body: { ...pullTitles.body,
      items: pullTitles.body.items.map((one, at) => (at === 1 ? { ...one, title: null } : one)) } };
    const some = world({ reply: (one) => (one.path.includes("/github/pull-titles") ? none : undefined) });
    const view = show("/a/21/home", some.services);
    await screen.findByText(pullTitles.body.items[0]!.title);
    const second = (await rows())[1]!;
    expect(second.querySelector(".row-title")).toHaveTextContent(nameOf(SECOND!));
    expect(second.querySelector(".row-sub")).toBeNull();
    view.unmount();
    const unread: Recorded = { ...pullTitles, body: { ...pullTitles.body, state: "unreadable", items: [] } };
    const down = world({ reply: (one) => (one.path.includes("/github/pull-titles") ? unread : undefined) });
    show("/a/21/home", down.services);
    const links = await rows();
    expect(links.map((link) => link.querySelector(".row-title")?.textContent)).toEqual([FIRST!, SECOND!, THIRD!, FOURTH!].map(nameOf));
    expect(links.every((link) => link.querySelector(".row-sub") === null)).toBe(true);
  });

  it("says a review that is still running, ran in part, or stopped before it ran", async () => {
    const states = ["running", "partial", "stopped", "partial"] as const;
    const mixed: Recorded = { ...reviews, body: { ...reviews.body, items: reviews.body.items.slice(0, 4).map((one, at) => ({
      ...one, state: states[at], merged_unchanged: at === 3 ? 2 : one.merged_unchanged })) } };
    const { services } = world({ reply: (one) => (/\/reviews\?days=/.test(one.path) ? mixed : undefined) });
    show("/a/21/home", services);
    const ends = (await rows()).map((link) => link.querySelector(".row-end")?.textContent);
    expect(ends).toEqual([tr["recent.state.running"], tr["recent.state.partial"], tr["recent.state.stopped"],
                          `${tr["recent.state.partial"]}, ${say("recent.unchanged", { n: "2’si" })}`]);
  });

  it("says so when the period has no review, asks for the period the address names, and asks GitHub nothing then", async () => {
    const empty: Recorded = { ...reviews, body: { ...reviews.body, items: [], total: 0 } };
    const { services, asked: list } = world({ reply: (one) => (/\/reviews\?days=/.test(one.path) ? empty : undefined) });
    show("/a/21/home?days=7", services);
    expect(await within(await recent()).findByText(say("recent.empty", { days: 7 }))).toBeInTheDocument();
    expect(list.map((one) => one.path)).toContain(`${BASE}/installations/21/reviews?days=7`);
    expect(list.filter((one) => one.path.includes("/github/pull-titles"))).toEqual([]);
  });

  it("draws at most a handful of marks for a review that found many, and still says how many", async () => {
    const many: Recorded = { ...reviews, body: { ...reviews.body, items: reviews.body.items.slice(0, 1).map((one) => ({
      ...one, findings: { blocking: 6, minor: 5, suggestion: 4, total: 15 } })) } };
    const { services } = world({ reply: (one) => (/\/reviews\?days=/.test(one.path) ? many : undefined) });
    show("/a/21/home", services);
    const [link] = await rows();
    expect(link!.querySelectorAll(".mark")).toHaveLength(8);
    expect(link!.querySelectorAll(".mark.critical")).toHaveLength(6);
    expect(link).toHaveTextContent("6 kritik, 5 uyarı, 4 öneri");
  });

  it("says the reviews could not be read without taking the stage down with them", async () => {
    const { services } = world({ reply: (one) => (/\/reviews\?days=/.test(one.path)
      ? new Response("{}", { status: 503, headers: { "content-type": "application/problem+json" } }) : undefined) });
    show("/a/21/home", services);
    expect(await within(await recent()).findByRole("alert")).toHaveTextContent(tr["load.failed"]);
    expect(await stage()).toHaveTextContent("%52");
  });
});

describe("where the home page's findings landed", () => {
  const where = () => screen.findByRole("region", { name: tr["where.title"] });

  it("draws a repository a row: a bar as long as its findings, split by what became of them", async () => {
    const { services } = world();
    show("/a/21/home", services);
    const region = await where();
    const [web, api] = month.body.by_repository;
    expect([web!.caught, web!.fixed_before_merge, api!.caught, api!.fixed_before_merge])
      .toEqual([20, { numerator: 8, denominator: 16 }, 10, { numerator: 5, denominator: 9 }]);
    const lines = within(region).getAllByRole("listitem");
    expect(lines.map((line) => line.querySelector(".where-name")?.textContent)).toEqual(["acme/web", "acme/api"]);
    expect(lines.map((line) => line.querySelector(".where-count")?.textContent)).toEqual(["8 / 20", "5 / 10"]);
    const bars = lines.map((line) => line.querySelector<HTMLElement>(".where-bar")!);
    expect(bars.map((bar) => bar.style.width)).toEqual(["100%", "50%"]);
    const grown = (bar: HTMLElement) => [...bar.querySelectorAll<HTMLElement>("i")].map((part) => [part.className, part.style.flexGrow]);
    expect(grown(bars[0]!)).toEqual([["fixed", "8"], ["same", "8"], ["open", "4"]]);
    expect(grown(bars[1]!)).toEqual([["fixed", "5"], ["same", "4"], ["open", "1"]]);
    expect(region).toHaveTextContent(say("where.total", { n: 30 }));
  });

  it("leaves out a part there is none of, and the whole card where the server named no repository", async () => {
    const one: Recorded = { ...month, body: { ...month.body, by_repository: [
      { repository: { repository_id: 1, full_name: "acme/new" }, caught: 3, fixed_before_merge: null }] } };
    const some = world({ reply: (asked_) => (asked_.path.includes("/dashboard") ? one : undefined) });
    const view = show("/a/21/home", some.services);
    const bar = (await where()).querySelector<HTMLElement>(".where-bar")!;
    expect([...bar.querySelectorAll("i")].map((part) => part.className)).toEqual(["open"]);
    expect(await where()).toHaveTextContent("0 / 3");
    view.unmount();
    for (const none of [[], null]) {
      const empty: Recorded = { ...month, body: { ...month.body, by_repository: none } };
      const { services } = world({ reply: (asked_) => (asked_.path.includes("/dashboard") ? empty : undefined) });
      const drawn_ = show("/a/21/home", services);
      await stage();
      expect(screen.queryByRole("region", { name: tr["where.title"] })).not.toBeInTheDocument();
      drawn_.unmount();
    }
  });
});

describe("the home page's notes", () => {
  const notes = () => screen.findByRole("region", { name: tr["notes.title"] });
  const LEAD = criticalUnchanged.body.items[0]!;
  const SENTENCE = findingSentences.body.items[0]!.sentence;
  const withHome = (body: unknown) => (one: { path: string }): Recorded | undefined =>
    (/\/home\?days=/.test(one.path) ? { ...homeNotes, body } as Recorded : undefined);
  const quiet: Recorded = { ...month, body: { ...month.body, critical_merged_unchanged: 0 } };

  it("leads with the critical findings that merged as they were, the newest drawn in full", async () => {
    const { services, asked: list } = world();
    show("/a/21/home", services);
    const region = await notes();
    expect(within(region).getByRole("heading", { name: say("notes.lead", { n: month.body.critical_merged_unchanged }) })).toBeInTheDocument();
    expect(await within(region).findByRole("heading", { name: SENTENCE })).toBeInTheDocument();
    const block = region.querySelector<HTMLElement>(".finding")!;
    // THE SENTENCE LEADS, AND ONE LINE UNDER IT SAYS HOW GRAVE, WHAT ABOUT AND WHERE: the class as a word beside its
    // colour, so neither is the only thing saying it
    expect(block.firstElementChild?.tagName).toBe("H3");
    expect([...block.querySelectorAll(".finding-place > span")].map((one) => one.textContent))
      .toEqual([tr["class.blocking"], "güvenlik", `${LEAD.file}:${LEAD.line}`]);
    expect(block.querySelector(".finding-place")?.textContent).toBe(`${tr["class.blocking"]} güvenlik ${LEAD.file}:${LEAD.line}`);
    expect(block.querySelector(".finding-place .sev .mark")?.className).toBe("mark critical");
    const code = await within(block).findByRole("list", { name: say("finding.lines", { place: `${LEAD.file}:${LEAD.line}` }) });
    const excerpt = findingLines.body.items[0]!.excerpt;
    const drawn_ = [...code.querySelectorAll("li")];
    expect(drawn_.map((line) => [line.querySelector(".code-n")?.textContent, line.querySelector("code")?.textContent]))
      .toEqual(excerpt.lines.map((text, at) => [String(excerpt.start + at), text]));
    expect(drawn_.filter((line) => line.classList.contains("flagged")).map((line) => line.querySelector(".code-n")?.textContent))
      .toEqual(["8"]);
    const open = within(block).getByRole("link", { name: `${tr["finding.open"]} ${tr["menu.newTab"]}` });
    expect([open.getAttribute("href"), open.getAttribute("target"), open.getAttribute("rel")])
      .toEqual([LEAD.comment_url, "_blank", "noreferrer"]);
    // the pull requests the seven are on, the first four named and the rest counted
    expect([...region.querySelectorAll(".lead-pulls .tag")].map((tag) => tag.textContent)).toEqual(["web#101", "api#108", "web#113", "web#117"]);
    expect(region.querySelector(".lead-pulls")).toHaveTextContent(say("notes.lead.more", { n: 3 }));
    const paths = list.map((one) => one.path);
    expect(paths).toContain(`${BASE}/installations/21/findings?days=30&class=blocking&outcome=unchanged`);
    const ref = `finding=${encodeURIComponent(LEAD.finding_ref)}`;
    expect(paths.filter((path) => path.includes("/github/finding-"))).toEqual(expect.arrayContaining([
      `${BASE}/installations/21/github/finding-sentences?${ref}`, `${BASE}/installations/21/github/finding-lines?${ref}`]));
    expect(paths.filter((path) => path.includes("/github/finding-"))).toHaveLength(2);
  });

  it("leads from each note to the screen it is about, and from the lead to the findings it counts", async () => {
    const { services } = world();
    show("/a/21/home?days=7", services);
    const region = await notes();
    const links = (await within(region).findAllByRole("listitem")).filter((row) => row.classList.contains("note"))
      .map((row) => within(row).getByRole("link").getAttribute("href"));
    const expected = homeNotes.body.notes.items.map((note) => (note.source === "security"
      ? `/a/21/security?repo=${encodeURIComponent((note as { repository: { full_name: string } }).repository.full_name)}`
      : `/a/21/log?days=7&rule=${(note as { rule: string }).rule}`));
    expect(links).toEqual(expected);
    expect(new Set(homeNotes.body.notes.items.map((note) => note.source))).toEqual(new Set(["security", "diary"]));
    expect(within(region).getByRole("link", { name: tr["notes.lead.all"] }))
      .toHaveAttribute("href", "/a/21/findings?days=7&class=blocking&outcome=unchanged");
    // a rule the log has no list for leads to the log whole
    expect(noteAddress({ source: "diary", rule: "a_rule_from_tomorrow" } as never, 21, 30)).toBe("/a/21/log?days=30");
  });

  it("leads from a repository of the where card to its findings, over the period the page is read over", async () => {
    const { services } = world();
    show("/a/21/home?days=7", services);
    const card = await screen.findByRole("region", { name: tr["where.title"] });
    const first = week.body.by_repository[0]?.repository.full_name ?? "";
    expect(within(card).getByRole("link", { name: first })).toHaveAttribute("href", `/a/21/findings?days=7&repo=${encodeURIComponent(first)}`);
    expect(within(card).getAllByRole("link")).toHaveLength(week.body.by_repository.length);
  });

  it("lists the server's notes in the server's order, each with what it points at", async () => {
    const { services } = world();
    show("/a/21/home", services);
    const rows_ = (await within(await notes()).findAllByRole("listitem")).filter((row) => row.classList.contains("note"));
    expect(rows_.map((row) => row.querySelector(".row-title")?.textContent)).toEqual([
      say("note.key.of", { repository: "acme/api", issuer: "Stripe" }),
      say("note.rule.agent", { refs: say("note.refs.more", { a: "api#1390", b: "api#1378", n: 8 }) }),
      say("note.rule.schema", { refs: say("note.refs.more", { a: "api#1391", b: "api#1378", n: 1 }) }),
      say("note.rule.deploy", { refs: "web#1355, web#1313" }),
    ]);
    expect(rows_.map((row) => row.querySelector(".row-sub")?.textContent)).toEqual([
      "src/pay.py:2", "AGENTS.md, copilot-instructions.md",
      `20261030120000_fap_podu_abit_oranabanas_to_ipera.rb, schema.rb ${say("note.files.more", { n: 5 })}`, "Dockerfile"]);
    // WHAT KIND OF NOTE AND WHEN, EACH IN A COLUMN OF ITS OWN, and a mark on the critical one alone
    expect(rows_.map((row) => row.querySelector(".note-kind")?.textContent)).toEqual([
      tr["note.kind.security"], tr["note.kind.diary"], tr["note.kind.diary"], tr["note.kind.diary"]]);
    expect(rows_.map((row) => row.querySelector(".row-date")?.textContent)).toEqual(["9 Ara", "6 Ara", "5 Ara", "4 Ara"]);
    expect(homeNotes.body.notes.items.map((note) => note.tone)).toEqual(["crit", "warn", "warn", "warn"]);
    expect(rows_.map((row) => row.querySelector(".mark")?.className ?? null)).toEqual(["mark critical", null, null, null]);
    expect(rows_[0]!.querySelector("a")?.textContent).toBe(
      `${say("note.key.of", { repository: "acme/api", issuer: "Stripe" })}src/pay.py:2 ${tr["note.kind.security"]} 9 Ara`);
  });

  it("names a change by its pull request, or by its commit where it has none, and words every kind of note", async () => {
    expect(refOf({ repository: { repository_id: 1, full_name: "acme/api" }, pr: 12, sha: "0123456789abcdef" })).toBe("api#12");
    expect(refOf({ repository: { repository_id: 1, full_name: "acme/api" }, pr: null, sha: "0123456789abcdef" })).toBe("api@0123456");
    const [key, agent] = homeNotes.body.notes.items;
    const one = (agent as { changes: { newest: unknown[] } }).changes.newest[0];
    const crafted = [
      { ...key, live_key: true, issuer: null },
      { ...key, live_key: false, open: 1 },
      { ...key, live_key: false, open: 5, place: "src/a.py:1", at: null },
      { ...agent, rule: "money", changes: { count: 1, newest: [one] }, files: [] },
      { ...agent, rule: "deps", tone: "info" },
      { ...agent, rule: "something-new" },
    ];
    const { services } = world({ reply: withHome({ ...homeNotes.body, notes: { items: crafted, reading: false } }) });
    show("/a/21/home", services);
    const rows_ = (await within(await notes()).findAllByRole("listitem")).filter((row) => row.classList.contains("note"));
    const refs = say("note.refs.more", { a: "api#1390", b: "api#1378", n: 8 });
    expect(rows_.map((row) => row.querySelector(".row-title")?.textContent)).toEqual([
      say("note.key", { repository: "acme/api" }), say("note.problem", { repository: "acme/api" }),
      say("note.problems", { repository: "acme/api", n: 5 }), say("note.rule.money", { refs: "api#1390" }),
      say("note.rule.deps", { refs }), say("note.rule.other", { refs })]);
    expect(rows_[2]!.querySelector(".row-sub")).toHaveTextContent(`src/a.py:1 ${say("note.more", { n: 4 })}`);
    // a note with no day says its kind and leaves the day's column empty
    expect(rows_[2]!.querySelector(".note-kind")?.textContent).toBe(tr["note.kind.security"]);
    expect(rows_[2]!.querySelector(".row-date")?.textContent).toBe("");
    expect(rows_[3]!.querySelector(".row-sub")).toBeNull();
    // advice is not marked: the mark is the critical ones', and only theirs
    expect((crafted as { tone?: string }[]).map((note) => note.tone)).toEqual(["crit", "crit", "crit", "warn", "info", "warn"]);
    expect(rows_.map((row) => row.querySelector(".mark")?.className ?? null))
      .toEqual(["mark critical", "mark critical", "mark critical", null, null, null]);
  });

  it("draws a finding without its lines where the server has no such read, and on its place where GitHub gave no sentence", async () => {
    const none: Recorded = { ...findingSentences, body: { ...findingSentences.body, items: [{ finding_ref: LEAD.finding_ref, sentence: null }] } };
    const { services } = world({ reply: (one) => {
      if (one.path.includes("/github/finding-lines")) return new Response("{}", { status: 404, headers: { "content-type": "application/problem+json" } });
      return one.path.includes("/github/finding-sentences") ? none : undefined;
    } });
    show("/a/21/home", services);
    const region = await notes();
    const place = `${LEAD.file}:${LEAD.line}`;
    expect(await within(region).findByRole("heading", { name: place })).toBeInTheDocument();
    const block = region.querySelector<HTMLElement>(".finding")!;
    // the place is the heading here, so the line under it says the class and the category and not the place again
    expect([...block.querySelectorAll(".finding-place > span")].map((one) => one.textContent)).toEqual([tr["class.blocking"], "güvenlik"]);
    expect(block.querySelector(".finding-place .mono")).toBeNull();
    expect(block.querySelector(".code")).toBeNull();
    expect(within(region).queryByRole("alert")).not.toBeInTheDocument();
    expect(within(block).getByRole("link", { name: `${tr["finding.open"]} ${tr["menu.newTab"]}` })).toBeInTheDocument();
  });

  it("opens a comment on GitHub and nowhere else, whatever address the answer carries", async () => {
    expect([githubAddress("https://github.com/acme/api/pull/1#discussion_r2"), githubAddress(null)])
      .toEqual(["https://github.com/acme/api/pull/1#discussion_r2", null]);
    for (const address of ["javascript:alert(1)", "http://github.com/acme/api/pull/1", "https://github.com.evil.example/x",
                           "https://evil.example/https://github.com/", "//github.com/acme", " https://github.com/acme", "data:text/html,x"]) {
      expect(githubAddress(address), address).toBeNull();
      const forged: Recorded = { ...criticalUnchanged, body: { ...criticalUnchanged.body,
        items: [{ ...LEAD, comment_url: address }, ...criticalUnchanged.body.items.slice(1)] } };
      const { services } = world({ reply: (one) => (/\/findings\?/.test(one.path) ? forged : undefined) });
      const view = show("/a/21/home", services);
      const region = await notes();
      expect(await within(region).findByRole("heading", { name: SENTENCE })).toBeInTheDocument();
      expect(region.querySelector(".finding a"), address).toBeNull();
      view.unmount();
    }
  });

  it("draws no lines for a finding whose file GitHub gave no text for, and asks about no finding when none merged critical", async () => {
    const unread: Recorded = { ...findingLines, body: { ...findingLines.body, items: [{ ...findingLines.body.items[0]!, excerpt: null }] } };
    const some = world({ reply: (one) => (one.path.includes("/github/finding-lines") ? unread : undefined) });
    const view = show("/a/21/home", some.services);
    expect(await within(await notes()).findByRole("heading", { name: SENTENCE })).toBeInTheDocument();
    expect((await notes()).querySelector(".code")).toBeNull();
    view.unmount();
    const { services, asked: list } = world({ reply: (one) => (one.path.includes("/dashboard") ? quiet : undefined) });
    show("/a/21/home", services);
    const region = await notes();
    expect(region.querySelector(".lead")).toBeNull();
    expect((await within(region).findAllByRole("listitem")).length).toBeGreaterThan(0);
    expect(list.filter((one) => /\/findings\?|\/github\/finding-/.test(one.path))).toEqual([]);
  });

  it("is not drawn where it has nothing to say, and says so while the history is still being read", async () => {
    for (const body of [{ ...homeNotes.body, notes: { items: [], reading: false } }, { ...homeNotes.body, notes: null }]) {
      const { services, asked: list } = world({ reply: (one) => (one.path.includes("/dashboard") ? quiet : withHome(body)(one)) });
      const view = show("/a/21/home", services);
      await rows();
      // the notes were asked for and answered: what is not there now is not on its way
      await waitFor(() => expect(list.filter((one) => /\/home\?days=/.test(one.path))).toHaveLength(1));
      await new Promise((settled) => setTimeout(settled, 20));
      expect(screen.queryByRole("region", { name: tr["notes.title"] })).not.toBeInTheDocument();
      view.unmount();
    }
    const reading = { ...homeNotes.body, notes: { items: [], reading: true } };
    const { services } = world({ reply: (one) => (one.path.includes("/dashboard") ? quiet : withHome(reading)(one)) });
    show("/a/21/home", services);
    expect(await within(await notes()).findByRole("status")).toHaveTextContent(tr["notes.reading"]);
  });

  it("keeps its lead and says the notes could not be read, without taking the page down", async () => {
    const { services } = world({ reply: (one) => (/\/home\?days=/.test(one.path)
      ? new Response("{}", { status: 503, headers: { "content-type": "application/problem+json" } }) : undefined) });
    show("/a/21/home?days=7", services);
    const region = await notes();
    expect(await within(region).findByRole("alert")).toHaveTextContent(tr["load.failed"]);
    expect(within(region).getByRole("heading", { name: say("notes.lead", { n: week.body.critical_merged_unchanged }) })).toBeInTheDocument();
    expect(region).toHaveTextContent(say("notes.sub", { days: 7 }));
    expect(await stage()).toBeInTheDocument();
  });
});
