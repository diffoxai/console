import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { AttentionItem, DiarySummary } from "../api/types";
import { dayOf } from "../i18n/numbers";
import { tr } from "../i18n/tr";
import { show, world } from "../test/console";
import apiSummary from "../test/fixtures/repo_api_summary_30.json";
import critical from "../test/fixtures/repo_api_summary_30_critical.json";
import hot from "../test/fixtures/repo_hot_summary_30.json";
import hotRow from "../test/fixtures/repo_hot_row_30.json";
import memberSummary from "../test/fixtures/repo_member_summary_30.json";
import webSummary from "../test/fixtures/repo_web_summary_30.json";
import type { Asked } from "../test/server";
import { bareRefOf, graveOf, noteAddress, NOTE_NAMED, wordsOf } from "./RepoNotes";

const say = (key: keyof typeof tr, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((words, [name, value]) => words.replaceAll(`{${name}}`, String(value)), tr[key] as string);
const itemsOf = (recorded: { body: unknown }) => (recorded.body as DiarySummary).attention ?? [];
const one = (recorded: { body: unknown }, rule: string): AttentionItem => {
  const item = itemsOf(recorded).find((note) => note.rule === rule);
  if (item === undefined) throw new Error(`the recording holds no ${rule} note`);
  return item;
};
const notes = () => screen.findByRole("region", { name: tr["repo.notes.title"] });

describe("a note's words", () => {
  it("names the changes that tripped a rule about paths, and the files they touched", () => {
    const agent = one(webSummary, "agent");
    expect(agent.changes.count).toBeGreaterThan(NOTE_NAMED);
    const [a, b] = agent.changes.newest.map(bareRefOf);
    expect(wordsOf(agent)).toEqual({
      title: say("note.rule.agent", { refs: say("note.refs.more", { a: a ?? "", b: b ?? "", n: agent.changes.count - NOTE_NAMED }) }),
      mono: agent.files.slice(0, NOTE_NAMED).join(", "), sub: "",
    });
    expect(agent.files).toHaveLength(2);
    const schema = one(apiSummary, "schema");
    expect(schema.changes.count).toBe(2);
    expect(wordsOf(schema).title).toBe(say("note.rule.schema", { refs: schema.changes.newest.map(bareRefOf).join(", ") }));
    expect(wordsOf(one(webSummary, "deploy")).title).toContain(tr["note.rule.deploy"].replace("{refs} ", ""));
    expect(wordsOf(one(hot, "money")).title).toContain(tr["note.rule.money"].replace("{refs} ", ""));
  });

  it("says how many files more than it names", () => {
    // SHAPED BY HAND: the recorded note with two more files than it names.
    const agent = one(webSummary, "agent");
    const more = { ...agent, files: [...agent.files, "CLAUDE.md", ".cursorrules"] };
    expect(wordsOf(more).mono).toBe(agent.files.slice(0, NOTE_NAMED).join(", "));
    expect(wordsOf(more).sub).toBe(say("note.files.more", { n: 2 }));
  });

  it("names a change by its pull request, or by its commit where it has none, and never by its repository", () => {
    expect(bareRefOf({ pr: 1378, sha: "1412945aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" })).toBe("#1378");
    expect(bareRefOf({ pr: null, sha: "1412945aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" })).toBe("1412945");
  });

  it("says how many critical findings merged as they were, and on which changes", () => {
    const item = one(critical, "critical");
    expect(item.figures["findings"]).toBe(3);
    expect(item.changes.count).toBe(1);
    expect(wordsOf(item)).toEqual({
      title: say("notes.lead", { n: 3 }), mono: bareRefOf(item.changes.newest[0] ?? { pr: null, sha: "" }), sub: tr["repo.note.critical"],
    });
  });

  it("says both shares where the tested share fell, as whole percents half up, and how many changes merged untested", () => {
    const item = one(hot, "untested");
    expect(item.figures["cur_pct"]).toBeCloseTo(7.69, 2);
    expect(wordsOf(item)).toEqual({
      title: tr["repo.note.untested"], mono: "",
      sub: say("repo.note.untested.sub", { before: "%100", now: "%8", n: item.changes.count }),
    });
    // SHAPED BY HAND: a share at exactly a half rounds up, and one the server did not give is a dash
    expect(wordsOf({ ...item, figures: { ...item.figures, cur_pct: 12.5, prev_pct: null } }).sub).toBe(say("repo.note.untested.sub", { before: "—", now: "%13", n: item.changes.count }));
  });

  it("names the most changed and most fixed file by its own name, with its path and its counts", () => {
    const item = one(hot, "hotspot");
    expect(wordsOf(item)).toEqual({
      title: say("repo.note.hotspot", { file: "charge.py" }), mono: "src/billing/charge.py",
      sub: say("repo.note.hotspot.sub", { n: 12, fixes: 6 }),
    });
    expect(item.figures).toMatchObject({ changes: 12, fixes: 6 });
  });

  it("says a rule it has no words for as a rule that was tripped, with its changes", () => {
    // SHAPED BY HAND: the recorded note under a rule a later server may add.
    const item = { ...one(apiSummary, "schema"), rule: "licence" };
    expect(wordsOf(item).title).toBe(say("note.rule.other", { refs: item.changes.newest.map(bareRefOf).join(", ") }));
  });
});

describe("where a note leads", () => {
  it("is the repository's log over the span the note looked at, narrowed to its rule", () => {
    const agent = one(webSummary, "agent");
    expect(agent.see).toEqual({ timeline: { rule: "agent", path: null, days: 7 } });
    expect(noteAddress(agent, 21, "acme/web", 30)).toBe("/a/21/log?days=7&repo=acme%2Fweb&rule=agent");
    const item = one(critical, "critical");
    expect(item.see).toHaveProperty("change");
    expect(noteAddress(item, 21, "acme/api", 30)).toBe("/a/21/log?days=30&repo=acme%2Fapi&rule=critical");
  });

  it("is the log whole for a trend over files, which no one change trips", () => {
    expect(noteAddress(one(hot, "untested"), 21, "acme/hot", 90)).toBe("/a/21/log?days=90&repo=acme%2Fhot");
    expect(noteAddress(one(hot, "hotspot"), 21, "acme/hot", 30)).toBe("/a/21/log?days=30&repo=acme%2Fhot");
  });
});

describe("a note's gravity", () => {
  it("is the server's five in words of their own, and no word for one the console does not know", () => {
    const item = one(hot, "hotspot");
    const words = (["security", "attention", "quality", "advice", "info"] as const).map((severity) => graveOf({ ...item, severity }));
    expect(words).toEqual([
      tr["repo.note.grave.security"], tr["repo.note.grave.attention"], tr["repo.note.grave.quality"], tr["repo.note.grave.advice"], tr["repo.note.grave.info"],
    ]);
    expect(new Set(words).size).toBe(5);
    expect(graveOf({ ...item, severity: "urgent" as AttentionItem["severity"] })).toBe("");
  });
});

describe("the notes of a repository's screen", () => {
  it("draws the diary's notes in the server's order, each with its day and a link to its changes", async () => {
    const { services, asked } = world();
    show("/a/21/repos/acme/web", services);
    const region = await notes();
    const items = itemsOf(webSummary);
    expect(items.map((item) => item.rule)).toEqual(["agent", "schema", "deploy"]);
    const rows = [...region.querySelectorAll("li.note")];
    expect(rows.map((row) => row.querySelector(".row-title")?.textContent)).toEqual(items.map((item) => wordsOf(item).title));
    expect(rows.map((row) => row.querySelector(".row-date")?.textContent)).toEqual(items.map((item) => dayOf(item.day)));
    expect(within(region).getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(items.map((item) => noteAddress(item, 21, "acme/web", 30)));
    expect(rows[0]?.querySelector(".row-sub .mono")?.textContent).toBe(wordsOf(items[0] as AttentionItem).mono);
    expect(items.every((item) => item.severity === "attention")).toBe(true);
    expect(rows.map((row) => row.querySelector(".note-kind")?.textContent)).toEqual(items.map(() => tr["repo.note.grave.attention"]));
    expect(rows.map((row) => row.querySelector(".note-kind .mark")?.className)).toEqual(items.map(() => "mark warn"));
    expect(region).toHaveTextContent(tr["repo.notes.sub"]);
    expect(asked.map((a) => a.path)).toContain("/api/v1/installations/21/diary/summary?days=30&repository=acme%2Fweb");
    // the card stands right under the stage, above the health
    const stage = screen.getByRole("region", { name: tr["repo.stage.label"] });
    const health = await screen.findByRole("region", { name: tr["repo.health.title"] });
    expect(stage.compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(region.compareDocumentPosition(health) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("is read over the period the page is read over", async () => {
    const { services, asked } = world();
    show("/a/21/repos/acme/api?days=90", services);
    await screen.findByRole("region", { name: tr["repo.stage.label"] });
    await waitFor(() => expect(asked.map((a) => a.path)).toContain("/api/v1/installations/21/diary/summary?days=90&repository=acme%2Fapi"));
    expect(asked.map((a) => a.path).filter((path) => path.includes("/diary/summary"))).toHaveLength(1);
  });

  it("says how grave each note is in a word beside its mark: a security matter in orange, advice in blue", async () => {
    const reply = (asked: Asked) => (asked.path.includes("/diary/summary") ? hot : asked.path.includes("/diary/repositories") ? hotRow : undefined);
    const { services } = world({ reply });
    show("/a/21/repos/acme/hot", services);
    const region = await notes();
    const rows = [...region.querySelectorAll("li.note")];
    expect(itemsOf(hot).map((item) => [item.rule, item.severity])).toEqual([["money", "attention"], ["untested", "quality"], ["hotspot", "advice"]]);
    expect(rows.map((row) => row.querySelector(".note-kind")?.textContent)).toEqual([
      tr["repo.note.grave.attention"], tr["repo.note.grave.quality"], tr["repo.note.grave.advice"],
    ]);
    expect(rows.map((row) => row.querySelector(".note-kind .mark")?.className)).toEqual(["mark warn", "mark warn", "mark info"]);
    // the colour is never all a note says: no dot is left that says it alone
    expect(region.querySelectorAll(".mark")).toHaveLength(3);
    expect(region.querySelectorAll(".dot")).toHaveLength(0);
    expect(rows[1]?.querySelector(".row-sub")?.textContent).toBe(wordsOf(one(hot, "untested")).sub);
    expect(rows[1]?.querySelector(".row-sub .mono")).toBeNull();
    expect(rows[2]?.querySelector(".row-sub")?.textContent).toBe(`src/billing/charge.py, ${say("repo.note.hotspot.sub", { n: 12, fixes: 6 })}`);
    const grave = world({ reply: (asked) => (asked.path.includes("/diary/summary") ? critical : undefined) });
    show("/a/21/repos/acme/api", grave.services);
    await waitFor(() => expect(screen.getAllByRole("region", { name: tr["repo.notes.title"] })).toHaveLength(2));
    const second = screen.getAllByRole("region", { name: tr["repo.notes.title"] })[1];
    expect(second?.querySelector("li.note .note-kind")?.textContent).toBe(tr["repo.note.grave.security"]);
    expect(second?.querySelector("li.note .note-kind .mark")?.className).toBe("mark critical");
    expect(second?.querySelector("li.note .row-title")?.textContent).toBe(say("notes.lead", { n: 3 }));
  });

  it("is not drawn where the diary has nothing to point at, nor while or where its read failed", async () => {
    const { services } = world();
    show("/a/22/repos/beta/site", services);
    await screen.findByRole("region", { name: tr["repo.health.title"] });
    expect(itemsOf(memberSummary)).toHaveLength(0);
    expect(screen.queryByText(tr["repo.notes.title"])).toBeNull();
    const failing = world({ reply: (asked) => (asked.path.includes("/diary/summary") ? new Response("{}", { status: 500 }) : undefined) });
    show("/a/21/repos/acme/web", failing.services);
    await screen.findAllByRole("region", { name: tr["repo.files.title"] });
    expect(screen.queryByText(tr["repo.notes.title"])).toBeNull();
  });
});
