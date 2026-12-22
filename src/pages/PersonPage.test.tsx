import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { DiaryPerson } from "../api/types";
import { refOf } from "../home/Notes";
import { dayOf } from "../i18n/numbers";
import { tr } from "../i18n/tr";
import { localDay } from "../team/team";
import { PERSON, PERSON_SELF, show, world } from "../test/console";
import person30 from "../test/fixtures/person_30.json";
import person7 from "../test/fixtures/person_7.json";
import person90 from "../test/fixtures/person_90.json";
import memberSelf from "../test/fixtures/person_member_self.json";
import unreadable from "../test/fixtures/person_unreadable.json";
import type { Recorded } from "../test/server";

const say = (key: keyof typeof tr, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((words, [name, value]) => words.replaceAll(`{${name}}`, String(value)), tr[key] as string);
const personOf = (recorded: { body: unknown }) => {
  const person = (recorded.body as DiaryPerson).person;
  if (person === null) throw new Error("the recording holds a person");
  return person;
};
const stage = () => screen.findByRole("region", { name: tr["person.stage.label"] });
const lanes = (region: HTMLElement) => [...region.querySelectorAll(".lane:not(.dates)")];
const only = (answer: Recorded) => (one: { path: string }) => (one.path.includes("/diary/people/") ? answer : undefined);

describe("a person's own page", () => {
  it("says what the person merged, how that stands against the period before, and what kind of work it was", async () => {
    const { services, asked } = world();
    show(`/a/21/team/${PERSON}`, services);
    const region = await stage();
    const person = personOf(person30);
    if (person.changes.previous === null) throw new Error("the recording compares");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(PERSON);
    expect(region.querySelector(".stage-figure")?.textContent).toBe(String(person.changes.current));
    expect(region.querySelector(".stage-lines")).toHaveTextContent(say("repos.delta.up", { days: 30, n: person.changes.current - person.changes.previous }));
    expect([...region.querySelectorAll(".stage-stats > div")].map((one) => one.textContent)).toEqual([
      `${tr["repo.lane.fix"]}${person.kinds.fix}`, `${tr["repo.lane.feat"]}${person.kinds.feat}`, `${tr["repo.lane.rest"]}${person.kinds.rest}`,
    ]);
    expect(new Set(Object.values(person.kinds)).size).toBe(3);
    const window = (person30.body as DiaryPerson).window;
    expect(screen.getByText(`${dayOf(window?.from ?? "")} – ${dayOf(window?.to ?? "")}`, { exact: false }).textContent).toBe(
      `${dayOf(window?.from ?? "")} – ${dayOf(window?.to ?? "")}, ${person.repositories.map((one) => one.repository.full_name).join(", ")}`);
    expect(asked.map((one) => one.path)).toContain(`/api/v1/installations/21/diary/people/${PERSON}?days=30`);
  });

  it("draws a square a change in a lane a repository, with a tick a day the diary holds", async () => {
    const { services } = world();
    show(`/a/21/team/${PERSON}`, services);
    const region = await stage();
    const person = personOf(person30);
    expect(person.repositories).toHaveLength(2);
    // a lane is named by the repository's own name, and the whole name is its title
    expect(lanes(region).map((lane) => lane.querySelector(".lane-name")?.textContent)).toEqual(person.repositories.map((one) => `${one.repository.full_name.split("/")[1]}${one.changes}`));
    expect(lanes(region).map((lane) => lane.querySelector(".lane-name > span")?.getAttribute("title"))).toEqual(person.repositories.map((one) => one.repository.full_name));
    expect(lanes(region).map((lane) => lane.querySelectorAll(".sq").length)).toEqual(person.repositories.map((one) => one.changes));
    expect(region.querySelectorAll(".lanes .sq.critical")).toHaveLength(0);
    for (const lane of lanes(region)) {
      expect(lane.querySelectorAll(".tick")).toHaveLength(30);
      expect(lane.querySelectorAll(".tick[data-off-record]")).toHaveLength(0);
    }
    expect(within(region).getByRole("img")).toHaveAccessibleName(say("person.chart.label", { n: person.changes.current, repos: 2 }));
  });

  it("draws a person in more repositories than the room of three in three lanes: the two busiest, and the others", async () => {
    // THE RECORDING, IN SIX REPOSITORIES: its two, and four more of a change each on its first day
    const one = JSON.parse(JSON.stringify(person30)) as Recorded & { body: DiaryPerson };
    const person = personOf(one);
    const first = person.repositories[0];
    if (first === undefined) throw new Error("the recording holds a repository");
    const more = ["docs", "maps", "auth", "events"].map((name, at) => ({
      repository: { repository_id: 900 + at, full_name: `acme/${name}` }, changes: 1, by_day: first.by_day.map((_n, day) => (day === 0 ? 1 : 0)),
    }));
    person.repositories = [...person.repositories, ...more];
    person.changes.current += more.length;
    const { services } = world({ reply: only(one) });
    show(`/a/21/team/${PERSON}`, services);
    const region = await stage();
    expect(lanes(region)).toHaveLength(3);
    expect(lanes(region).map((lane) => lane.querySelector(".lane-name")?.textContent)).toEqual([
      ...person.repositories.slice(0, 2).map((repo) => `${repo.repository.full_name.split("/")[1]}${repo.changes}`), `${say("person.lane.others", { n: 4 })}4`,
    ]);
    expect(lanes(region)[2]?.querySelector(".lane-name > span")?.getAttribute("title")).toBe(more.map((repo) => repo.repository.full_name).join(", "));
    // the four changes of the others stand in one column of their lane, and every change is drawn once
    expect(lanes(region)[2]?.querySelectorAll(".sq")).toHaveLength(4);
    expect(region.querySelectorAll(".lanes .sq")).toHaveLength(person.changes.current);
    // the chart's words still count every repository
    expect(within(region).getByRole("img")).toHaveAccessibleName(say("person.chart.label", { n: person.changes.current, repos: 6 }));
  });

  it("tells what the person did in diffox's sentences, each with its kind, where it is and its day", async () => {
    const { services } = world();
    show(`/a/21/team/${PERSON}`, services);
    const region = await screen.findByRole("region", { name: tr["person.said.title"] });
    const person = personOf(person30);
    const lines = [...region.querySelectorAll(".shipped-line")];
    expect(lines).toHaveLength(person.newest.length);
    expect(lines.map((line) => line.querySelector(".shipped-says")?.textContent)).toEqual(person.newest.map((change) => change.headline));
    expect(lines.map((line) => line.querySelector(".shipped-by")?.textContent)).toEqual(person.newest.map((change) => `${refOf(change)}, ${dayOf(localDay(change.at, 0))}`));
    expect(lines.map((line) => line.querySelector(".shipped-kind")?.textContent)).toEqual(person.newest.map((change) => tr[`repolog.kind.${change.kind as "fix"}`]));
    expect(new Set(person.newest.map((change) => change.repository.full_name)).size).toBe(2);
    const more = within(region).getByRole("link");
    expect(more).toHaveTextContent(say("person.said.more", { n: person.changes.current - person.newest.length }));
    expect(more).toHaveAttribute("href", "/a/21/log?days=30");
  });

  it("writes a change's day in the account's working zone", async () => {
    // SHAPED BY HAND from the recording: the same answer of an account that works three hours east of UTC, its newest
    // change merged at half past ten in the evening, UTC: the next day there.
    const person = personOf(person30);
    const first = person.newest[0];
    if (first === undefined) throw new Error("the recording names a change");
    const body = person30.body as DiaryPerson;
    const east: Recorded = { ...person30, body: { ...body, window: { ...body.window, utc_offset_minutes: 180 },
      person: { ...person, newest: [{ ...first, at: "2026-12-05T22:30:00Z" }, ...person.newest.slice(1)] } } };
    const { services } = world({ reply: only(east) });
    show(`/a/21/team/${PERSON}`, services);
    const region = await screen.findByRole("region", { name: tr["person.said.title"] });
    expect(region.querySelector(".shipped-by")?.textContent).toBe(`${refOf(first)}, 6 Ara`);
  });

  it("shows where the person works, a bar an area, the fixes dark", async () => {
    const { services } = world();
    show(`/a/21/team/${PERSON}`, services);
    const region = await screen.findByRole("region", { name: tr["person.areas.title"] });
    const areas = personOf(person30).areas;
    const rows = [...region.querySelectorAll(".places > li")];
    expect(rows.map((row) => row.textContent)).toEqual(areas.map((one) =>
      `${one.area}${say("repo.changes", { n: one.changes })}${one.fixes > 0 ? say("repo.files.fixes", { n: one.fixes }) : tr["repo.files.noFix"]}`));
    const most = Math.max(...areas.map((one) => one.changes));
    areas.forEach((one, at) => {
      const bar = rows[at]?.querySelector<HTMLElement>(".place-bar");
      expect(Number.parseFloat(bar?.style.width ?? "")).toBeCloseTo((one.changes / most) * 100, 3);
      expect([...(bar?.querySelectorAll<HTMLElement>("i") ?? [])].map((part) => [part.className, part.style.flexGrow])).toEqual(
        [...(one.fixes > 0 ? [["kind-fix", String(one.fixes)]] : []), ...(one.changes - one.fixes > 0 ? [["kind-rest", String(one.changes - one.fixes)]] : [])]);
    });
    expect(areas.some((one) => one.fixes === one.changes)).toBe(true);
    expect(areas.some((one) => one.fixes > 0 && one.fixes < one.changes)).toBe(true);
  });

  it("leads back to the team with the period, to the person on GitHub, and says who may see such a page", async () => {
    const { services } = world();
    show(`/a/21/team/${PERSON}?days=90`, services);
    await stage();
    expect(screen.getByRole("link", { name: tr["person.back"] })).toHaveAttribute("href", "/a/21/team?days=90");
    const out = within(screen.getByRole("main")).getByRole("link", { name: new RegExp(tr["repo.github"]) });
    expect(out).toHaveAttribute("href", `https://github.com/${PERSON}`);
    expect(out).toHaveAttribute("rel", "noreferrer");
    expect(screen.getByText(`${tr["person.rule"]} ${tr["person.rule.findings"]}`)).toBeInTheDocument();
    // ninety days is as far as the diary was read: nothing is compared, and a column is a week
    expect(personOf(person90).changes.previous).toBeNull();
    expect(await stage()).toHaveTextContent(say("repos.delta.none", { days: 90 }));
    expect(lanes(await stage())[0]?.querySelectorAll(".tick")).toHaveLength(13);
  });

  it("says a fall against the period before when another period is chosen", async () => {
    const { services, asked } = world();
    show(`/a/21/team/${PERSON}`, services);
    await stage();
    await userEvent.click(screen.getByRole("link", { name: say("period.days", { n: 7 }) }));
    const week = personOf(person7);
    if (week.changes.previous === null) throw new Error("the recording compares");
    expect(week.changes.previous).toBeGreaterThan(week.changes.current);
    await waitFor(async () => expect((await stage()).querySelector(".stage-figure")?.textContent).toBe(String(week.changes.current)));
    expect(await stage()).toHaveTextContent(say("repos.delta.down", { days: 7, n: week.changes.previous - week.changes.current }));
    expect(asked.map((one) => one.path)).toContain(`/api/v1/installations/21/diary/people/${PERSON}?days=7`);
    expect(screen.getByRole("link", { name: tr["person.back"] })).toHaveAttribute("href", "/a/21/team?days=7");
  });

  it("draws a member's own page, with no tick for a day the diary does not hold", async () => {
    const { services } = world();
    show(`/a/22/team/${PERSON_SELF}`, services);
    const region = await stage();
    const person = personOf(memberSelf);
    expect(person.changes).toEqual({ current: 1, previous: null });
    expect(region).toHaveTextContent(say("repos.delta.none", { days: 30 }));
    const lane = lanes(region)[0];
    expect(lane?.querySelectorAll(".tick[data-off-record]")).toHaveLength(27);
    expect(lane?.querySelectorAll(".tick:not([data-off-record])")).toHaveLength(3);
    expect(lane?.querySelectorAll(".sq")).toHaveLength(1);
    // one change: the card names it and leads to the log without counting more
    const said = await screen.findByRole("region", { name: tr["person.said.title"] });
    expect(within(said).getByRole("link")).toHaveTextContent(tr["person.said.log"]);
    // its one area holds no fix: the row says so, and the bar is one tone
    const areas = await screen.findByRole("region", { name: tr["person.areas.title"] });
    expect(person.areas).toEqual([{ area: "src", changes: 1, fixes: 0 }]);
    expect(areas.querySelector(".places > li")?.textContent).toBe(`src${say("repo.changes", { n: 1 })}${tr["repo.files.noFix"]}`);
    expect([...areas.querySelectorAll(".place-bar i")].map((part) => part.className)).toEqual(["kind-rest"]);
  });

  it("says a page that is not theirs to open, or nobody's, is no page, and asks for nothing more", async () => {
    const { services, asked } = world();
    show("/a/22/team/someone", services);
    expect(await screen.findByText(tr["person.none"])).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: tr["person.stage.label"] })).toBeNull();
    expect(screen.queryByRole("button", { name: tr["load.retry"] })).toBeNull();
    expect(within(screen.getByRole("main")).queryByRole("link", { name: new RegExp(tr["repo.github"]) })).toBeNull();
    expect(screen.getByRole("link", { name: tr["person.back"] })).toHaveAttribute("href", "/a/22/team?days=30");
    expect(asked.filter((one) => one.path.includes("/diary/")).map((one) => one.path)).toEqual(["/api/v1/installations/22/diary/people/someone?days=30"]);
    const owner = world();
    show("/a/21/team/nobody-at-all", owner.services);
    await waitFor(() => expect(screen.getAllByText(tr["person.none"])).toHaveLength(2));
  });

  it("says the page could not be read as a failure, and reads it again when asked", async () => {
    let down = true;
    const { services } = world({ reply: (one) => (one.path.includes("/diary/people/") && down ? new Response("{}", { status: 500 }) : undefined) });
    show(`/a/21/team/${PERSON}`, services);
    const again = await screen.findByRole("button", { name: tr["load.retry"] });
    expect(screen.queryByText(tr["person.none"])).toBeNull();
    down = false;
    await userEvent.click(again);
    expect((await stage()).querySelector(".stage-figure")?.textContent).toBe(String(personOf(person30).changes.current));
  });

  it("says why there is nothing to draw where GitHub would not give the list", async () => {
    const { services } = world({ reply: only(unreadable) });
    show(`/a/22/team/${PERSON_SELF}`, services);
    expect(within(await stage()).getByRole("status")).toHaveTextContent(tr["team.state.unreadable"]);
    expect(screen.queryByRole("region", { name: tr["person.said.title"] })).toBeNull();
  });

  it("says a person with no change in the period has none, and draws no card about nothing", async () => {
    // SHAPED BY HAND from the recording: the same account in a period that holds none of their changes, after one that held three.
    const person = personOf(person30);
    const none: Recorded = { ...person30, body: { ...person30.body, person: { ...person, changes: { current: 0, previous: 3 }, kinds: { fix: 0, feat: 0, rest: 0 }, repositories: [], areas: [], newest: [] } } };
    const { services } = world({ reply: only(none) });
    show(`/a/21/team/${PERSON}`, services);
    const region = await stage();
    expect(region.querySelector(".stage-figure")?.textContent).toBe("0");
    expect(region).toHaveTextContent(say("person.empty", { days: 30 }));
    expect(region).toHaveTextContent(say("repos.delta.down", { days: 30, n: 3 }));
    expect(region.querySelector(".lanes")).toBeNull();
    expect(screen.queryByRole("region", { name: tr["person.said.title"] })).toBeNull();
    expect(screen.queryByRole("region", { name: tr["person.areas.title"] })).toBeNull();
  });
});
