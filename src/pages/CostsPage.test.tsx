import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Costs } from "../api/types";
import { barsOf, costColumns, KINDS, scaleOf } from "../costs/chart";
import { dollars, stepDollars, sumOf } from "../costs/money";
import { dayOf, percent } from "../i18n/numbers";
import { tr } from "../i18n/tr";
import { BASE, PERSON, PERSON_SELF, show, world } from "../test/console";
import costs30 from "../test/fixtures/costs_30.json";
import costs7 from "../test/fixtures/costs_7.json";
import firstDays from "../test/fixtures/costs_first_days.json";
import unknown from "../test/fixtures/costs_unknown.json";
import unreadable from "../test/fixtures/costs_unreadable.json";
import person30 from "../test/fixtures/costs_person_30.json";
import memberSelf from "../test/fixtures/costs_member_self.json";
import type { Recorded } from "../test/server";

const say = (key: keyof typeof tr, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((words, [name, value]) => words.replaceAll(`{${name}}`, String(value)), tr[key] as string);
const body = (recorded: { body?: unknown }) => recorded.body as Costs;
const whole = <T,>(value: T | null): T => {
  if (value === null) throw new Error("the recording holds it");
  return value;
};
const stage = () => screen.findByRole("region", { name: tr["costs.stage.label"] });
const card = (name: string) => screen.findByRole("region", { name });
const only = (answer: Recorded | Promise<Recorded> | Response) => (one: { path: string }) => (one.path.includes("/costs?") ? answer : undefined);

describe("the cost screen", () => {
  it("says what the period's work cost on the key, at least, how many jobs it was, and its three figures", async () => {
    const { services, asked } = world();
    show("/a/21/costs", services);
    const region = await stage();
    const costs = body(costs30);
    const total = whole(costs.total);
    const kinds = whole(costs.kinds);
    expect(total.at_least).toBe(true);
    expect(region.querySelector(".stage-figure")?.textContent).toBe(`${tr["costs.figure.atLeast"]} ${dollars(whole(total.usd))}`);
    const list = KINDS.filter((kind) => kind !== "summaries" || kinds[kind].n > 0).map((kind) => say(`costs.jobs.${kind}`, { n: kinds[kind].n })).join(", ");
    expect(region.querySelector(".stage-lines")).toHaveTextContent(say("costs.jobs", { n: total.n, list }));
    expect(region.querySelector(".stage-lines")).toHaveTextContent(tr["costs.atLeast.note"]);
    expect(region.querySelector(".stage-lines")).toHaveTextContent(tr["costs.note.day"]);
    const days = whole(costs.by_day);
    expect(region.querySelector(".stage-lines")).toHaveTextContent(say("costs.perDay", { usd: dollars(whole(total.usd) / days.length) }));
    const ultra = whole(costs.products).ultra;
    expect([...region.querySelectorAll(".stage-stats > div")].map((one) => one.textContent)).toEqual([
      `${tr["costs.stat.perReview"]}${say("costs.atLeast", { usd: dollars(whole(kinds.reviews.usd) / kinds.reviews.n) })}${say("costs.stat.reviews", { n: kinds.reviews.n })}`,
      `${tr["costs.product.ultra"]}${say("costs.atLeast", { usd: dollars(whole(ultra.usd)) })}${say("costs.stat.ultra", { n: ultra.n })}`,
      `${say("costs.stat.before", { days: 30 })}—${tr["costs.stat.before.none"]}`,
    ]);
    expect(costs.before).toBeNull();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(tr["costs.title"]);
    expect(screen.getByText(`${dayOf(whole(costs.since))} – ${dayOf(whole(costs.until))}, acme`)).toBeInTheDocument();
    expect(asked.map((one) => one.path)).toContain(`${BASE}/installations/21/costs?days=30`);
  });

  it("names each kind in the key with its own mark and what it cost", async () => {
    const { services } = world();
    show("/a/21/costs", services);
    const region = await stage();
    const kinds = whole(body(costs30).kinds);
    expect([...region.querySelectorAll(".stage-key > span")].map((one) => [one.querySelector("i")?.className, one.textContent])).toEqual(
      KINDS.map((kind) => [`mark cost-mark ${kind}`, say(`costs.key.${kind}`, { usd: sumOf(kinds[kind]) })]));
  });

  it("draws a bar a day on a real scale of dollars, each kind on the one under it", async () => {
    const { services } = world();
    show("/a/21/costs", services);
    const region = await stage();
    const days = whole(body(costs30).by_day);
    const cols = costColumns(days);
    const most = Math.max(...cols.map((col) => KINDS.reduce((sum, kind) => sum + col.kinds[kind], 0)));
    const { step, top } = scaleOf(most);
    const chart = within(region).getByRole("img");
    expect(chart).toHaveAccessibleName(say("costs.chart.label", { n: days.length, most: dollars(most) }));
    expect([...chart.querySelectorAll(".cost-line span")].map((one) => one.textContent)).toEqual(
      Array.from({ length: Math.round(top / step) }, (_, at) => stepDollars(Number(((at + 1) * step).toPrecision(12)))));
    const columns = [...chart.querySelectorAll(".cost-col")];
    expect(columns).toHaveLength(days.length);
    columns.forEach((column, at) => {
      const col = cols[at];
      if (col === undefined) throw new Error("a column per day");
      expect([...column.querySelectorAll("i")].map((bar) => [bar.className, (bar as HTMLElement).style.bottom, (bar as HTMLElement).style.height]))
        .toEqual(barsOf(col, top, 132).map((bar) => [`cost-bar ${bar.kind}`, `${bar.bottom}px`, `${bar.height}px`]));
    });
    expect(chart.querySelectorAll(".cost-bar").length).toBeGreaterThan(2);
    expect(chart.querySelectorAll(".tick.off")).toHaveLength(0);
  });

  it("draws a day before the key off the record, never as a day of nothing, and compares with no period before it", async () => {
    const { services } = world({ reply: only(firstDays as Recorded) });
    show("/a/21/costs?days=7", services);
    const region = await stage();
    const costs = body(firstDays);
    const first = whole(costs.on_key_since).slice(0, 10);
    const off = whole(costs.by_day).filter((day) => day.day < first);
    expect(off.length).toBeGreaterThan(0);
    expect(off.every((day) => KINDS.every((kind) => day[kind] === null))).toBe(true);
    expect(region.querySelectorAll(".tick.off")).toHaveLength(off.length);
    expect(region.querySelector(".stage-lines")).toHaveTextContent(say("costs.since", { date: dayOf(first) }));
    expect(region.querySelector(".stage-lines")).toHaveTextContent(say("costs.perDay", {
      usd: dollars(whole(whole(costs.total).usd) / (whole(costs.by_day).length - off.length)) }));
  });

  it("lists the repositories, the dearest first, with each kind's cost, the whole and its share, and the period's whole under them", async () => {
    const { services } = world();
    show("/a/21/costs", services);
    const region = await card(tr["costs.repos.title"]);
    const costs = body(costs30);
    const rows = whole(costs.repositories);
    const total = whole(costs.total);
    expect([...region.querySelectorAll("thead th")].map((one) => one.textContent)).toEqual([
      tr["costs.col.repository"], ...KINDS.map((kind) => tr[`costs.col.${kind}`]), tr["costs.col.total"], tr["costs.col.share"]]);
    const drawn = [...region.querySelectorAll("tbody tr")];
    expect(drawn.map((row) => row.querySelector("th")?.textContent)).toEqual(rows.map((row) => row.repository.full_name));
    expect(rows.map((row) => row.total.usd)).toEqual([...rows.map((row) => row.total.usd)].sort((a, b) => (b ?? 0) - (a ?? 0)));
    drawn.forEach((row, at) => {
      const one = rows[at];
      if (one === undefined) throw new Error("a row a repository");
      const cells = [...row.querySelectorAll("td")].map((cell) => cell.textContent);
      expect(cells).toEqual([
        ...KINDS.map((kind) => (one[kind].n === 0 ? "—" : `${sumOf(one[kind])}${say(`costs.count.${kind}`, { n: one[kind].n })}`)),
        sumOf(one.total), percent(Math.round((whole(one.total.usd) / whole(total.usd)) * 100)),
      ]);
      expect(within(row as HTMLElement).getByRole("link")).toHaveAttribute("href", `/a/21/repos/${one.repository.full_name}?days=30`);
    });
    expect([...region.querySelectorAll("tfoot td")].map((cell) => cell.textContent)).toEqual([
      ...KINDS.map((kind) => sumOf(whole(costs.kinds)[kind])), sumOf(total), ""]);
  });

  it("names the people in the order of their names, never of their cost, and says what is nobody's by name as what it is", async () => {
    const { services } = world();
    show("/a/21/costs", services);
    const region = await card(tr["costs.people.title"]);
    const costs = body(costs30);
    const people = whole(costs.people);
    const byCost = [...people].sort((a, b) => whole(b.total.usd) - whole(a.total.usd)).map((one) => one.login);
    const byName = [...people].map((one) => one.login).sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
    expect(byCost).not.toEqual(byName);
    const rows = [...region.querySelectorAll("tbody tr")];
    const others = (["automatic", "account", "unnamed"] as const).filter((word) => costs[word] !== null);
    expect(others).toEqual(["automatic", "account", "unnamed"]);
    expect(rows.map((row) => row.querySelector("th")?.textContent)).toEqual([
      ...byName, ...others.map((word) => `${tr[`costs.row.${word}`]}${tr[`costs.row.${word}.sub`]}`)]);
    const first = people.find((one) => one.login === byName[0]);
    if (first === undefined) throw new Error("a person");
    expect(within(rows[0] as HTMLElement).getByRole("link")).toHaveAttribute("href", `/a/21/team/${byName[0]}?days=30`);
    const unnamed = whole(costs.unnamed);
    expect([...(rows.at(-1)?.querySelectorAll("td") ?? [])].map((cell) => cell.textContent)).toEqual([
      say("costs.count.reviews", { n: unnamed.reviews.n }), sumOf(unnamed.reviews), "—", sumOf(unnamed.total)]);
    expect(rows.slice(others.length * -1).every((row) => row.querySelector("a") === null)).toBe(true);
  });

  it("lists the dearest reviews, each opening its review, with its product and its size where the diary read one", async () => {
    const { services } = world();
    show("/a/21/costs", services);
    const region = await card(tr["costs.dear.title"]);
    const dear = whole(body(costs30).dearest);
    const links = within(region).getAllByRole("link");
    expect(links.map((one) => one.getAttribute("href"))).toEqual(dear.map((one) => `/a/21/reviews/${one.review_id}`));
    const sized = dear.find((one) => one.lines !== null && one.files !== null);
    if (sized === undefined) throw new Error("the recording holds a sized review");
    const row = links[dear.indexOf(sized)] as HTMLElement;
    expect(row).toHaveTextContent(`${tr["costs.product.diffox"]}, ${say("costs.dear.lines", { n: sized.lines ?? 0 })}, ${say("costs.dear.files", { n: sized.files ?? 0 })}`);
    expect(row.querySelector(".cost-amount")?.textContent).toBe(dollars(sized.usd));
    const floor = dear.find((one) => one.at_least);
    if (floor === undefined) throw new Error("the recording holds a floor");
    expect((links[dear.indexOf(floor)] as HTMLElement).querySelector(".cost-amount")?.textContent).toBe(say("costs.atLeast", { usd: dollars(floor.usd) }));
  });

  it("splits the reviews by product, each with its share and what one cost on average", async () => {
    const { services } = world();
    show("/a/21/costs", services);
    const region = await card(tr["costs.products.title"]);
    const products = whole(body(costs30).products);
    const reviews = whole(body(costs30).kinds).reviews;
    expect([...region.querySelectorAll("li")].map((one) => one.textContent)).toEqual((["diffox", "ultra"] as const).map((name) =>
      `${tr[`costs.product.${name}`]}${sumOf(products[name])}${percent(Math.round((whole(products[name].usd) / whole(reviews.usd)) * 100))}`
      + say("costs.products.each", { n: products[name].n, usd: dollars(whole(products[name].usd) / products[name].n) })));
  });

  it("reads another period when it is asked, and keeps it in the address", async () => {
    const { services, asked } = world();
    show("/a/21/costs", services);
    await stage();
    await userEvent.click(screen.getByRole("link", { name: say("period.days", { n: 7 }) }));
    await waitFor(() => expect(asked.map((one) => one.path)).toContain(`${BASE}/installations/21/costs?days=7`));
    const region = await stage();
    await waitFor(() => expect(region.querySelector(".stage-figure")?.textContent).toContain(dollars(whole(whole(body(costs7).total).usd))));
  });

  it("says a cost nobody could price as not known, never as $0", async () => {
    const { services } = world({ reply: only(unknown as Recorded) });
    show("/a/21/costs?days=7", services);
    const region = await stage();
    const costs = body(unknown);
    expect(whole(costs.total).usd).toBeNull();
    expect(region.querySelector(".stage-figure")?.textContent).toBe("—");
    expect(region.querySelector(".stage-lines")).toHaveTextContent(tr["costs.atLeast.note"]);
    expect(region.querySelector(".stage-lines")?.textContent).not.toContain(say("costs.perDay", { usd: "" }).trim());
    expect(region.querySelector(".stage-stats > div")?.textContent).toBe(`${tr["costs.stat.perReview"]}—${say("costs.stat.reviews", { n: 1 })}`);
    expect(region.querySelector(".stage-key > span")?.textContent).toBe(say("costs.key.reviews", { usd: "—" }));
    expect([...region.querySelectorAll(".stage-key > span")].slice(1).map((one) => one.textContent)).toEqual(
      [say("costs.key.questions", { usd: "—" }), say("costs.key.scans", { usd: dollars(0) })]);
    expect(region.querySelectorAll(".cost-line")).toHaveLength(0);
    const repos = await card(tr["costs.repos.title"]);
    expect([...repos.querySelectorAll("tbody td")].map((cell) => cell.textContent).slice(-2)).toEqual(["—", "—"]);
    const person = (await card(tr["costs.people.title"])).querySelector("tbody tr");
    expect([...(person?.querySelectorAll("td") ?? [])].map((cell) => cell.textContent)).toEqual(
      [say("costs.count.questions", { n: 1 }), "—", "—", "—"]);
    const products = [...(await card(tr["costs.products.title"])).querySelectorAll("li")].map((one) => one.textContent);
    expect(products).toEqual([`${tr["costs.product.diffox"]}——${say("costs.count.reviews", { n: 1 })}`,
                              `${tr["costs.product.ultra"]}${dollars(0)}—${tr["costs.products.none"]}`]);
  });

  it("says a list GitHub did not give, and draws nothing as a zero", async () => {
    const { services } = world({ reply: only(unreadable as Recorded) });
    show("/a/21/costs", services);
    const region = await stage();
    expect(region).toHaveTextContent(tr["costs.state.unreadable"]);
    expect(region.querySelector(".stage-figure")).toBeNull();
    expect(screen.queryByRole("region", { name: tr["costs.repos.title"] })).not.toBeInTheDocument();
  });

  it("stands on its title and its period while the costs are on their way, in the page's own shape", async () => {
    let arrive: (answer: Recorded) => void = () => undefined;
    const coming = new Promise<Recorded>((resolve) => { arrive = resolve; });
    const { services } = world({ reply: only(coming) });
    show("/a/21/costs", services);
    const title = await screen.findByRole("heading", { level: 1, name: tr["costs.title"] });
    expect(screen.getByRole("navigation", { name: tr["period.label"] })).toBeInTheDocument();
    const shape = screen.getByRole("status", { name: tr["load.working"] });
    expect([shape.querySelectorAll(".sk-stage").length, shape.querySelectorAll(".sk-card").length]).toEqual([1, 2]);
    arrive(costs30 as Recorded);
    expect(await stage()).toBeInTheDocument();
    expect(title).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: tr["load.working"] })).not.toBeInTheDocument();
  });

  it("says a read that failed as a failure, and asks again", async () => {
    let down = true;
    const { services, asked } = world({ reply: (one) => (one.path.includes("/costs?") && down
      ? new Response("{}", { status: 503, headers: { "content-type": "application/problem+json" } }) : undefined) });
    show("/a/21/costs", services);
    expect(await screen.findByRole("alert")).toHaveTextContent(tr["load.failed"]);
    down = false;
    await userEvent.click(screen.getByRole("button", { name: tr["load.retry"] }));
    expect(await stage()).toBeInTheDocument();
    expect(asked.filter((one) => one.path.includes("/costs?")).length).toBeGreaterThan(1);
  });
});

