import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { DiaryShipped, ShippedRelease } from "../api/types";
import { dayOf } from "../i18n/numbers";
import { tr } from "../i18n/tr";
import { show, world } from "../test/console";
import apiShipped from "../test/fixtures/repo_api_shipped_30.json";
import docsShipped from "../test/fixtures/repo_docs_shipped_7.json";
import memberShipped from "../test/fixtures/repo_member_shipped_30.json";
import webShipped from "../test/fixtures/repo_web_shipped_30.json";
import type { Recorded } from "../test/server";
import { bareRefOf } from "./RepoNotes";
import { RELEASES_SHOWN } from "./Shipped";

const say = (key: keyof typeof tr, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((words, [name, value]) => words.replaceAll(`{${name}}`, String(value)), tr[key] as string);
const bodyOf = (recorded: { body: unknown }) => recorded.body as DiaryShipped;
const itemsOf = (recorded: { body: unknown }) => bodyOf(recorded).releases?.items ?? [];
const card = () => screen.findByRole("region", { name: tr["shipped.title"] });
const rowsOf = (region: HTMLElement) => [...region.querySelectorAll<HTMLElement>("li.shipped-row")];
const only = (answer: Recorded) => (one: { path: string }) => (one.path.includes("/diary/shipped") ? answer : undefined);
/** A length a style holds as a percentage, as a number. */
const percentIn = (length: string | undefined) => Number.parseFloat(/([\d.]+)%/.exec(length ?? "")?.[1] ?? "NaN");
const counted = (one: ShippedRelease) => say(one.whole ? "shipped.count" : "shipped.count.period", { n: one.records, fixes: one.fixes });

describe("what shipped, on a repository's screen", () => {
  it("draws the newest releases, each with its day, what it carried and the newest changes in diffox's sentences", async () => {
    const { services, asked } = world();
    show("/a/21/repos/acme/web", services);
    const region = await card();
    const items = itemsOf(webShipped);
    expect(items.length).toBeGreaterThan(RELEASES_SHOWN);
    const rows = rowsOf(region);
    expect(rows).toHaveLength(RELEASES_SHOWN);
    items.slice(0, RELEASES_SHOWN).forEach((one, at) => {
      const row = rows[at];
      expect(row?.querySelector(".shipped-tag")?.textContent).toBe(`${one.tag}${dayOf(one.day)}`);
      expect(row?.querySelector(".shipped-count")?.textContent).toBe(counted(one));
      const lines = [...(row?.querySelectorAll(".shipped-line") ?? [])];
      expect(lines.map((line) => line.querySelector(".shipped-says")?.textContent)).toEqual(one.newest.map((change) => change.headline));
      expect(lines.map((line) => line.querySelector(".shipped-by")?.textContent)).toEqual(one.newest.map((change) => `${bareRefOf(change)}, ${change.author}`));
      expect(lines.map((line) => line.querySelector(".shipped-kind")?.textContent)).toEqual(one.newest.map((change) => tr[`repolog.kind.${change.kind as "fix"}`]));
      expect(within(row as HTMLElement).getByRole("link")).toHaveTextContent(say("shipped.more", { n: one.changes - one.newest.length }));
      expect(within(row as HTMLElement).getByRole("link")).toHaveAttribute("href", "/a/21/log?days=30&repo=acme%2Fweb");
    });
    expect(new Set(items.slice(0, RELEASES_SHOWN).flatMap((one) => one.newest.map((change) => change.kind))).size).toBeGreaterThan(1);
    // how many more releases the period holds, and where they are
    const all = region.querySelector(".shipped-all a");
    expect(all).toHaveTextContent(say("shipped.releases.more", { n: bodyOf(webShipped).releases!.total - RELEASES_SHOWN }));
    expect(all).toHaveAttribute("href", "/a/21/log?days=30&repo=acme%2Fweb");
    // every release drawn is whole: nothing is said of "this period"
    expect(items.slice(0, RELEASES_SHOWN).every((one) => one.whole)).toBe(true);
    expect(region).not.toHaveTextContent("Bu dönemden");
    expect(region).not.toHaveTextContent(tr["shipped.waiting"]);
    expect(asked.map((one) => one.path)).toContain("/api/v1/installations/21/diary/shipped?days=30&repository=acme%2Fweb");
    // the card stands above the health
    const health = await screen.findByRole("region", { name: tr["repo.health.title"] });
    expect(region.compareDocumentPosition(health) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("draws a bar as long as what a release carried against the busiest row, the fixes dark", async () => {
    const { services } = world();
    show("/a/21/repos/acme/web", services);
    const rows = rowsOf(await card());
    const shown = itemsOf(webShipped).slice(0, RELEASES_SHOWN);
    const most = Math.max(...shown.map((one) => one.records));
    shown.forEach((one, at) => {
      const bar = rows[at]?.querySelector<HTMLElement>(".shipped-bar");
      expect(percentIn(bar?.style.width)).toBeCloseTo((one.records / most) * 100, 3);
      expect([...(bar?.querySelectorAll<HTMLElement>("i") ?? [])].map((part) => [part.className, part.style.flexGrow])).toEqual(
        [["kind-fix", String(one.fixes)], ["kind-rest", String(one.records - one.fixes)]]);
    });
    expect(shown.every((one) => one.fixes > 0 && one.fixes < one.records)).toBe(true);
  });

  it("puts the changes no release has carried yet above the releases, and draws no fix part where none was a fix", async () => {
    const { services } = world();
    show("/a/21/repos/acme/api", services);
    const region = await card();
    const body = bodyOf(apiShipped);
    const rows = rowsOf(region);
    expect(body.waiting).toMatchObject({ records: 1, fixes: 0 });
    expect(rows[0]?.querySelector(".shipped-tag")?.textContent).toBe(tr["shipped.waiting"]);
    expect(rows[0]?.querySelector(".shipped-count")?.textContent).toBe(say("shipped.count", { n: 1, fixes: 0 }));
    expect(rows[0]?.querySelector(".shipped-says")?.textContent).toBe(body.waiting?.newest[0]?.headline);
    expect(within(rows[0] as HTMLElement).queryByRole("link")).toBeNull();
    expect(rows).toHaveLength(1 + RELEASES_SHOWN);
    expect(rows[1]?.querySelector(".shipped-tag")?.textContent).toBe(`${itemsOf(apiShipped)[0]?.tag}${dayOf(itemsOf(apiShipped)[0]?.day ?? "")}`);
    for (const row of rows) expect([...row.querySelectorAll(".shipped-bar i")].map((part) => part.className)).toEqual(["kind-rest"]);
    // the busiest row sets the scale, and the waiting one is drawn against it
    const most = Math.max(1, ...itemsOf(apiShipped).slice(0, RELEASES_SHOWN).map((one) => one.records));
    expect(percentIn(rows[0]?.querySelector<HTMLElement>(".shipped-bar")?.style.width)).toBeCloseTo((1 / most) * 100, 3);
  });

  it("says a count is of this period where the server says it is not whole, and why", async () => {
    const { services } = world({ reply: only(docsShipped) });
    show("/a/21/repos/acme/api?days=7", services);
    const region = await card();
    const items = itemsOf(docsShipped);
    expect(items.map((one) => [one.tag, one.records, one.whole])).toEqual([["v4", 1, true], ["v3", 1, false], ["v2", 0, false], ["v1", 0, false]]);
    const rows = rowsOf(region);
    expect(rows.map((row) => row.querySelector(".shipped-count")?.textContent)).toEqual(items.map(counted));
    expect(rows[0]?.querySelector(".shipped-count")?.textContent).toBe(say("shipped.count", { n: 1, fixes: 0 }));
    expect(rows[1]?.querySelector(".shipped-count")?.textContent).toBe(say("shipped.count.period", { n: 1, fixes: 0 }));
    expect(region.querySelector(".shipped-note")?.textContent).toBe(tr["shipped.period.note"]);
    // a release that carried none of the period's changes draws no bar and no sentence
    expect(rows[2]?.querySelector(".shipped-bar")).toBeNull();
    expect(rows[2]?.querySelectorAll(".shipped-line")).toHaveLength(0);
    expect(region.querySelector(".shipped-all")).toBeNull();
    expect(within(region).queryAllByRole("link")).toHaveLength(0);
  });

  it("names a release without a tag by its commit, and a change without an author by its reference alone", async () => {
    // SHAPED BY HAND from the recording: the newest release as a release pull request leaves it (no tag), its first change
    // by nobody the diary could name.
    const items = itemsOf(webShipped);
    const first = items[0];
    if (first === undefined || first.newest[0] === undefined) throw new Error("the recording holds a release with changes");
    const shaped: Recorded = { ...webShipped, body: { ...webShipped.body, releases: { ...webShipped.body.releases, items: [
      { ...first, tag: null, newest: [{ ...first.newest[0], author: null, kind: null }, ...first.newest.slice(1)] }, ...items.slice(1)] } } };
    const { services } = world({ reply: only(shaped) });
    show("/a/21/repos/acme/web", services);
    const row = rowsOf(await card())[0];
    expect(row?.querySelector(".shipped-tag")?.textContent).toBe(`${first.sha.slice(0, 7)}${dayOf(first.day)}`);
    expect(row?.querySelector(".shipped-by")?.textContent).toBe(bareRefOf(first.newest[0]));
    expect(row?.querySelector(".shipped-kind")?.textContent).toBe("");
  });

  it("is read over the period the page is read over, and its links keep it", async () => {
    const { services, asked } = world();
    show("/a/21/repos/acme/api?days=90", services);
    const region = await card();
    expect(asked.map((one) => one.path)).toContain("/api/v1/installations/21/diary/shipped?days=90&repository=acme%2Fapi");
    expect(region.querySelector(".shipped-all a")).toHaveAttribute("href", "/a/21/log?days=90&repo=acme%2Fapi");
  });

  it("is not drawn where the repository shipped nothing in the period, nor where its read failed", async () => {
    const { services, asked } = world();
    show("/a/22/repos/beta/site", services);
    await screen.findByRole("region", { name: tr["repo.health.title"] });
    await waitFor(() => expect(asked.some((one) => one.path.includes("/diary/shipped"))).toBe(true));
    // its one change is no release's: a repository that cuts no release is not said to be waiting for one
    expect(bodyOf(memberShipped)).toMatchObject({ releases: { total: 0 }, waiting: { records: 1 } });
    expect(screen.queryByRole("region", { name: tr["shipped.title"] })).toBeNull();
    const failing = world({ reply: (one) => (one.path.includes("/diary/shipped") ? new Response("{}", { status: 500 }) : undefined) });
    show("/a/21/repos/acme/web", failing.services);
    await screen.findAllByRole("region", { name: tr["repo.files.title"] });
    await waitFor(() => expect(failing.asked.some((one) => one.path.includes("/diary/shipped"))).toBe(true));
    expect(screen.queryByRole("region", { name: tr["shipped.title"] })).toBeNull();
  });
});
