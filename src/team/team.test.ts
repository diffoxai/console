import { describe, expect, it } from "vitest";
import type { DiaryHours, DiaryPerson } from "../api/types";
import person30 from "../test/fixtures/person_30.json";
import person90 from "../test/fixtures/person_90.json";
import memberSelf from "../test/fixtures/person_member_self.json";
import hours30 from "../test/fixtures/team_hours_30.json";
import { tr } from "../i18n/tr";
import { byName, localDay, offHours, PERSON_LANES, personAddress, personLanes, teamAddress } from "./team";

const sum = (counts: number[]) => counts.reduce((n, one) => n + one, 0);
type Person = NonNullable<DiaryPerson["person"]>;
type Repository = Person["repositories"][number];
const recorded = (one: { body: unknown }): { person: Person; days: string[] } => {
  const body = one.body as DiaryPerson;
  if (body.person === null || body.days === null) throw new Error("the recording holds a person");
  return { person: body.person, days: body.days };
};
/** The recorded person in the repositories given, as `northwind/<name>`, each with its own days. */
const inRepositories = (repositories: { name: string; byDay: (number | null)[] }[]): Person => {
  const { person } = recorded(person30);
  const all: Repository[] = repositories.map((one, at) => ({
    repository: { repository_id: 500 + at, full_name: `northwind-labs/${one.name}` },
    changes: sum(one.byDay.map((n) => n ?? 0)), by_day: one.byDay,
  }));
  return { ...person, repositories: all, changes: { ...person.changes, current: sum(all.map((one) => one.changes)) } };
};
const daysOf = (n: number, at: (day: number) => number | null) => Array.from({ length: n }, (_none, day) => at(day));

describe("the team's order", () => {
  it("is the alphabet's, without case, a number by its value, and nobody last", () => {
    const names = (logins: (string | null)[]) => byName(logins.map((login) => ({ login }))).map((one) => one.login);
    expect(names(["zed", null, "Bea", "dev-10", "anna", "dev-2"])).toEqual(["anna", "Bea", "dev-2", "dev-10", "zed", null]);
    expect(names([null, "b", "a"])).toEqual(["a", "b", null]);
  });

  it("does not move the list it was given", () => {
    const given = [{ login: "b" }, { login: "a" }];
    byName(given);
    expect(given.map((one) => one.login)).toEqual(["b", "a"]);
  });
});

describe("the hours of the week", () => {
  const grid = (hours30.body as DiaryHours).hours?.grid ?? [];

  it("count the evening from twenty and the weekend as Saturday and Sunday", () => {
    expect(grid).toHaveLength(7);
    const off = offHours(grid);
    expect(off.late).toBe(sum(grid.map((day) => sum(day.slice(20)))));
    expect(off.weekend).toBe(sum(grid[5] ?? []) + sum(grid[6] ?? []));
    expect(off.late).toBeGreaterThan(0);
    expect(off.weekend).toBeGreaterThan(off.late);
    expect(sum(grid.map((day) => day[19] ?? 0))).toBeGreaterThan(0);
    expect(sum(grid[4] ?? [])).toBeGreaterThan(0);
  });

  it("counts one late on a Saturday in both", () => {
    // SHAPED BY HAND: one change in a week of none, at 21:00 on a Saturday
    const one = Array.from({ length: 7 }, (_day, day) => Array.from({ length: 24 }, (_hour, hour) => (day === 5 && hour === 21 ? 1 : 0)));
    expect(offHours(one)).toEqual({ late: 1, weekend: 1 });
  });
});

describe("a change's day", () => {
  it("is read in the account's working zone, off the instant", () => {
    expect(localDay("2026-12-05T22:30:00Z", 0)).toBe("2026-12-05");
    expect(localDay("2026-12-05T22:30:00Z", 180)).toBe("2026-12-06");
    expect(localDay("2026-12-06T02:00:00Z", -480)).toBe("2026-12-05");
  });
});

describe("a person's lanes", () => {
  it("are a lane a repository, a column a day, with every change once", () => {
    const body = person30.body as DiaryPerson;
    if (body.person === null || body.days === null) throw new Error("the recording holds a person");
    const lanes = personLanes(body.person, body.days);
    expect(lanes.map((lane) => [lane.name, lane.whole, lane.total])).toEqual(body.person.repositories.map((one) => [
      one.repository.full_name.split("/")[1], one.repository.full_name, one.changes,
    ]));
    expect(lanes.map((lane) => lane.name)).toEqual(["web", "api"]);
    expect(lanes).toHaveLength(2);
    for (const lane of lanes) {
      expect(lane.cols).toHaveLength(30);
      expect(sum(lane.cols.map((col) => col.plain))).toBe(lane.total);
      expect(lane.cols.every((col) => col.attention === 0 && col.onRecord === true)).toBe(true);
    }
    expect(sum(lanes.map((lane) => lane.total))).toBe(body.person.changes.current);
  });

  it("are a column a week over ninety days", () => {
    const body = person90.body as DiaryPerson;
    if (body.person === null || body.days === null) throw new Error("the recording holds a person");
    const lanes = personLanes(body.person, body.days);
    expect(lanes[0]?.cols).toHaveLength(13);
    expect(sum(lanes[0]?.cols.map((col) => col.plain) ?? [])).toBe(body.person.repositories[0]?.changes);
  });

  it("keep a day the diary does not hold off the record", () => {
    const body = memberSelf.body as DiaryPerson;
    if (body.person === null || body.days === null) throw new Error("the recording holds a person");
    const lane = personLanes(body.person, body.days)[0];
    expect(body.person.repositories[0]?.by_day.slice(0, 27)).toEqual(Array.from({ length: 27 }, () => null));
    expect(lane?.cols.map((col) => col.onRecord)).toEqual([...Array.from({ length: 27 }, () => false), true, true, true]);
    expect(lane?.cols.map((col) => col.plain).slice(27)).toEqual([0, 0, 1]);
  });
});

