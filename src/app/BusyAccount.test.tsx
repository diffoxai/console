import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { DayFound, DiaryPerson, FindingSummary, PullDay, Timeline } from "../api/types";
import { drawnAs, perSquare, rowsIn, SQUARE_GAP, SQUARE_LEAST } from "../chart/grid";
import { BAR_MOST, findingsPerBarSquare, kindsOf, ROW } from "../findings/bars";
import { findingsPerSquare, columns, ROOM } from "../home/days";
import { changesPerLaneSquare, LANE_ROOM } from "../repo/lanes";
import { changeColumns, changesPerSquare, ROOM as LOG_ROOM } from "../repolog/days";
import { pullColumns, pullsPerSquare, ROOM as PULL_ROOM } from "../reviews/days";
import { personLanes } from "../team/team";
import { tr } from "../i18n/tr";
import { PERSON, show, world } from "../test/console";
import dashboard from "../test/fixtures/dashboard_30.json";
import timeline from "../test/fixtures/diary_timeline_30_all.json";
import findingSummary from "../test/fixtures/findings_summary_30.json";
import person30 from "../test/fixtures/person_30.json";
import summary from "../test/fixtures/pulls_summary_30.json";
import reviews from "../test/fixtures/reviews.json";
import type { Recorded } from "../test/server";

/**
 * What a busy account holds that a quiet one does not: a review still running in the home's last reviews, whose findings
 * nobody has counted yet, and days of a hundred pull requests and more, whose columns of squares would stand several
 * screens tall. Every number here is made up.
 */
const say = (key: keyof typeof tr, values: Record<string, string | number>) =>
  Object.entries(values).reduce((words, [name, value]) => words.replace(`{${name}}`, String(value)), tr[key] as string);
const copy = <T,>(recorded: T): T => JSON.parse(JSON.stringify(recorded)) as T;

describe("a review whose findings nobody counted yet", () => {
  it("is a row of the home's last reviews like any other, and takes nothing down", async () => {
    const running = copy(reviews as Recorded);
    const items = (running.body as { items: { state: string; findings: unknown }[] }).items;
    items[0]!.state = "running";
    items[0]!.findings = null;
    const { services } = world({ reply: (asked) => (/\/reviews\?days=\d+$/.test(asked.path) ? running : undefined) });
    show("/a/21/home", services);
    const card = await screen.findByRole("region", { name: tr["recent.title"] });
    expect(await within(card).findByText(tr["recent.state.running"])).toBeInTheDocument();
    expect(within(card).getAllByRole("link").length).toBeGreaterThan(1);
    expect(screen.queryByText(tr["crash.title"])).toBeNull();
  });
});

describe("how many of a thing a square stands for", () => {
  it("is one while the stacks fit, and the fewest that make them fit past that", () => {
    expect(perSquare([[3, 2], [10, 0]], 12)).toBe(1);
    expect(perSquare([[30, 0]], 12)).toBe(3);
    expect(perSquare([[300, 1]], 42)).toBe(8);
    expect(perSquare([], 12)).toBe(1);
  });

  it("rounds each kind up on its own, so one of anything is a square", () => {
    expect(drawnAs(1, 8)).toBe(1);
    expect(drawnAs(16, 8)).toBe(2);
    expect(drawnAs(17, 8)).toBe(3);
    expect(drawnAs(0, 8)).toBe(0);
    // a lone critical among three hundred still stands
    const each = perSquare([[1, 300]], 42);
    expect(drawnAs(1, each) + drawnAs(300, each)).toBeLessThanOrEqual(42);
    expect(drawnAs(1, each)).toBe(1);
  });

  it("counts the rows the smallest square leaves in a room", () => {
    expect(rowsIn(336)).toBe(Math.floor(336 / (SQUARE_LEAST + SQUARE_GAP)));
    expect(rowsIn(1)).toBe(1);
  });
});