describe("who is shown the costs", () => {
  it("names the screen in the menu of an account the person oversees, and of no other", async () => {
    const { services } = world();
    show("/a/21/home", services);
    const menu = await screen.findByRole("navigation", { name: tr["frame.nav"] });
    const costs = within(menu).getByRole("link", { name: tr["nav.costs"] });
    expect(costs).toHaveAttribute("href", "/a/21/costs");
    const rows = within(menu).getAllByRole("link").map((one) => one.textContent);
    expect(rows.indexOf(tr["nav.costs"])).toBe(rows.indexOf(tr["nav.settings"]) - 1);
  });

  it("names it to no member the owner did not name, and answers their visit as the server does", async () => {
    const { services } = world();
    show("/a/22/costs", services);
    expect(await screen.findByText(tr["costs.forbidden"])).toHaveAttribute("role", "status");
    const menu = screen.getByRole("navigation", { name: tr["frame.nav"] });
    expect(within(menu).queryByRole("link", { name: tr["nav.costs"] })).not.toBeInTheDocument();
    expect(within(menu).getByRole("link", { name: tr["nav.settings"] })).toBeInTheDocument();
  });
});

describe("a person's own cost", () => {
  it("says on their page what their work cost, kind by kind, with the way to the account's costs for whoever reads them", async () => {
    const { services, asked } = world();
    show(`/a/21/team/${PERSON}`, services);
    const region = await card(tr["costs.person.title"]);
    const costs = body(person30);
    const total = whole(costs.total);
    const kinds = whole(costs.kinds);
    expect(region.querySelector(".cost-person-figure")?.textContent).toBe(sumOf(total));
    expect([...region.querySelectorAll(".cost-person-row")].map((one) => one.textContent)).toEqual(
      KINDS.filter((kind) => kinds[kind].n > 0).map((kind) => `${tr[`costs.col.${kind}`]}${say(`costs.count.${kind}`, { n: kinds[kind].n })}${sumOf(kinds[kind])}`));
    expect(within(region).getByRole("link", { name: tr["costs.person.all"] })).toHaveAttribute("href", "/a/21/costs?days=30");
    expect(asked.map((one) => one.path)).toContain(`${BASE}/installations/21/costs?days=30&login=${PERSON}`);
  });

  it("shows a member their own cost, with no way to the account's", async () => {
    const { services } = world();
    show(`/a/22/team/${PERSON_SELF}`, services);
    const region = await card(tr["costs.person.title"]);
    expect(region.querySelector(".cost-person-figure")?.textContent).toBe(sumOf(whole(body(memberSelf).total)));
    expect(within(region).queryByRole("link")).not.toBeInTheDocument();
  });

  it("draws no card where the server says the cost is not the reader's", async () => {
    const { services, asked } = world({ reply: (one) => (one.path.includes("/costs?")
      ? new Response(JSON.stringify({ status: 404, code: "not_found" }), { status: 404, headers: { "content-type": "application/problem+json" } }) : undefined) });
    show(`/a/21/team/${PERSON}`, services);
    await screen.findByRole("region", { name: tr["person.stage.label"] });
    await waitFor(() => expect(asked.some((one) => one.path.includes("/costs?"))).toBe(true));
    await new Promise((settled) => setTimeout(settled, 20));
    expect(screen.queryByRole("region", { name: tr["costs.person.title"] })).not.toBeInTheDocument();
  });
});

