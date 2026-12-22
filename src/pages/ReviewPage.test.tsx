import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { ReviewDetail, ReviewFinding } from "../api/types";
import { dayOf } from "../i18n/numbers";
import { tr } from "../i18n/tr";
import { REVIEWS, show, world } from "../test/console";
import findingLines from "../test/fixtures/finding_lines.json";
import findingSentences from "../test/fixtures/finding_sentences.json";
import pullTitles from "../test/fixtures/pull_titles.json";
import type { Recorded } from "../test/server";
import { LINES_FILES_MOST, linesAsked } from "./ReviewPage";

const say = (key: keyof typeof tr, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((words, [name, value]) => words.replace(`{${name}}`, String(value)), tr[key] as string);
const stage = () => screen.findByRole("region", { name: tr["review.stage"] });
const detail = (id: string) => (REVIEWS[id] as [Recorded, Recorded])[0].body as ReviewDetail;
const findings = (id: string) => ((REVIEWS[id] as [Recorded, Recorded])[1].body as { items: ReviewFinding[] }).items;
const squares = async () => [...(await stage()).querySelectorAll(".review-squares .mark")].map((one) => one.className.replace("mark bar ", ""));
const SENTENCE = "The cart total is read before the discount is applied";
/** The page's own way back; the menu has a link of the same name, to the same screen. */
const back = () => document.querySelector("a.back");

describe("one review", () => {
  it("says which pull request it is of, and the way to it on GitHub", async () => {
    const { services, asked } = world();
    show("/a/21/reviews/a-15", services);
    const one = detail("a-15");
    // GitHub gave no title for THIS pull request (the answer names others): the page stands on its name, and goes on
    // standing on it once the titles have been read
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("acme/api#15");
    expect(pullTitles.body.items.some((item) => item.repository === "acme/api" && item.pr === 15)).toBe(false);
    expect(pullTitles.body.items.length).toBeGreaterThan(1);
    await screen.findByText(say("review.details", { parts: "diffox" }));
    await waitFor(() => expect(asked.some((item) => item.path.includes("/github/pull-titles"))).toBe(true));
    await new Promise((done) => setTimeout(done, 20));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("acme/api#15");
    expect(screen.getAllByRole("definition").map((item) => item.textContent)).toEqual(["acme/api", "#15", dayOf(one.created_at.slice(0, 10)), (one.head_sha ?? "").slice(0, 7)]);
    expect(screen.getAllByRole("term").map((item) => item.textContent)).toEqual([tr["review.repository"], tr["review.pr"], tr["review.date"], tr["review.commit"]]);
    const out = screen.getByRole("link", { name: new RegExp(tr["review.pull"]) });
    expect(out).toHaveAttribute("href", one.pr_url);
    expect(out).toHaveAttribute("target", "_blank");
    expect(back()).toHaveTextContent(tr["review.back"]);
    expect(back()).toHaveAttribute("href", "/a/21/reviews");
    expect(await screen.findByText(say("review.details", { parts: "diffox" }))).toBeInTheDocument();
  });

  it("is headed by the pull request's title as GitHub says it now", async () => {
    const { services, asked } = world();
    show("/a/21/reviews/a-api", services);
    const titled = pullTitles.body.items.find((item) => item.repository === "acme/api" && item.pr === 11);
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(titled?.title ?? "no title recorded"));
    const titles = asked.map((item) => item.path).filter((path) => path.includes("/github/pull-titles"));
    expect(new URLSearchParams(titles.at(-1)?.split("?")[1] ?? "").getAll("pr")).toEqual(["acme/api#11"]);
  });

  it("says how it ended in a line, with a square a finding painted by what became of it", async () => {
    const { services } = world();
    show("/a/21/reviews/a-15", services);
    expect(findings("a-15").map((one) => [one.severity, one.outcome])).toEqual([["minor", "unchanged"], ["blocking", "changed"]]);
    expect(await squares()).toEqual(["unchanged", "fixed"]);
    const region = await stage();
    expect(region.querySelector(".review-head")).toHaveTextContent(say("review.head.unchanged", { n: 1 }));
    expect(detail("a-15").posted.positive_reactions).toBe(2);
    expect(region.querySelector(".review-parts")?.textContent)
      .toBe(`${say("review.part.fixed", { n: 1 })}, ${say("review.reactions", { n: 2 })}, ${tr["review.note"]}`);
  });

  it("leads with the critical ones that merged as they were, and with what was written where none did", async () => {
    const grave = world();
    const first = show("/a/21/reviews/a-api", grave.services);
    expect(await squares()).toEqual(["critical"]);
    expect((await stage()).querySelector(".review-head")).toHaveTextContent(say("review.head.critical", { n: 1 }));
    first.unmount();
    const fixed = world();
    const second = show("/a/21/reviews/a-14", fixed.services);
    // two were changed before the merge and the check has no word on the third
    expect(findings("a-14").map((one) => one.outcome).sort()).toEqual(["changed", "changed", null]);
    expect((await squares()).sort()).toEqual(["fixed", "fixed", "other"]);
    expect((await stage()).querySelector(".review-head")).toHaveTextContent(say("review.head.posted", { n: 3 }));
    expect((await stage()).querySelector(".review-parts")?.textContent)
      .toBe(`${say("review.part.fixed", { n: 2 })}, ${say("review.part.other", { n: 1 })}, ${tr["review.note"]}`);
    second.unmount();
    const open = world();
    show("/a/21/reviews/a-web", open.services);
    expect(await squares()).toEqual(["open"]);
    expect((await stage()).querySelector(".review-parts")?.textContent).toBe(`${say("review.part.open", { n: 1 })}, ${tr["review.note"]}`);
  });

  it("says a review that found nothing, one that could not read every file, and one that never ran, each as what it is", async () => {
    const clean = world();
    const first = show("/a/21/reviews/a-vault", clean.services);
    expect((await stage()).querySelector(".review-head")).toHaveTextContent(tr["review.head.none"]);
    expect((await stage()).querySelector(".review-parts")).toBeNull();
    expect((await stage()).querySelector(".review-squares")).toBeNull();
    expect(screen.queryByRole("region", { name: tr["review.findings"] })).toBeNull();
    first.unmount();
    const partial = world();
    const second = show("/a/21/reviews/a-19", partial.services);
    expect(detail("a-19").state).toBe("partial");
    expect((await stage()).querySelector(".review-head")).toHaveTextContent(tr["review.head.none"]);
    expect((await stage()).querySelector(".review-parts")?.textContent).toBe(tr["review.partial"]);
    second.unmount();
    const stopped = world();
    show("/a/21/reviews/a-17", stopped.services);
    expect([detail("a-17").state, detail("a-17").stopped_because]).toEqual(["stopped", "paused"]);
    expect((await stage()).querySelector(".review-head")).toHaveTextContent(tr["review.head.stopped"]);
    expect((await stage()).querySelector(".review-parts")?.textContent).toBe(tr["review.stopped.paused"]);
    expect(await stage()).not.toHaveTextContent(tr["review.head.none"]);
  });

  it("says of a reason it has no words for only what is true of every ending", async () => {
    const odd: Recorded = { ...(REVIEWS["a-17"] as [Recorded, Recorded])[0], body: { ...detail("a-17"), stopped_because: "a_reason_from_tomorrow" } };
    const { services } = world({ reply: (one) => (one.path.endsWith("/reviews/a-17") ? odd : undefined) });
    show("/a/21/reviews/a-17", services);
    expect((await stage()).querySelector(".review-parts")?.textContent).toBe(tr["review.stopped.nothing_posted"]);
  });

  it("draws each finding as it is drawn everywhere, with its sentence and its lines read live, and what became of it", async () => {
    const [first, second] = findings("a-15");
    const said: Recorded = { ...findingSentences, body: { ...findingSentences.body, items: [{ finding_ref: first?.finding_ref ?? "", sentence: SENTENCE }] } };
    const recorded = findingLines.body.items[0];
    const lines: Recorded = { ...findingLines, body: { ...findingLines.body, items: [{ ...recorded, finding_ref: second?.finding_ref ?? "" }] } };
    const { services, asked } = world({ reply: (one) => (one.path.includes("/github/finding-sentences") ? said
      : one.path.includes("/github/finding-lines") ? lines : undefined) });
    show("/a/21/reviews/a-15", services);
    const card = await screen.findByRole("region", { name: tr["review.findings"] });
    const blocks = within(card).getAllByRole("article");
    expect(blocks).toHaveLength(2);
    await waitFor(() => expect(within(blocks[0] as HTMLElement).getByRole("heading", { level: 3 })).toHaveTextContent(SENTENCE));
    expect(blocks[0]?.querySelector(".finding-place")?.textContent).toBe(`${tr["class.minor"]} güvenlik src/c.py:10`);
    expect(blocks[0]?.querySelector(".pull-end")).toHaveTextContent(tr["pulls.end.unchanged"]);
    expect(blocks[0]?.querySelector(".finding-foot .quiet-3")).toHaveTextContent(say("findings.up", { n: 2 }));
    // GitHub gave no sentence for the second: it stands on its place, and its lines are drawn
    expect(within(blocks[1] as HTMLElement).getByRole("heading", { level: 3 })).toHaveTextContent("src/d.py:10");
    await waitFor(() => expect(blocks[1]?.querySelectorAll(".code li")).toHaveLength(recorded?.excerpt.lines.length ?? -1));
    // the answer holds the second finding's lines alone: the first is drawn without lines, never with another's
    expect(blocks[0]?.querySelector(".code")).toBeNull();
    expect(blocks[1]?.querySelector(".pull-end")).toHaveTextContent(tr["pulls.end.fixed"]);
    expect(blocks[1]?.querySelector(".finding-foot .quiet-3")).toHaveTextContent(tr["findings.noReaction"]);
    expect(within(blocks[0] as HTMLElement).getByRole("link", { name: new RegExp(tr["finding.open"]) })).toHaveAttribute("href", first?.comment_url);
    const refs = [first?.finding_ref, second?.finding_ref];
    for (const read of ["/github/finding-sentences", "/github/finding-lines"]) {
      const paths = asked.map((one) => one.path).filter((path) => path.includes(read));
      expect(new URLSearchParams(paths.at(-1)?.split("?")[1] ?? "").getAll("finding")).toEqual(refs);
    }
  });

  it("asks for the lines of no more files than one read takes, every finding of those files with them", () => {
    const of = (ref: string, file: string) => ({ finding_ref: ref, file } as ReviewFinding);
    const many = Array.from({ length: LINES_FILES_MOST + 3 }, (_, at) => of(`r:${at}`, `src/f${at}.py`));
    const asked = linesAsked([...many, of("r:again", "src/f0.py")]);
    expect(asked).toHaveLength(LINES_FILES_MOST + 1);
    expect(asked.slice(0, 2)).toEqual(["r:0", "r:1"]);
    expect(asked.at(-1)).toBe("r:again");
    expect(asked).not.toContain(`r:${LINES_FILES_MOST}`);
    expect(linesAsked(findings("a-15"))).toEqual(findings("a-15").map((one) => one.finding_ref));
  });

  it("says how long it took and how many model calls it made where the record carries them", async () => {
    const timed: Recorded = { ...(REVIEWS["a-15"] as [Recorded, Recorded])[0], body: { ...detail("a-15"), took_s: 5400, details: { model_calls: { count: 15, at_least: false } } } };
    const { services } = world({ reply: (one) => (one.path.endsWith("/reviews/a-15") ? timed : undefined) });
    const first = show("/a/21/reviews/a-15", services);
    expect(await screen.findByText(say("review.details", { parts: `diffox, ${say("duration.hours", { n: 2 })}, ${say("review.calls", { n: 15 })}` }))).toBeInTheDocument();
    first.unmount();
    const least: Recorded = { ...timed, body: { ...(timed.body as ReviewDetail), took_s: null, details: { model_calls: { count: 9, at_least: true } } } };
    const other = world({ reply: (one) => (one.path.endsWith("/reviews/a-15") ? least : undefined) });
    show("/a/21/reviews/a-15", other.services);
    expect(await screen.findByText(say("review.details", { parts: `diffox, ${say("review.calls.atLeast", { n: 9 })}` }))).toBeInTheDocument();
  });

  it("says a review that is not there as that, with the way back", async () => {
    const { services } = world();
    show("/a/21/reviews/no-such-review", services);
    expect(await screen.findByRole("heading", { level: 1, name: tr["review.missing.title"] })).toBeInTheDocument();
    expect(screen.getByText(tr["review.missing.lead"])).toBeInTheDocument();
    expect(back()).toHaveAttribute("href", "/a/21/reviews");
    expect(screen.queryByRole("region", { name: tr["review.stage"] })).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("is where a row of the reviews list leads, and the menu still says which screen it is under", async () => {
    const { services } = world();
    show("/a/21/reviews", services);
    await userEvent.click(await screen.findByRole("link", { name: /Refuse a negative quantity|acme\/api#11/ }));
    expect(await stage()).toBeInTheDocument();
    expect(await squares()).toEqual(["critical"]);
    const menu = within(screen.getByRole("navigation", { name: tr["frame.nav"] }));
    expect(menu.getByRole("link", { name: tr["nav.reviews"] })).toHaveAttribute("aria-current", "page");
  });
});