describe("a busy account's charts", () => {
  /** The recorded summary with its last day holding `n` clean pull requests and one that merged with a critical. */
  function busy(n: number): Recorded {
    const one = copy(summary as Recorded);
    const days = (one.body as { by_day: PullDay[] }).by_day;
    days[days.length - 1]!.by_ending = { open: 0, closed: 0, critical: 1, unchanged: 0, fixed: 0, clean: n, not_run: 0, unread: 0 };
    return one;
  }

  it("keep the reviews chart within its room, say what a square stands for, and count every pull request", async () => {
    const answer = busy(300);
    const each = pullsPerSquare(pullColumns((answer.body as { by_day: PullDay[] }).by_day));
    expect(each).toBeGreaterThan(1);
    const { services } = world({ reply: (asked) => (/\/pulls\/summary\?/.test(asked.path) ? answer : undefined) });
    const drawn = show("/a/21/reviews", services);
    expect(await screen.findByText(say("pulls.note.each", { n: each }))).toBeInTheDocument();
    const up = drawn.container.querySelector<HTMLElement>(".chart-up");
    expect(up).not.toBeNull();
    // NEVER TALLER THAN ITS ROOM, and its squares are still squares: under 8 px they read as dots
    expect(Number.parseFloat(up!.style.height)).toBeLessThanOrEqual(PULL_ROOM + SQUARE_GAP);
    expect(Number.parseFloat(drawn.container.querySelector<HTMLElement>(".chart")?.style.getPropertyValue("--most") ?? "NaN")).toBeGreaterThanOrEqual(8);
    // every critical one is still a square, in its own colour, however many a square stands for
    const cols = pullColumns((answer.body as { by_day: PullDay[] }).by_day);
    expect(up!.querySelectorAll(".sq.critical").length).toBe(cols.reduce((n, col) => n + drawnAs(col.kinds.critical, each), 0));
    expect(cols[cols.length - 1]!.kinds.critical).toBe(1);
    // the label counts pull requests, not squares
    const clean = cols.reduce((n, col) => n + col.kinds.clean, 0);
    expect(clean).toBeGreaterThan(300);
    expect(screen.getByRole("img").getAttribute("aria-label")).toContain(`${clean} `);
  });

  it("draw a square a pull request where they fit, and say so", async () => {
    const { services } = world();
    show("/a/21/reviews", services);
    expect(await screen.findByText(tr["pulls.note"])).toBeInTheDocument();
  });

  it("keep the home chart within its room on both sides of its line", () => {
    const days = copy((dashboard as Recorded).body as { by_day: DayFound[] }).by_day;
    const cols = columns(days);
    expect(findingsPerSquare(cols)).toBe(1);
    const last = cols[cols.length - 1]!;
    const heavy = cols.map((col) => (col === last ? { ...col, fixed: 200, critical: 1, same: 150 } : col));
    const each = findingsPerSquare(heavy);
    expect(each).toBeGreaterThan(1);
    expect(drawnAs(200, each)).toBeLessThanOrEqual(rowsIn(ROOM.up));
    expect(drawnAs(1, each) + drawnAs(150, each)).toBeLessThanOrEqual(rowsIn(ROOM.down));
    // AND THE SIDE BELOW THE LINE ON ITS OWN: few fixed, many that merged as they were
    const below = cols.map((col) => (col === last ? { ...col, fixed: 2, critical: 1, same: 300 } : col));
    const under = findingsPerSquare(below);
    expect(under).toBeGreaterThan(1);
    expect(drawnAs(1, under) + drawnAs(300, under)).toBeLessThanOrEqual(rowsIn(ROOM.down));
  });
});

