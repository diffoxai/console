import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { DiaryRepositories } from "../api/types";
import { tr } from "../i18n/tr";
import { percentOf, pooled } from "../repos/figures";
import { show, world } from "../test/console";
import whole30 from "../test/fixtures/diary_repositories_30.json";
import whole7 from "../test/fixtures/diary_repositories_7.json";
import member from "../test/fixtures/diary_repositories_member.json";
import unreadable from "../test/fixtures/diary_repositories_unreadable.json";
import type { Recorded } from "../test/server";

const say = (key: keyof typeof tr, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((words, [name, value]) => words.replaceAll(`{${name}}`, String(value)), tr[key] as string);
const bodyOf = (recorded: { body: unknown }) => recorded.body as DiaryRepositories;
const card = () => screen.findByRole("region", { name: tr["work.title"] });
const factsOf = (region: HTMLElement) => [...region.querySelectorAll(".fact")].map((fact) => ({
  big: fact.querySelector(".fact-big")?.textContent, label: fact.querySelector(".fact-label")?.textContent,
  note: fact.querySelector(".fact-note")?.textContent, to: fact.getAttribute("href"),
}));
const only = (list: Recorded) => (one: { path: string }) => (one.path.includes("/diary/repositories") ? list : undefined);

describe("the home page's repositories card", () => {
  it("says how many changes merged, how much of the work was a fix and how much of the code came with a test", async () => {
    const { services, asked } = world();
    show("/a/21/home", services);
    const region = await card();
    const body = bodyOf(whole30);
    const rows = body.repositories ?? [];
    const fix = pooled(rows.map((row) => row.fix_share));
    const tested = pooled(rows.map((row) => row.test_share));
    const releases = rows.reduce((n, row) => n + row.releases.count, 0);
    expect(releases).toBeGreaterThan(0);
    expect(factsOf(region)).toEqual([
      { big: String(body.total?.records.current), label: tr["work.changes"], to: "/a/21/repos?days=30",
        note: `${say("repos.sub.count", { n: 2 })}, ${say("repos.stat.people", { n: body.total?.accounts ?? -1 })}, ${say("work.releases", { n: releases })}` },
      { big: "%42", label: tr["work.fix"], note: say("work.over", { part: fix.part, whole: fix.whole }), to: "/a/21/repos?days=30" },
      { big: "%92", label: tr["work.test"], note: say("work.over.code", { part: tested.part, whole: tested.whole }), to: "/a/21/repos?days=30" },
    ]);
    expect([percentOf(fix), percentOf(tested)]).toEqual([42, 92]);
    expect(fix.whole).toBe(body.total?.changes);
    expect(region).toHaveTextContent(tr["work.sub"]);
    expect(asked.map((one) => one.path)).toContain("/api/v1/installations/21/diary/repositories?days=30");
    // it stands under where the findings landed, in the same column
    const where = screen.getByRole("region", { name: tr["where.title"] });
    expect(where.parentElement).toBe(region.parentElement);
    expect(where.compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("is read over the period the page is read over, and its rows lead to the repositories of that period", async () => {
    const { services, asked } = world();
    show("/a/21/home?days=7", services);
    const region = await card();
    expect(factsOf(region)[0]).toMatchObject({ big: String(bodyOf(whole7).total?.records.current), to: "/a/21/repos?days=7" });
    expect(bodyOf(whole7).total?.records.current).not.toBe(bodyOf(whole30).total?.records.current);
    expect(asked.map((one) => one.path)).toContain("/api/v1/installations/21/diary/repositories?days=7");
    await userEvent.click(within(region).getAllByRole("link")[1] as HTMLElement);
    expect(await screen.findByRole("heading", { level: 1, name: tr["repos.title"] })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: say("period.days", { n: 7 }) })).toHaveAttribute("aria-current", "true");
  });

  it("says nothing of releases where none shipped, and a share over one change as what it is", async () => {
    const { services } = world();
    show("/a/22/home", services);
    const region = await card();
    const body = bodyOf(member);
    expect(factsOf(region)).toEqual([
      { big: "1", label: tr["work.changes"], note: `${say("repos.sub.count", { n: 1 })}, ${say("repos.stat.people", { n: 1 })}`, to: "/a/22/repos?days=30" },
      { big: "%0", label: tr["work.fix"], note: say("work.over", { part: 0, whole: 1 }), to: "/a/22/repos?days=30" },
      { big: "%0", label: tr["work.test"], note: say("work.over.code", { part: 0, whole: 1 }), to: "/a/22/repos?days=30" },
    ]);
    expect(body.repositories?.[0]?.releases.count).toBe(0);
  });

  it("says a dash for a share over nothing", async () => {
    // SHAPED BY HAND from the recording: the account's changes were all automatic, so no share has anything under it.
    const rows = (bodyOf(whole30).repositories ?? []).map((row) => ({ ...row, fix_share: { part: 0, whole: 0 }, test_share: { part: 0, whole: 0 } }));
    const bots: Recorded = { ...whole30, body: { ...whole30.body, repositories: rows } };
    const { services } = world({ reply: only(bots) });
    show("/a/21/home", services);
    expect(factsOf(await card()).map((fact) => fact.big)).toEqual([String(bodyOf(whole30).total?.records.current), "—", "—"]);
  });

  it("is not drawn where nothing merged, where the list could not be read, or where its read failed", async () => {
    // SHAPED BY HAND from the recording: an account whose repositories held no change in either period.
    const none: Recorded = { ...whole30, body: { ...whole30.body, repositories: [], quiet: 2, total: { records: { current: 0, previous: 0 }, automatic: 0, changes: 0, accounts: 0 } } };
    for (const list of [none, unreadable]) {
      const quiet = world({ reply: only(list) });
      const drawn = show("/a/21/home", quiet.services);
      await screen.findByRole("region", { name: tr["where.title"] });
      await waitFor(() => expect(quiet.asked.some((one) => one.path.includes("/diary/repositories"))).toBe(true));
      await screen.findByRole("region", { name: tr["recent.title"] });
      expect(screen.queryByRole("region", { name: tr["work.title"] })).toBeNull();
      drawn.unmount();
    }
    const { services, asked } = world({ reply: (one) => (one.path.includes("/diary/repositories") ? new Response("{}", { status: 500 }) : undefined) });
    show("/a/21/home", services);
    await screen.findByRole("region", { name: tr["where.title"] });
    await waitFor(() => expect(asked.some((one) => one.path.includes("/diary/repositories"))).toBe(true));
    await screen.findByRole("region", { name: tr["recent.title"] });
    expect(screen.queryByRole("region", { name: tr["work.title"] })).toBeNull();
  });
});