describe("a person's lanes, past the room of three", () => {
  const { days } = recorded(person30);
  const busy = (n: number) => daysOf(days.length, (day) => (day % 3 === 0 ? n : 0));

  it("keep a lane for each of the busiest and one for all the others, whatever order they came in", () => {
    const person = inRepositories([
      { name: "docs", byDay: busy(1) }, { name: "web", byDay: busy(4) }, { name: "maps", byDay: daysOf(days.length, (day) => (day === 2 ? 2 : 0)) },
      { name: "api", byDay: busy(3) }, { name: "auth", byDay: daysOf(days.length, (day) => (day === 2 ? 1 : day === 29 ? 5 : 0)) },
    ]);
    const lanes = personLanes(person, days);
    expect(PERSON_LANES).toBe(3);
    expect(lanes).toHaveLength(PERSON_LANES);
    expect(lanes.map((lane) => lane.name)).toEqual(["web", "api", tr["person.lane.others"].replace("{n}", "3")]);
    const others = lanes[2];
    const folded = person.repositories.filter((one) => ["docs", "maps", "auth"].includes(one.repository.full_name.split("/")[1] ?? ""));
    expect(others?.key).toBe("others");
    expect(others?.total).toBe(sum(folded.map((one) => one.changes)));
    // the whole names, busiest first as the lanes are: docs 10, auth 6, maps 2
    expect(others?.whole).toBe("northwind-labs/docs, northwind-labs/auth, northwind-labs/maps");
    // a day of the others is the sum of theirs: day 2 holds maps' 2 and auth's 1, day 29 auth's 5, day 0 docs' 1
    expect(others?.cols[2]?.plain).toBe(3);
    expect(others?.cols[29]?.plain).toBe(5);
    expect(others?.cols[0]?.plain).toBe(1);
    expect(sum(others?.cols.map((col) => col.plain) ?? [])).toBe(others?.total);
    // and every change of the person is drawn once
    expect(sum(lanes.flatMap((lane) => lane.cols.map((col) => col.plain)))).toBe(person.changes.current);
  });

  it("are a lane a repository up to the room of three, with nobody folded", () => {
    const person = inRepositories([{ name: "web", byDay: busy(4) }, { name: "api", byDay: busy(3) }, { name: "docs", byDay: busy(1) }]);
    expect(personLanes(person, days).map((lane) => lane.name)).toEqual(["web", "api", "docs"]);
  });

  it("keep a day of the others off the record only where the diary holds it of none of them", () => {
    const late = daysOf(days.length, (day) => (day < 27 ? null : day === 28 ? 2 : 0));
    const held = daysOf(days.length, (day) => (day === 5 ? 1 : 0));
    const lanes = (rest: (number | null)[][]) =>
      personLanes(inRepositories([{ name: "web", byDay: busy(9) }, { name: "api", byDay: busy(8) }, ...rest.map((byDay, at) => ({ name: `r${at}`, byDay }))]), days);
    // two repositories the diary holds only the last three days of: before them the others' lane is off the record
    const none = lanes([late, late])[2];
    expect(none?.cols.map((col) => col.onRecord)).toEqual([...Array.from({ length: 27 }, () => false), true, true, true]);
    expect(none?.cols.map((col) => col.plain).slice(27)).toEqual([0, 4, 0]);
    // one of them held every day: then every day is on the record, and counts what is held
    const some = lanes([late, held])[2];
    expect(some?.cols.every((col) => col.onRecord === true)).toBe(true);
    expect(some?.cols[5]?.plain).toBe(1);
    expect(some?.cols[28]?.plain).toBe(2);
  });
});

describe("the addresses", () => {
  it("are the team's and a person's, with the period, the login escaped", () => {
    expect(teamAddress(21, 90)).toBe("/a/21/team?days=90");
    expect(personAddress(21, "mona-lisa", 30)).toBe("/a/21/team/mona-lisa?days=30");
    expect(personAddress(21, "a b/c", 7)).toBe("/a/21/team/a%20b%2Fc?days=7");
  });
});
