import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { fileNameOf } from "../api/client";
import type { NoteChange, ReleaseNotes } from "../api/types";
import { tr } from "../i18n/tr";
import { refOf } from "../repolog/ChangeRows";
import { show, world } from "../test/console";
import notes from "../test/fixtures/diary_release_notes_30.json";
import notesOneRepository from "../test/fixtures/diary_release_notes_30_api.json";
import notesFixes from "../test/fixtures/diary_release_notes_30_fix.json";
import notesUnreadable from "../test/fixtures/diary_release_notes_unreadable.json";
import sheet from "../test/fixtures/reviews_csv.json";
import sheetCut from "../test/fixtures/reviews_csv_cut.json";
import sheetUnreadable from "../test/fixtures/reviews_csv_unreadable.json";
import type { Asked, Recorded } from "../test/server";
import { bareRef, browserSave, NOTE_SECTIONS, releaseNotes, SHEET_NAME } from "./exports";

const say = (key: keyof typeof tr, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((words, [name, value]) => words.replace(`{${name}}`, String(value)), tr[key] as string);
type Notes = NonNullable<ReleaseNotes["notes"]>;
const whole = notes.body.notes as unknown as Notes;
const oneRepository = notesOneRepository.body.notes as unknown as Notes;
const said = () => screen.getByRole("status");
const asks = (all: Asked[], what: string) => all.filter((one) => one.path.includes(what)).map((one) => one.path.replace("/api/v1/installations/21/", ""));
/** A world that answers the two things the server hands over with what is given. */
function exporting(given: { sheet?: Recorded | Response; notes?: Recorded | Response }) {
  const save = vi.fn<(name: string, text: string, type: string) => void>();
  const copy = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  const made = world({
    reply: (one) => {
      if (one.method !== "GET") return undefined;
      if (one.path.includes("/reviews.csv")) return given.sheet;
      if (one.path.includes("/diary/release-notes")) return given.notes;
      return undefined;
    },
  });
  made.services.save = save;
  made.services.copy = copy;
  return { ...made, save, copy };
}

describe("the reviews as a sheet", () => {
  it("hands over the server's own file as it came, under the name the server gave it", async () => {
    const { services, asked, save } = exporting({ sheet });
    show("/a/21/reviews?days=7&repo=acme/web&tab=open&q=basket", services);
    await userEvent.click(await screen.findByRole("button", { name: tr["export.csv"] }));
    await waitFor(() => expect(said()).toHaveTextContent(tr["export.csv.done"]));
    expect(said()).toHaveAttribute("data-tone", "saved");
    // the period, the repository and the search are asked; the list's own tab is not the sheet's to narrow by
    expect(asks(asked, "/reviews.csv")).toEqual(["reviews.csv?days=7&repository=acme%2Fweb&q=basket"]);
    expect(sheet.headers["content-disposition"]).toBe('attachment; filename="diffox-reviews-21-30d.csv"');
    expect(save).toHaveBeenCalledExactlyOnceWith("diffox-reviews-21-30d.csv", sheet.text, sheet.headers["content-type"]);
    expect(sheet.text.split("\r\n")[0]).toMatch(/^review_id,repo,pr,/);
    expect(screen.getByRole("button", { name: tr["export.csv"] })).toBeEnabled();
  });

  it("says a sheet lacks what GitHub did not list, where the server says the list was cut, and only there", async () => {
    expect([sheetCut.headers["diffox-scope-state"], sheet.headers["diffox-scope-state"]]).toEqual(["cut", "ok"]);
    const cut = exporting({ sheet: sheetCut });
    const first = show("/a/21/reviews", cut.services);
    await userEvent.click(await screen.findByRole("button", { name: tr["export.csv"] }));
    await waitFor(() => expect(said()).toHaveTextContent(tr["export.csv.cut"]));
    expect(said()).toHaveAttribute("data-tone", "refused");
    // it is handed over all the same: what was read is in it
    expect(cut.save).toHaveBeenCalledExactlyOnceWith("diffox-reviews-22-30d.csv", sheetCut.text, sheetCut.headers["content-type"]);
    first.unmount();
    // a server that says nothing of the scope: the console claims nothing either way
    const { ["diffox-scope-state"]: _state, ...headers } = sheet.headers;
    const silent = exporting({ sheet: { ...sheet, headers } });
    show("/a/21/reviews", silent.services);
    await userEvent.click(await screen.findByRole("button", { name: tr["export.csv"] }));
    await waitFor(() => expect(said()).toHaveTextContent(tr["export.csv.done"]));
    expect(said()).toHaveAttribute("data-tone", "saved");
    expect(said()).not.toHaveTextContent(tr["export.csv.cut"]);
  });

  it("asks for the whole account's default period where the address asks for nothing", async () => {
    const { services, asked } = exporting({ sheet });
    show("/a/21/reviews", services);
    await userEvent.click(await screen.findByRole("button", { name: tr["export.csv"] }));
    await waitFor(() => expect(said()).toHaveTextContent(tr["export.csv.done"]));
    expect(asks(asked, "/reviews.csv")).toEqual(["reviews.csv?days=30"]);
  });

  it.each([
    ["GitHub did not give the list", sheetUnreadable as Recorded, "export.unreadable"],
    ["the read failed", new Response("{}", { status: 500, headers: { "content-type": "application/json" } }), "export.failed"],
  ] as const)("hands over no file where %s, and says which", async (_why, answer, words) => {
    const { services, save } = exporting({ sheet: answer });
    show("/a/21/reviews", services);
    await userEvent.click(await screen.findByRole("button", { name: tr["export.csv"] }));
    await waitFor(() => expect(said()).toHaveTextContent(tr[words]));
    expect(said()).toHaveAttribute("data-tone", "refused");
    expect(save).not.toHaveBeenCalled();
  });

  it("saves under its own name a sheet the server gave no name, and takes no path for a name", async () => {
    const { ["content-disposition"]: _named, ...headers } = sheet.headers;
    const { services, save } = exporting({ sheet: { ...sheet, headers } });
    show("/a/21/reviews", services);
    await userEvent.click(await screen.findByRole("button", { name: tr["export.csv"] }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save.mock.calls[0]?.[0]).toBe(SHEET_NAME);
    expect([fileNameOf('attachment; filename="a.csv"'), fileNameOf("attachment"), fileNameOf(null)]).toEqual(["a.csv", null, null]);
    expect([fileNameOf('attachment; filename="../a.csv"'), fileNameOf('attachment; filename="a\\\\b.csv"')]).toEqual([null, null]);
  });

  it("hands the browser a file with the name and the text it was given", () => {
    const made: Blob[] = [];
    const urls = { createObjectURL: vi.fn((blob: Blob) => { made.push(blob); return "blob:console/1"; }), revokeObjectURL: vi.fn() };
    vi.stubGlobal("URL", Object.assign(URL, urls));
    const pressed: [string, string][] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function press(this: HTMLAnchorElement) {
      pressed.push([this.download, this.getAttribute("href") ?? ""]);
    });
    browserSave("a.csv", "x,y\r\n", "text/csv; charset=utf-8");
    expect(pressed).toEqual([["a.csv", "blob:console/1"]]);
    expect(made[0]?.type).toBe("text/csv; charset=utf-8");
    expect(made[0]?.size).toBe(5);
    expect(urls.revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:console/1");
    expect(document.querySelector("a[download]")).toBeNull();
    click.mockRestore();
  });
});

describe("the repository log as release notes", () => {
  it("words the server's three sections in its order and its shape, naming each change's repository where there are several", () => {
    const text = releaseNotes(whole, true);
    expect(NOTE_SECTIONS.map((section) => whole[section].length).every((n) => n > 0)).toBe(true);
    const blocks = text.split("\n\n");
    expect(blocks.map((block) => block.split("\n")[0])).toEqual(
      [`## ${tr["export.notes.section.feat"]}`, `## ${tr["export.notes.section.fix"]}`, `## ${tr["export.notes.section.rest"]}`]);
    for (const [index, section] of NOTE_SECTIONS.entries()) {
      expect((blocks[index] ?? "").split("\n").slice(1)).toEqual(whole[section].map((item) => `- ${item.headline} (${refOf(item)})`));
    }
    // the server's own grouping is what is worded: nothing a bot did is among it
    expect(NOTE_SECTIONS.flatMap((section) => whole[section]).some((item) => item.kind === "auto")).toBe(false);
    expect(text.endsWith("\n")).toBe(false);
  });

  it("names a change by its bare number in notes of one repository, and gives no heading to a section that holds nothing", () => {
    expect(oneRepository.fix).toEqual([]);
    const text = releaseNotes(oneRepository, false);
    expect(text.split("\n\n").map((block) => block.split("\n")[0])).toEqual(
      [`## ${tr["export.notes.section.feat"]}`, `## ${tr["export.notes.section.rest"]}`]);
    const first = oneRepository.feat[0] as NoteChange;
    expect(text.split("\n")[1]).toBe(`- ${first.headline} (${bareRef(first)})`);
    expect([bareRef({ pr: 12, sha: "abcdef1234" }), bareRef({ pr: null, sha: "abcdef1234" })]).toEqual(["#12", "abcdef1"]);
  });

  it("copies the notes of what the list is narrowed to, and says how many changes they hold", async () => {
    const { services, asked, copy } = exporting({ notes: notesFixes });
    show("/a/21/log?days=30&repo=acme/api&kind=fix&q=cart&rule=agent", services);
    await userEvent.click(await screen.findByRole("button", { name: tr["export.notes"] }));
    const fixes = notesFixes.body.notes as unknown as Notes;
    await waitFor(() => expect(said()).toHaveTextContent(say("export.notes.done", { n: fixes.fix.length })));
    expect(asks(asked, "/diary/release-notes")).toEqual(["diary/release-notes?days=30&repository=acme%2Fapi&kind=fix&rule=agent&q=cart"]);
    expect(copy).toHaveBeenCalledExactlyOnceWith(releaseNotes(fixes, false));
    expect(fixes.feat.length + fixes.rest.length).toBe(0);
  });

  it("names every change's repository in notes of the whole account", async () => {
    const { services, asked, copy } = exporting({ notes });
    show("/a/21/log", services);
    await userEvent.click(await screen.findByRole("button", { name: tr["export.notes"] }));
    await waitFor(() => expect(copy).toHaveBeenCalledTimes(1));
    expect(asks(asked, "/diary/release-notes")).toEqual(["diary/release-notes?days=30"]);
    expect(copy).toHaveBeenCalledExactlyOnceWith(releaseNotes(whole, true));
    const n = NOTE_SECTIONS.reduce((sum, section) => sum + whole[section].length, 0);
    expect(said()).toHaveTextContent(say("export.notes.done", { n }));
  });

  it("copies nothing where there is nothing to note, the list was not given, or the clipboard is kept shut, and says which", async () => {
    // THE RECORDED NOTES EMPTIED: a period nobody merged anything in
    const empty = exporting({ notes: { ...notes, body: { ...notes.body, notes: { feat: [], fix: [], rest: [] } } } });
    const first = show("/a/21/log", empty.services);
    await userEvent.click(await screen.findByRole("button", { name: tr["export.notes"] }));
    await waitFor(() => expect(said()).toHaveTextContent(tr["export.notes.none"]));
    expect(empty.copy).not.toHaveBeenCalled();
    first.unmount();
    expect(notesUnreadable.body.notes).toBeNull();
    const silent = exporting({ notes: notesUnreadable });
    const second = show("/a/21/log", silent.services);
    await userEvent.click(await screen.findByRole("button", { name: tr["export.notes"] }));
    await waitFor(() => expect(said()).toHaveTextContent(tr["export.unreadable"]));
    expect(silent.copy).not.toHaveBeenCalled();
    second.unmount();
    const shut = exporting({ notes });
    shut.copy.mockRejectedValueOnce(new DOMException("denied", "NotAllowedError"));
    show("/a/21/log", shut.services);
    await userEvent.click(await screen.findByRole("button", { name: tr["export.notes"] }));
    await waitFor(() => expect(said()).toHaveTextContent(tr["export.notCopied"]));
    expect(said()).toHaveAttribute("data-tone", "refused");
  });
});