describe("a busy account's other stages", () => {
  /** A busy account's findings, made up: 620 of them in eight categories, 360 of them correctness, ONE of those merged
   *  unchanged with a critical, and two categories of two findings each. */
  function busyFindings(): Recorded {
    const one = copy(findingSummary as Recorded);
    (one.body as FindingSummary).by_category = [
      { category: "correctness", caught: 360, changed: 70, unchanged: 50, unchanged_blocking: 1, open: 210 },
      { category: "reliability", caught: 160, changed: 40, unchanged: 20, unchanged_blocking: 0, open: 80 },
      { category: "security", caught: 40, changed: 12, unchanged: 4, unchanged_blocking: 0, open: 20 },
      { category: "tests", caught: 28, changed: 8, unchanged: 4, unchanged_blocking: 0, open: 12 },
      { category: "maintainability", caught: 18, changed: 4, unchanged: 4, unchanged_blocking: 0, open: 8 },
      { category: "documentation", caught: 10, changed: 3, unchanged: 1, unchanged_blocking: 0, open: 5 },
      { category: "api", caught: 2, changed: 0, unchanged: 0, unchanged_blocking: 0, open: 2 },
      { category: "performance", caught: 2, changed: 1, unchanged: 0, unchanged_blocking: 0, open: 1 },
    ];
    return one;
  }

  it("keep every findings row within its squares, say what a square stands for, and count every finding", async () => {
    const answer = busyFindings();
    const categories = (answer.body as FindingSummary).by_category ?? [];
    const each = findingsPerBarSquare(categories);
    expect(each).toBeGreaterThan(1);
    // THE FEWEST THAT FIT: one fewer a square and some row would be longer than its squares
    const longest = (per: number) => Math.max(...categories.map((one) => ROW.reduce((n, kind) => n + drawnAs(kindsOf(one)[kind], per), 0)));
    expect(longest(each)).toBeLessThanOrEqual(BAR_MOST);
    expect(longest(each - 1)).toBeGreaterThan(BAR_MOST);
    const { services } = world({ reply: (asked) => (/\/findings\/summary\?/.test(asked.path) ? answer : undefined) });
    show("/a/21/findings", services);
    const region = await screen.findByRole("region", { name: tr["stage.findings"] });
    expect(await within(region).findByText(say("stage.note.each", { n: each }))).toBeInTheDocument();
    expect(region).not.toHaveTextContent(tr["stage.note"]);
    const rows = [...region.querySelectorAll(".bars > li")];
    expect(rows).toHaveLength(categories.length);
    rows.forEach((row, at) => {
      const squares = row.querySelectorAll(".mark.bar").length;
      // two findings are still a square, and no row is longer than its squares
      expect(squares).toBeGreaterThan(0);
      expect(squares).toBeLessThanOrEqual(BAR_MOST);
      // the count beside a row and its label are every finding of it, not its squares
      expect(row.querySelector(".bar-count")?.textContent).toBe(String(categories[at]?.caught));
      expect(row.getAttribute("aria-label")).toContain(` ${categories[at]?.caught} `);
    });
    expect(rows[0]?.querySelectorAll(".mark.bar")).toHaveLength(longest(each));
    // the one critical among three hundred and sixty is still a square, in its own colour
    expect(rows[0]?.querySelectorAll(".mark.bar.critical")).toHaveLength(1);
  });

  it("draw a square a finding where every row fits, and say so", async () => {
    const categories = (findingSummary.body as unknown as FindingSummary).by_category ?? [];
    expect(findingsPerBarSquare(categories)).toBe(1);
    const { services } = world();
    show("/a/21/findings", services);
    const region = await screen.findByRole("region", { name: tr["stage.findings"] });
    expect(await within(region).findByText(tr["stage.note"])).toBeInTheDocument();
    expect(region.querySelectorAll(".mark.bar")).toHaveLength(categories.reduce((n, one) => n + one.caught, 0));
  });

  /** The recorded repository log with its last day holding `n` more changes and one that merged with a critical, and
   *  the day before it `wanting` more that tripped a rule: A STACK MOSTLY OF WHAT WANTS A LOOK, which counts as well. */
  function busyLog(n: number, wanting: number): Recorded {
    const one = copy(timeline as Recorded);
    const body = one.body as Timeline;
    const day = body.window?.to ?? "";
    const like = body.dots?.[0];
    if (like === undefined || day === "") throw new Error("the recording holds a dot and a window");
    const before = new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    body.dots = [
      ...(body.dots ?? []),
      ...Array.from({ length: wanting }, (_, at) => ({ ...like, sha: `deps${at}`.padStart(40, "d"), day: before, at: `${before}T10:00:00Z`, attention: ["deps" as const] })),
      ...Array.from({ length: n }, (_, at) => ({ ...like, sha: `busy${at}`.padStart(40, "e"), day, at: `${day}T10:00:00Z`, attention: [] })),
      { ...like, sha: "critical".padStart(40, "e"), day, at: `${day}T11:00:00Z`, attention: ["critical" as const] },
    ];
    return one;
  }

  it("keep the repository log's chart within its room, say what a square stands for, and count every change", async () => {
    const answer = busyLog(300, 400);
    const body = answer.body as Timeline;
    const dots = body.dots ?? [];
    const cols = changeColumns(dots, body.window?.to ?? "", body.window?.days ?? 0, body.history?.since?.slice(0, 10) ?? null);
    const each = changesPerSquare(cols);
    expect(each).toBeGreaterThan(1);
    const { services } = world({ reply: (asked) => (/\/diary\/timeline\?/.test(asked.path) && !asked.path.includes("repository=") ? answer : undefined) });
    const drawn = show("/a/21/log", services);
    const region = await screen.findByRole("region", { name: tr["repolog.label"] });
    expect(await within(region).findByText(say("repolog.note.each", { n: each }))).toBeInTheDocument();
    expect(region).not.toHaveTextContent(tr["repolog.note"]);
    const up = drawn.container.querySelector<HTMLElement>(".chart-up");
    expect(up).not.toBeNull();
    expect(Number.parseFloat(up?.style.height ?? "NaN")).toBeLessThanOrEqual(LOG_ROOM + SQUARE_GAP);
    expect(Number.parseFloat(drawn.container.querySelector<HTMLElement>(".chart")?.style.getPropertyValue("--most") ?? "NaN")).toBeGreaterThanOrEqual(8);
    // every change that wants a look is still a square in its own colour, however many a square stands for
    const last = cols[cols.length - 1];
    // the last day's few are fewer than a square stands for, and still a square of their own
    expect(last?.marks.attention).toBeGreaterThan(0);
    expect(last?.marks.attention).toBeLessThan(each);
    expect(cols[cols.length - 2]?.marks.attention).toBeGreaterThanOrEqual(400);
    expect(up?.querySelectorAll(".sq.critical")).toHaveLength(cols.reduce((n, col) => n + drawnAs(col.marks.attention, each), 0));
    expect(up?.querySelectorAll(".sq").length).toBeLessThan(dots.length);
    // the label counts changes, not squares
    const wanting = cols.reduce((n, col) => n + col.marks.attention, 0);
    expect(within(region).getByRole("img")).toHaveAccessibleName(say("repolog.chart.label", { plain: dots.length - wanting, attention: wanting }));
  });

  it("draw a square a change in the repository log where every day fits, and say so", async () => {
    const quiet = copy(timeline as Recorded);
    const body = quiet.body as Timeline;
    const seen = new Map<string, number>();
    body.dots = (body.dots ?? []).filter((dot) => { const n = (seen.get(dot.day) ?? 0) + 1; seen.set(dot.day, n); return n <= 3; });
    const dots = body.dots;
    expect(changesPerSquare(changeColumns(dots, body.window?.to ?? "", body.window?.days ?? 0, body.history?.since?.slice(0, 10) ?? null))).toBe(1);
    const { services } = world({ reply: (asked) => (/\/diary\/timeline\?/.test(asked.path) && !asked.path.includes("repository=") ? quiet : undefined) });
    show("/a/21/log", services);
    const region = await screen.findByRole("region", { name: tr["repolog.label"] });
    expect(await within(region).findByText(tr["repolog.note"])).toBeInTheDocument();
    expect(region.querySelectorAll(".chart .sq")).toHaveLength(dots.length);
    expect(dots.length).toBeGreaterThan(20);
  });

  it("keep a person's lanes within their room, say what a square stands for, and count every change", async () => {
    const answer = copy(person30 as Recorded);
    const body = answer.body as DiaryPerson;
    const person = body.person;
    const first = person?.repositories[0];
    if (person === null || first === undefined) throw new Error("the recording holds a person with a repository");
    first.by_day[first.by_day.length - 1] = 200;
    const added = 200 - (person30.body.person.repositories[0]?.by_day.at(-1) ?? 0);
    first.changes += added;
    person.changes.current += added;
    const lanes = personLanes(person, body.days ?? []);
    const each = changesPerLaneSquare(lanes);
    expect(each).toBeGreaterThan(1);
    const { services } = world({ reply: (asked) => (/\/diary\/people\/[^/?]+\?days=30$/.test(asked.path) ? answer : undefined) });
    show(`/a/21/team/${PERSON}`, services);
    const region = await screen.findByRole("region", { name: tr["person.stage.label"] });
    expect(await within(region).findByText(say("repolog.note.each", { n: each }))).toBeInTheDocument();
    expect(region).not.toHaveTextContent(tr["repolog.note"]);
    const ups = [...region.querySelectorAll<HTMLElement>(".lane .chart-up")];
    expect(ups).toHaveLength(lanes.length);
    for (const up of ups) expect(Number.parseFloat(up.style.height)).toBeLessThanOrEqual(LANE_ROOM + SQUARE_GAP);
    // ONE SCALE FOR EVERY LANE: the quiet repository is drawn at the busy one's scale too, a lone change still a square
    expect(region.querySelectorAll(".lane .sq")).toHaveLength(lanes.reduce((n, lane) => n + lane.cols.reduce((m, col) => m + drawnAs(col.plain, each), 0), 0));
    expect(region.querySelectorAll(".lane .sq").length).toBeLessThan(person.changes.current);
    expect(within(region).getByRole("img")).toHaveAccessibleName(say("person.chart.label", { n: person.changes.current, repos: person.repositories.length }));
  });

  it("draw a square a change on a person's page and in a repository where they fit, and say so", async () => {
    const body = person30.body as unknown as DiaryPerson;
    expect(changesPerLaneSquare(personLanes(body.person!, body.days ?? []))).toBe(1);
    const { services } = world();
    show(`/a/21/team/${PERSON}`, services);
    const region = await screen.findByRole("region", { name: tr["person.stage.label"] });
    expect(await within(region).findByText(tr["repolog.note"])).toBeInTheDocument();
    await waitFor(() => expect(region.querySelectorAll(".lane .sq")).toHaveLength(body.person!.changes.current));
  });
});
