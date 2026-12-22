import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { DiaryHours, DiaryPeople, PersonRow } from "../api/types";
import { ofThem } from "../i18n/numbers";
import { tr } from "../i18n/tr";
import { cellsOf, stepsOf, strengthOf } from "../repos/figures";
import { byName, offHours } from "../team/team";
import { PERSON, PERSON_SELF, show, world } from "../test/console";
import hours30 from "../test/fixtures/team_hours_30.json";
import people30 from "../test/fixtures/team_people_30.json";
import people7 from "../test/fixtures/team_people_7.json";
import member from "../test/fixtures/team_people_member.json";
import unreadable from "../test/fixtures/team_people_unreadable.json";
import type { Recorded } from "../test/server";

const say = (key: keyof typeof tr, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((words, [name, value]) => words.replaceAll(`{${name}}`, String(value)), tr[key] as string);
const peopleOf = (recorded: { body: unknown }) => {
  const people = (recorded.body as DiaryPeople).people;
  if (people === null) throw new Error("the recording holds people");
  return people;
};
const stage = () => screen.findByRole("region", { name: tr["team.stage.label"] });
const table = () => screen.findByRole("region", { name: tr["team.table.title"] });
const only = (answer: Recorded) => (one: { path: string }) => (one.path.includes("/insights/people") ? answer : undefined);
const kindsSaid = (account: PersonRow) => (["fix", "feat", "rest"] as const).filter((kind) => (account.kinds?.[kind] ?? 0) > 0)
  .map((kind) => say(`team.kind.${kind}`, { n: account.kinds?.[kind] ?? 0 })).join(", ");

describe("the team screen", () => {
  it("says how much of the work three people made, how many changes people and automatic accounts made, and how many people", async () => {
    const { services, asked } = world();
    show("/a/21/team", services);
    const region = await stage();
    const people = peopleOf(people30);
    const focus = people.concentration;
    if (focus === null || focus === undefined) throw new Error("the recording holds a concentration");
    expect(region.querySelector(".stage-label")).toHaveTextContent(say("team.figure.share", { n: 3 }));
    expect(region.querySelector(".stage-figure")?.textContent).toBe(`%${Math.round((focus.share.part / focus.share.whole) * 100)}`);
    expect(region.querySelector(".stage-lines")).toHaveTextContent(say("team.share.over", { whole: focus.share.whole, part: ofThem(focus.share.part) }));
    expect(region.querySelector(".stage-lines")).toHaveTextContent(tr["team.note"]);
    expect([...region.querySelectorAll(".stage-stats > div")].map((one) => one.textContent)).toEqual([
      `${tr["repos.col.changes"]}${people.over}${tr["team.stat.human"]}`, `${tr["team.stat.automatic"]}${people.automatic}`, `${tr["team.stat.people"]}${people.accounts.length}`,
    ]);
    expect(people.automatic).toBeGreaterThan(0);
    expect(people.accounts.length).toBeGreaterThan(3);
    expect(asked.map((one) => one.path)).toContain("/api/v1/installations/21/diary/insights/people?days=30");
  });

  it("draws a row of days a person by name, the rest folded into one row at the end, on the strengths of the busiest day", async () => {
    const { services } = world();
    show("/a/21/team", services);
    const region = await stage();
    const daily = peopleOf(people30).daily;
    if (daily === null || daily === undefined) throw new Error("the recording holds the days");
    const named = byName(daily.accounts.filter((one) => !one.rest));
    const rest = daily.accounts.filter((one) => one.rest);
    expect(rest).toHaveLength(1);
    expect(named.map((one) => one.login)).not.toEqual(daily.accounts.filter((one) => !one.rest).map((one) => one.login));
    const lanes = [...named, ...rest];
    const steps = stepsOf(Math.max(...daily.accounts.flatMap((one) => one.by_day)));
    const rows = [...region.querySelectorAll(".heat-row:not(.dates)")];
    expect(rows.map((row) => row.querySelector(".heat-name")?.textContent)).toEqual(
      lanes.map((one) => `${one.rest ? tr["team.rest"] : one.login}${one.by_day.reduce((n, day) => n + day, 0)}`));
    lanes.forEach((lane, at) => {
      expect([...(rows[at]?.querySelectorAll("i.heat") ?? [])].map((cell) => cell.className)).toEqual(
        cellsOf(daily.days, lane.by_day).map((cell) => `heat h${strengthOf(cell.changes ?? 0, steps)}`));
    });
    expect(region.querySelectorAll("i.heat.h4").length).toBeGreaterThan(0);
    expect(region.querySelector(".stage-key")).toHaveTextContent(tr["team.key.day"]);
    expect(within(region).getByRole("img")).toHaveAccessibleName(say("team.chart.label", { n: lanes.length }));
  });

  it("lists everybody by name with their changes, the kind of work and where, and the automatic accounts under them", async () => {
    const { services } = world();
    show("/a/21/team", services);
    const region = await table();
    const people = peopleOf(people30);
    const rows = [...region.querySelectorAll("tbody tr")];
    const named = byName(people.accounts);
    expect(named.map((one) => one.login)).not.toEqual(people.accounts.map((one) => one.login));
    expect(rows.map((row) => row.querySelector(".person-name")?.textContent)).toEqual(named.map((one) => one.login));
    named.forEach((account, at) => {
      const cells = [...(rows[at]?.querySelectorAll("td") ?? [])];
      expect(cells[0]?.textContent).toBe(String(account.changes));
      expect(cells[1]?.textContent).toBe(kindsSaid(account));
      expect(cells[2]?.textContent).toBe(account.areas.join(", "));
      expect(rows[at]?.querySelector(".tile")?.textContent).toBe((account.login ?? "").slice(0, 1).toUpperCase());
    });
    // a person's part of the work, and their bar against the busiest person's
    const busiest = people.accounts[0];
    if (busiest === undefined || busiest.kinds === undefined) throw new Error("the recording holds the busiest");
    const row = rows[named.indexOf(busiest)];
    expect(Number.parseFloat(row?.querySelector<HTMLElement>(".share-line i")?.style.width ?? "")).toBeCloseTo((busiest.changes / people.over) * 100, 3);
    expect(row?.querySelector<HTMLElement>(".kinds-bar")?.style.width).toBe("100%");
    const other = named.find((one) => one.kinds !== undefined && one.kinds.fix > 0 && one.kinds.feat > 0 && one.kinds.rest > 0 && one !== busiest);
    if (other === undefined || other.kinds === undefined) throw new Error("the recording holds an account with every kind of work");
    const bar = rows[named.indexOf(other)]?.querySelector<HTMLElement>(".kinds-bar");
    expect(Number.parseFloat(bar?.style.width ?? "")).toBeCloseTo((other.changes / busiest.changes) * 100, 3);
    expect([...(bar?.querySelectorAll<HTMLElement>("i") ?? [])].map((part) => [part.className, part.style.flexGrow])).toEqual(
      [["kind-fix", String(other.kinds.fix)], ["kind-feat", String(other.kinds.feat)], ["kind-rest", String(other.kinds.rest)]]);
    // an account whose work is all of one kind draws that one part, and no sliver of another
    expect(busiest.kinds).toMatchObject({ fix: 0, feat: 0 });
    expect([...(row?.querySelectorAll<HTMLElement>(".kinds-bar i") ?? [])].map((part) => part.className)).toEqual(["kind-rest"]);
    expect(region.querySelector("tfoot")?.textContent).toBe(`${tr["team.row.automatic"]}${people.automatic}`);
    expect(region).toHaveTextContent(tr["person.rule"]);
  });

  it("makes a name a door only where the server says this reader may open the page", async () => {
    const { services } = world();
    show("/a/21/team", services);
    const region = await table();
    const people = peopleOf(people30);
    const closed = people.accounts.filter((one) => one.page !== true);
    expect(closed).toHaveLength(1);
    expect(within(region).getAllByRole("link").map((link) => link.getAttribute("href")).sort()).toEqual(
      people.accounts.filter((one) => one.page === true).map((one) => `/a/21/team/${one.login}?days=30`).sort());
    expect(within(region).queryByRole("link", { name: closed[0]?.login ?? "" })).toBeNull();
    expect(within(region).getByText(closed[0]?.login ?? "")).toBeInTheDocument();
    await userEvent.click(within(region).getByRole("link", { name: PERSON }));
    expect(await screen.findByRole("heading", { level: 1, name: PERSON })).toBeInTheDocument();
  });

  it("draws for a member their own name as a door and nobody else's, and people where three or fewer made the work", async () => {
    const { services, asked } = world();
    show("/a/22/team", services);
    const region = await table();
    const people = peopleOf(member);
    expect(people.accounts.map((one) => [one.login, one.page])).toEqual([["someone", false], [PERSON_SELF, true]]);
    expect(within(region).getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([`/a/22/team/${PERSON_SELF}?days=30`]);
    expect(region.querySelector("tfoot")).toBeNull();
    const top = await stage();
    expect(people.concentration).toBeNull();
    expect(top.querySelector(".stage-label")).toHaveTextContent(tr["repos.stat.accounts"]);
    expect(top.querySelector(".stage-figure")?.textContent).toBe("2");
    expect(top.querySelector(".stage-lines")).toHaveTextContent(say("team.people.over", { n: people.over }));
    expect(top.querySelectorAll(".stage-stats > div")[1]?.textContent).toBe(`${tr["team.stat.automatic"]}0`);
    expect(asked.map((one) => one.path)).toContain("/api/v1/installations/22/diary/insights/people?days=30");
  });

  it("says a dash, draws no door and claims no rule for what a server from before these were said does not say", async () => {
    // SHAPED BY HAND: the recorded answer as an older server gives it, without the four things it gained.
    const people = peopleOf(people30);
    const before: Recorded = { ...people30, body: { ...people30.body, people: {
      over: people.over, daily: people.daily, accounts: byName(people.accounts).map((one, at) => ({ login: one.login, changes: one.changes, additions: one.additions, deletions: one.deletions, areas: at === 0 ? [] : one.areas })) } } };
    const { services } = world({ reply: only(before) });
    show("/a/21/team", services);
    const region = await table();
    expect([...region.querySelectorAll("tbody tr td:nth-child(3)")].every((cell) => cell.textContent === "—")).toBe(true);
    // ... and an account whose changes touched no area the diary names says a dash where the areas stand
    const areas = [...region.querySelectorAll("tbody tr td:nth-child(4)")].map((cell) => cell.textContent);
    expect(areas[0]).toBe("—");
    expect(areas.slice(1).every((words) => words !== "—" && words !== "")).toBe(true);
    expect(within(region).queryAllByRole("link")).toHaveLength(0);
    expect(region.querySelector("tfoot")).toBeNull();
    expect(region).not.toHaveTextContent(tr["person.rule"]);
    const top = await stage();
    expect(top.querySelector(".stage-figure")?.textContent).toBe(String(people.accounts.length));
    expect(top.querySelectorAll(".stage-stats > div")[1]?.textContent).toBe(`${tr["team.stat.automatic"]}—`);
  });

  it("draws no share where the server's share is over nothing, and no hours card where no change has an hour", async () => {
    // SHAPED BY HAND: a concentration the server would not send (over nothing), and a week's grid with no change in it.
    const people = peopleOf(people30);
    const over: Recorded = { ...people30, body: { ...people30.body, people: { ...people, concentration: { accounts: 3, share: { part: 0, whole: 0 } } } } };
    const empty: Recorded = { ...hours30, body: { ...hours30.body, hours: { over: 0, grid: Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0)) } } };
    const { services, asked } = world({ reply: (one) => (one.path.includes("/insights/people") ? over : one.path.includes("/insights/hours") ? empty : undefined) });
    show("/a/21/team", services);
    const top = await stage();
    expect(top.querySelector(".stage-figure")?.textContent).toBe(String(people.accounts.length));
    expect(top).not.toHaveTextContent("%");
    await table();
    await waitFor(() => expect(asked.some((one) => one.path.includes("/insights/hours"))).toBe(true));
    await screen.findByText(tr["person.rule"]);
    expect(screen.queryByRole("region", { name: tr["team.hours.title"] })).toBeNull();
  });

  it("draws when the week's changes merge, of everybody together, and says how many in the evening and at the weekend", async () => {
    const { services, asked } = world();
    show("/a/21/team", services);
    const region = await screen.findByRole("region", { name: tr["team.hours.title"] });
    const hours = (hours30.body as DiaryHours).hours;
    if (hours === null) throw new Error("the recording holds the hours");
    const off = offHours(hours.grid);
    expect(region.querySelector(".hours-said")?.textContent).toBe(say("team.hours.sub", { over: hours.over, late: ofThem(off.late), from: 20, weekend: ofThem(off.weekend) }));
    const rows = [...region.querySelectorAll("tbody tr")];
    expect(rows.map((row) => row.querySelector("th")?.textContent)).toEqual(["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"]);
    const steps = stepsOf(Math.max(...hours.grid.flat()));
    rows.forEach((row, day) => {
      expect([...row.querySelectorAll("i.hour")].map((cell) => cell.className)).toEqual((hours.grid[day] ?? []).map((n) => `hour h${strengthOf(n, steps)}`));
    });
    expect(region.querySelectorAll("i.hour")).toHaveLength(7 * 24);
    expect(region.querySelectorAll("i.hour.h4").length).toBeGreaterThan(0);
    expect(rows[5]?.querySelectorAll("i.hour")[9]).toHaveAttribute("title", say("team.hours.cell", { day: "Cmt", hour: "09", n: hours.grid[5]?.[9] ?? -1 }));
    expect(region).toHaveTextContent(tr["team.hours.zone"]);
    expect(asked.map((one) => one.path)).toContain("/api/v1/installations/21/diary/insights/hours?days=30");
  });

  it("reads another period when it is chosen, and its doors keep it", async () => {
    const { services, asked } = world();
    show("/a/21/team", services);
    await stage();
    await userEvent.click(screen.getByRole("link", { name: say("period.days", { n: 7 }) }));
    const week = peopleOf(people7);
    await waitFor(async () => expect((await stage()).querySelectorAll(".stage-stats > div")[0]?.textContent).toBe(`${tr["repos.col.changes"]}${week.over}${tr["team.stat.human"]}`));
    expect(week.over).not.toBe(peopleOf(people30).over);
    expect(asked.map((one) => one.path)).toContain("/api/v1/installations/21/diary/insights/people?days=7");
    expect(asked.map((one) => one.path)).toContain("/api/v1/installations/21/diary/insights/hours?days=7");
    expect(within(await table()).getAllByRole("link")[0]?.getAttribute("href")).toMatch(/\?days=7$/);
  });

  it("says why there is nothing to draw, that nobody made a change, and that the read failed, each as what it is", async () => {
    const silent = world({ reply: only(unreadable) });
    const first = show("/a/22/team", silent.services);
    expect(within(await stage()).getByRole("status")).toHaveTextContent(tr["team.state.unreadable"]);
    expect(screen.queryByRole("region", { name: tr["team.table.title"] })).toBeNull();
    first.unmount();
    // SHAPED BY HAND from the recording: a period in which nobody made a change.
    const nobody: Recorded = { ...people30, body: { ...people30.body, people: { over: 0, automatic: 3, concentration: null, accounts: [], daily: null } } };
    const quiet = world({ reply: only(nobody) });
    const second = show("/a/21/team", quiet.services);
    expect(await screen.findByText(say("team.empty", { days: 30 }))).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: tr["team.stage.label"] })).toBeNull();
    second.unmount();
    let down = true;
    const failing = world({ reply: (one) => (one.path.includes("/insights/people") && down ? new Response("{}", { status: 500 }) : undefined) });
    show("/a/21/team", failing.services);
    const again = await screen.findByRole("button", { name: tr["load.retry"] });
    down = false;
    await userEvent.click(again);
    expect((await stage()).querySelector(".stage-figure")).toBeInTheDocument();
  });

  it("is in the menu, between the repositories and the repository log", async () => {
    const { services } = world();
    show("/a/21/home", services);
    const menu = await screen.findByRole("navigation", { name: tr["frame.nav"] });
    const names = within(menu).getAllByRole("link").map((one) => one.textContent);
    expect(names.slice(names.indexOf(tr["nav.repos"]), names.indexOf(tr["nav.repolog"]) + 1)).toEqual([tr["nav.repos"], tr["nav.team"], tr["nav.repolog"]]);
    await userEvent.click(within(menu).getByRole("link", { name: tr["nav.team"] }));
    expect(await screen.findByRole("heading", { level: 1, name: tr["team.title"] })).toBeInTheDocument();
    expect(within(menu).getByRole("link", { name: tr["nav.team"] })).toHaveAttribute("aria-current", "page");
  });
});