describe("the cost screen's arithmetic", () => {
  it("writes dollars as the language does, and more than nothing under half a cent as less than a cent", () => {
    expect([dollars(2.272), dollars(0), dollars(0.004), dollars(1234.5)]).toEqual(["$2,27", "$0,00", "<$0,01", "$1.234,50"]);
    expect([stepDollars(1), stepDollars(0.5), stepDollars(0.05), stepDollars(20)]).toEqual(["$1", "$0,50", "$0,05", "$20"]);
    expect(sumOf({ usd: 1.2, at_least: true })).toBe(say("costs.atLeast", { usd: "$1,20" }));
    expect([sumOf({ usd: null, at_least: true }), sumOf({ usd: 0, at_least: false })]).toEqual(["—", "$0,00"]);
  });

  it("puts the scale's top the fewest steps of 1, 2 or 5 above the dearest column, at most four", () => {
    expect(scaleOf(2.3)).toEqual({ step: 1, top: 3 });
    expect(scaleOf(0.5)).toEqual({ step: 0.2, top: 0.6 });
    expect(scaleOf(4)).toEqual({ step: 1, top: 4 });
    expect(scaleOf(4.01)).toEqual({ step: 2, top: 6 });
    expect(scaleOf(0.002)).toEqual({ step: 0.0005, top: 0.002 });
    for (const most of [0.003, 0.07, 1.2, 9.99, 18, 260, 0.4]) {
      const { step, top } = scaleOf(most);
      expect(top).toBeGreaterThanOrEqual(most);
      expect(top / step).toBeLessThanOrEqual(4.000001);
      expect(top - step).toBeLessThan(most);
    }
  });

  it("stacks a column's kinds from the line up, never draws a cost as nothing, and leaves a pixel between them", () => {
    const col = { from: "2026-12-01", to: "2026-12-01", onRecord: true, kinds: { reviews: 1, questions: 0, scans: 0.001, summaries: 0.5 } };
    expect(barsOf(col, 2, 100)).toEqual([
      { kind: "reviews", bottom: 0, height: 49 }, { kind: "scans", bottom: 50, height: 2 }, { kind: "summaries", bottom: 53, height: 24 }]);
  });

  it("draws a week a column past a month, the last ending today, every day once", () => {
    const days = Array.from({ length: 91 }, (_, at) => ({
      day: `d${String(at).padStart(2, "0")}`, at_least: [], reviews: at < 3 ? null : 1, questions: at < 3 ? null : 0, scans: at < 3 ? null : 0, summaries: at < 3 ? null : 0 }));
    const cols = costColumns(days);
    expect(cols).toHaveLength(13);
    expect(cols.at(-1)?.to).toBe("d90");
    expect(cols.reduce((sum, col) => sum + col.kinds.reviews, 0)).toBe(88);
    expect(cols[0]?.onRecord).toBe(true);
    expect(costColumns(days.slice(0, 3)).every((col) => !col.onRecord)).toBe(true);
  });
});
