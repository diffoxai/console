import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { FirstDay, FirstStepCode, Home } from "../api/types";
import { askedAt } from "../ask/asks";
import { dayOf } from "../i18n/numbers";
import { tr } from "../i18n/tr";
import { show, world } from "../test/console";
import everyDay from "../test/fixtures/home.json";
import waitsKey from "../test/fixtures/home_first_day.json";
import notOn from "../test/fixtures/home_first_day_account.json";
import checked from "../test/fixtures/home_first_day_checked.json";
import keyed from "../test/fixtures/home_first_day_keyed.json";
import member from "../test/fixtures/home_first_day_member.json";
import running from "../test/fixtures/home_first_day_running.json";
import unreadable from "../test/fixtures/home_first_day_unreadable.json";
import account from "../test/fixtures/settings_account.json";
import keyAbsent from "../test/fixtures/settings_key_absent.json";
import keyPresent from "../test/fixtures/settings_key_present.json";
import type { Asked, Recorded } from "../test/server";
import { githubOf, headOf, milesOf, ON_THE_PATH } from "./FirstDay";

const say = (key: keyof typeof tr, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((words, [name, value]) => words.replace(`{${name}}`, String(value)), tr[key] as string);
const stage = () => screen.findByRole("region", { name: tr["first.stage"] });
const steps = () => screen.findByRole("region", { name: tr["first.more"] });
const dayIn = (one: Recorded) => (one.body as Home).first_day as FirstDay;
const command = `${account.body.mention} review`;
/** A world on its first day: the opening page's read answers `home`, and the key and the settings as given. */
function firstDay(home: Recorded, more: { key?: Recorded; settings?: Recorded; iid?: number } = {}) {
  const copy = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  const made = world({
    reply: (one) => {
      if (one.method !== "GET") return undefined;
      if (/\/installations\/\d+\/home\?days=\d+$/.test(one.path)) return home;
      if (one.path.endsWith("/key") && more.key !== undefined) return more.key;
      if (one.path.endsWith("/settings") && more.settings !== undefined) return more.settings;
      return undefined;
    },
  });
  made.services.copy = copy;
  return { ...made, copy };
}
/** The path of getting started as drawn: each line's name, its mark, what it says and the note beside that. */
const miles = async () => Object.fromEntries([...(await within(await stage()).findByRole("list", { name: tr["first.path"] })).querySelectorAll(".first-mile")].map((row) => {
  const value = row.querySelector(".first-mile-value");
  const mark = [...(row.querySelector(".first-mark")?.classList ?? [])].filter((name) => name !== "first-mark").join(" ");
  return [row.querySelector(".first-mile-name")?.firstChild?.textContent ?? "",
    [mark, value?.firstChild?.textContent ?? "", value?.querySelector(".first-mile-note")?.textContent?.trim() ?? ""]];
}));
const dashboards = (all: Asked[]) => all.filter((one) => one.path.includes("/dashboard"));

describe("the opening page on an account's first day", () => {
  it("says a key comes first where the reader must add one, and what is already in place", async () => {
    const { services, asked } = firstDay(waitsKey, { key: keyAbsent });
    show("/a/21/home", services);
    const region = await stage();
    const day = dayIn(waitsKey);
    expect(day.steps[0]).toEqual({ code: "add_key", state: "next" });
    expect(within(region).getByRole("heading", { level: 2 })).toHaveTextContent(tr["first.head.add_key"]);
    expect(within(region).getByRole("link", { name: tr["first.key.go"] })).toHaveAttribute("href", "/a/21/settings");
    // nobody is told to open a pull request that would not be reviewed yet
    expect(region.querySelector(".first-command")).toBeNull();
    expect(within(region).queryByRole("link", { name: new RegExp(tr["first.github"]) })).toBeNull();
    const installed = askedAt(day.installed_at ?? "", dayOf);
    expect(screen.getByText(say("first.sub", { login: "acme", installed }))).toBeInTheDocument();
    await waitFor(async () => expect(Object.keys(await miles())).toHaveLength(4));
    // the path in its order: what is in place, the key the reader adds now, and the two that wait on it
    expect(Object.entries(await miles())).toEqual([
      [tr["first.cell.install"], ["done", say("first.cell.install.n", { n: 2 }), ""]],
      [tr["first.cell.key"], ["now", tr["first.cell.key.absent"], ""]],
      [tr["first.cell.review"], ["waiting", tr["first.cell.review.waiting"], tr["first.cell.review.pull"]]],
      [tr["first.cell.security"], ["waiting", say("first.cell.security.some", { done: 1, of: 2 }), say("first.cell.security.left", { n: 1 })]],
    ]);
    // a reader who does not see a mark hears its state with the line's name
    expect(region.querySelectorAll(".first-mile-name")[1]).toHaveTextContent(`${tr["first.cell.key"]}, ${tr["first.state.next"]}`);
    // EACH THING IS SAID ONCE: the install time stands under the title and nowhere on the stage; the steps the path
    // draws are not listed again under it
    expect(document.body.textContent?.split(installed)).toHaveLength(2);
    expect(region).not.toHaveTextContent(installed);
    expect(within(await steps()).getAllByRole("link").map((row) => row.querySelector(".row-title")?.textContent))
      .toEqual([tr["first.step.scan_code"], tr["first.step.which_repositories"]]);
    // nothing is charted and no period is offered: the figures are not read at all
    expect(screen.queryByRole("navigation", { name: tr["period.label"] })).toBeNull();
    expect(within(region).queryByRole("figure")).toBeNull();
    await new Promise((done) => setTimeout(done, 50));
    expect(dashboards(asked)).toEqual([]);
    expect(asked.filter((one) => one.method !== "GET")).toEqual([]);
  });

  it("lists the steps the path does not draw, in the server's order, each with where it leads", async () => {
    const { services } = firstDay(waitsKey);
    show("/a/21/home", services);
    const rows = within(await steps()).getAllByRole("link");
    const day = dayIn(waitsKey);
    expect(day.steps.map((step) => step.code)).toEqual(["add_key", "open_pull_request", "first_security_check", "scan_code", "which_repositories"]);
    const off = day.steps.filter((step) => !ON_THE_PATH.includes(step.code));
    expect(off.map((step) => step.code)).toEqual(["scan_code", "which_repositories"]);
    expect(rows).toHaveLength(off.length);
    for (const [index, step] of off.entries()) {
      expect(rows[index]?.querySelector(".row-title")).toHaveTextContent(tr[`first.step.${step.code}`]);
      expect(rows[index]?.querySelector(".first-step-go")).toHaveTextContent(tr[`first.step.${step.code}.go`]);
    }
    // an optional step says no state: the card's own title already says they are optional
    expect(off.every((step) => step.state === "optional")).toBe(true);
    expect(rows.map((row) => row.querySelector(".first-state"))).toEqual([null, null]);
    expect(rows.map((row) => row.getAttribute("href"))).toEqual(["/a/21/security", "/a/21/settings"]);
    expect(rows.map((row) => row.getAttribute("target"))).toEqual([null, null]);
    expect(rows[1]?.querySelector(".row-sub")).toHaveTextContent(tr["first.step.which_repositories.text.all"]);
    expect(day.automatic).toEqual({ own: 2, of: 2 });
    // the security check's line on the path is where it leads instead
    const path = within(await stage()).getByRole("list", { name: tr["first.path"] });
    expect(within(path).getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/a/21/security"]);
  });

  it("draws a step the server says is not optional, and the path does not draw, with its state", async () => {
    // THE RECORDED DAY WITH ITS OPTIONAL SCAN MADE A REQUIRED ONE: a server that asks for more than this console draws
    const asked = { ...keyed, body: { ...keyed.body, first_day: { ...keyed.body.first_day,
      steps: keyed.body.first_day.steps.map((step) => step.code === "scan_code" ? { ...step, state: "waiting" } : step) } } };
    const { services } = firstDay(asked);
    show("/a/21/home", services);
    const rows = within(await steps()).getAllByRole("link");
    expect(rows.map((row) => row.querySelector(".first-state")?.textContent ?? null)).toEqual([tr["first.state.waiting"], null]);
  });

  it("gives the command to call diffox and copies it at a press, once a key is stored", async () => {
    const { services, copy } = firstDay(keyed);
    show("/a/21/home", services);
    const region = await stage();
    expect(dayIn(keyed).steps[0]).toEqual({ code: "open_pull_request", state: "next" });
    expect(within(region).getByRole("heading", { level: 2 })).toHaveTextContent(tr["first.head.open"]);
    expect(await within(region).findByText(tr["first.head.open.auto"])).toBeInTheDocument();
    expect(region.querySelector(".first-command .mono")).toHaveTextContent(command);
    const github = within(region).getByRole("link", { name: new RegExp(tr["first.github"]) });
    expect(github).toHaveAttribute("href", "https://github.com/acme");
    expect(github).toHaveAttribute("target", "_blank");
    expect(copy).not.toHaveBeenCalled();
    await userEvent.click(within(region).getByRole("button", { name: tr["first.copy"] }));
    expect(copy).toHaveBeenCalledExactlyOnceWith(command);
    expect(await within(region).findByRole("button", { name: tr["first.copied"] })).toBeInTheDocument();
    // a browser that keeps its clipboard shut: the button does not say it copied
    copy.mockRejectedValueOnce(new DOMException("denied", "NotAllowedError"));
    await userEvent.click(within(region).getByRole("button", { name: tr["first.copied"] }));
    expect(await within(region).findByRole("button", { name: tr["first.copy"] })).toBeInTheDocument();
    await waitFor(async () => expect((await miles())[tr["first.cell.key"]]).toEqual(["done", tr["first.cell.key.present"], `····${keyPresent.body.tail}`]));
    // the review is the one to do now; the check waits on its last repository
    expect((await miles())[tr["first.cell.review"]]).toEqual(["now", tr["first.cell.review.waiting"], tr["first.cell.review.pull"]]);
    expect((await miles())[tr["first.cell.security"]]?.[0]).toBe("waiting");
  });

  it("says a new pull request is read by itself only where one is, and names no command it does not know", async () => {
    // THE RECORDED DAY WITH ITS SWITCHES TURNED: no repository of the recording waits to be asked
    const asked = { ...keyed, body: { ...keyed.body, first_day: { ...keyed.body.first_day, automatic: { own: 0, of: 2 } } } };
    const first = firstDay(asked);
    const one = show("/a/21/home", first.services);
    expect(await within(await stage()).findByText(tr["first.head.open.call"])).toBeInTheDocument();
    expect(await stage()).not.toHaveTextContent(tr["first.head.open.auto"]);
    expect(within(await steps()).getAllByRole("link").at(-1)?.querySelector(".row-sub"))
      .toHaveTextContent(say("first.step.which_repositories.text.some", { own: 0, of: 2 }));
    one.unmount();
    // THE RECORDED SETTINGS WITH NO HANDLE: a server that does not know its App's handle yet
    const nameless = firstDay(keyed, { settings: { ...account, body: { ...account.body, mention: null } } });
    show("/a/21/home", nameless.services);
    const region = await stage();
    await within(region).findByRole("link", { name: new RegExp(tr["first.github"]) });
    await new Promise((done) => setTimeout(done, 50));
    expect(region.querySelector(".first-command")).toBeNull();
    expect(region).not.toHaveTextContent(tr["first.head.open.auto"]);
    expect(region).not.toHaveTextContent(tr["first.head.open.call"]);
  });

  it("says the first review is running, and that the checks are done", async () => {
    const { services } = firstDay(running);
    show("/a/21/home", services);
    const region = await stage();
    expect(within(region).getByRole("heading", { level: 2 })).toHaveTextContent(tr["first.head.running"]);
    // a review that runs is not "the next step": the label says it is happening now
    expect(region.querySelector(".first-next .stage-label")).toHaveTextContent(tr["first.stage.running"]);
    expect((await miles())[tr["first.cell.review"]]).toEqual(["running", tr["first.cell.review.running"], ""]);
    expect((await miles())[tr["first.cell.security"]]).toEqual(["done", tr["first.cell.security.done"], say("first.cell.security.all", { n: 2 })]);
    expect(dayIn(checked).security).toEqual({ done: 2, of: 2, running: false });
    // THE SERVER STILL CALLS THE PULL REQUEST'S STEP NEXT while its review runs; the page says that nowhere
    expect(dayIn(running).steps[0]).toEqual({ code: "open_pull_request", state: "next" });
    expect(document.body).not.toHaveTextContent(tr["first.state.next"]);
    expect(region.querySelector(".first-mark.now")).toBeNull();
  });

  it("says where the stage asks for a pull request that the path's review is the one to do now", async () => {
    const { services } = firstDay(keyed);
    show("/a/21/home", services);
    const region = await stage();
    expect(region.querySelector(".first-next .stage-label")).toHaveTextContent(tr["first.stage"]);
    await waitFor(() => expect(region.querySelectorAll(".first-mark.now")).toHaveLength(1));
    expect(region.querySelector(".first-mile.now .first-mile-name")).toHaveTextContent(`${tr["first.cell.review"]}, ${tr["first.state.next"]}`);
  });

  it("tells a member the account waits for a key an owner adds, and not to open a pull request", async () => {
    const { services } = firstDay(member, { key: keyAbsent });
    show("/a/22/home", services);
    const region = await stage();
    const day = dayIn(member);
    expect(day.steps.some((step) => step.code === "add_key")).toBe(false);
    expect(day.steps[0]).toEqual({ code: "open_pull_request", state: "waiting" });
    expect(within(region).getByRole("heading", { level: 2 })).toHaveTextContent(tr["first.head.waits_key"]);
    expect(region).toHaveTextContent(tr["first.head.waits_key.lead"]);
    expect(region.querySelector(".first-command")).toBeNull();
    expect(within(region).queryByRole("link", { name: tr["first.key.go"] })).toBeNull();
    await waitFor(async () => expect(Object.keys(await miles())).toHaveLength(4));
    // the key is not this reader's to add, so it waits like the rest: nothing on the path is theirs to do now
    expect(Object.values(await miles()).map(([mark]) => mark)).toEqual(["done", "waiting", "waiting", "waiting"]);
    expect((await miles())[tr["first.cell.security"]]).toEqual(["waiting", tr["first.cell.security.none"], say("first.cell.security.left", { n: 1 })]);
  });

  it("says an account that is not on waits for that, draws no check it has none of, and offers no question", async () => {
    // THE RECORDED DAY WITHOUT ITS KEY STEP: the recording's account also lacks a key, which comes first
    const steps_ = notOn.body.first_day.steps.filter((step) => step.code !== "add_key").map((step) => ({ ...step, state: step.code === "open_pull_request" ? "next" : step.state }));
    const { services } = firstDay({ ...notOn, body: { ...notOn.body, first_day: { ...notOn.body.first_day, steps: steps_ } } });
    show("/a/21/home", services);
    expect(within(await stage()).getByRole("heading", { level: 2 })).toHaveTextContent(tr["first.head.account"]);
    expect(notOn.body.first_day.security).toBeNull();
    expect(notOn.body.ask).toBeNull();
    const drawn = await miles();
    expect(drawn[tr["first.cell.review"]]).toEqual(["waiting", tr["first.cell.review.waiting"], tr["first.cell.review.account"]]);
    expect(Object.keys(drawn)).toContain(tr["first.cell.install"]);
    expect(Object.keys(drawn)).not.toContain(tr["first.cell.security"]);
    expect(screen.queryByRole("region", { name: tr["first.ask"] })).toBeNull();
  });

  it("says nothing of when the account was installed where the server does not know", async () => {
    // THE RECORDED DAY WITH NO INSTALL TIME: an account whose row was written before that time was kept
    const { services } = firstDay({ ...keyed, body: { ...keyed.body, first_day: { ...keyed.body.first_day, installed_at: null } } });
    show("/a/21/home", services);
    await stage();
    expect(document.querySelector(".page-sub")?.textContent).toBe(say("first.sub.plain", { login: "acme" }));
    expect((await miles())[tr["first.cell.install"]]).toEqual(["done", say("first.cell.install.n", { n: 2 }), ""]);
  });

  it("counts nothing GitHub's list did not give, and lists nothing where every step is on the path", async () => {
    const { services } = firstDay(unreadable);
    show("/a/21/home", services);
    await stage();
    expect(dayIn(unreadable).repositories).toBeNull();
    const drawn = await miles();
    expect(drawn[tr["first.cell.install"]]?.[1]).toBe(tr["first.cell.install.unread"]);
    expect(Object.keys(drawn)).not.toContain(tr["first.cell.security"]);
    expect(dayIn(unreadable).steps.every((step) => ON_THE_PATH.includes(step.code))).toBe(true);
    expect(screen.queryByRole("region", { name: tr["first.more"] })).toBeNull();
  });

  it("gives the question box the whole row where there is no step to list beside it", async () => {
    // THE RECORDED DAY WITH ONLY THE STEPS THE PATH DRAWS
    const bare = { ...keyed, body: { ...keyed.body, first_day: { ...keyed.body.first_day,
      steps: keyed.body.first_day.steps.filter((step) => ON_THE_PATH.includes(step.code as FirstStepCode)) } } };
    const one = show("/a/21/home", firstDay(bare).services);
    expect(await screen.findByRole("region", { name: tr["first.ask"] })).toHaveClass("wide");
    expect(screen.queryByRole("region", { name: tr["first.more"] })).toBeNull();
    one.unmount();
    show("/a/21/home", firstDay(keyed).services);
    expect(await screen.findByRole("region", { name: tr["first.ask"] })).toHaveClass("narrow");
    expect(await steps()).toBeInTheDocument();
  });

  it("offers the question box's suggestions as words handed to it, which sends nothing", async () => {
    const { services, asked } = firstDay(keyed);
    show("/a/21/home", services);
    const card = within(await screen.findByRole("region", { name: tr["first.ask"] }));
    expect(keyed.body.ask.suggestions).toEqual(["what_it_does", "newcomer"]);
    expect(card.getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      [tr["ask.suggest.what_it_does"], `/a/21/ask?q=${encodeURIComponent(tr["ask.suggest.what_it_does"])}`],
      [tr["ask.suggest.newcomer"], `/a/21/ask?q=${encodeURIComponent(tr["ask.suggest.newcomer"])}`],
      [tr["first.ask.open"], "/a/21/ask"],
    ]);
    await userEvent.click(card.getByRole("link", { name: tr["ask.suggest.newcomer"] }));
    expect(await screen.findByRole("textbox", { name: tr["ask.box.label"] })).toHaveValue(tr["ask.suggest.newcomer"]);
    expect(asked.filter((one) => one.method !== "GET")).toEqual([]);
  });

  it("is every other day's page once a review has finished", async () => {
    const { services, asked } = world();
    show("/a/21/home", services);
    expect(everyDay.body.ever_reviewed).toBe(true);
    expect(await screen.findByRole("navigation", { name: tr["period.label"] })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: tr["first.stage"] })).toBeNull();
    expect(screen.queryByRole("region", { name: tr["first.more"] })).toBeNull();
    expect(screen.queryByRole("list", { name: tr["first.path"] })).toBeNull();
    await waitFor(() => expect(dashboards(asked).length).toBeGreaterThan(0));
  });
});

describe("what the first day's stage says first", () => {
  const day = (over: Partial<FirstDay>): FirstDay => ({ ...(keyed.body.first_day as FirstDay), ...over });
  it("puts a key before everything, then a review that runs, then what a waiting one waits for", () => {
    expect(headOf(dayIn(waitsKey))).toBe("add_key");
    expect(headOf(dayIn(member))).toBe("waits_key");
    expect(headOf(dayIn(running))).toBe("running");
    expect(headOf(dayIn(keyed))).toBe("open");
    expect(headOf(day({ waits_for: "account" }))).toBe("account");
    expect(headOf(day({ first_review: "running", waits_for: null, steps: [{ code: "add_key", state: "next" }] }))).toBe("add_key");
    expect(githubOf("acme")).toBe("https://github.com/acme");
    expect(githubOf("a/../b")).toBe("https://github.com/a%2F..%2Fb");
  });
});

describe("where the path of getting started stands", () => {
  const day = (over: Partial<FirstDay>): FirstDay => ({ ...(keyed.body.first_day as FirstDay), ...over });
  it("marks the key done once stored, the one to do now where the reader is asked for it, and waiting where they are not", () => {
    expect(milesOf(dayIn(waitsKey), false).key).toBe("now");
    expect(milesOf(dayIn(member), false).key).toBe("waiting");
    expect(milesOf(dayIn(keyed), true).key).toBe("done");
    // a key not read draws no line at all
    expect(milesOf(dayIn(keyed), null).key).toBeNull();
  });

  it("marks the review running while it runs, the one to do now only where the stage asks for a pull request", () => {
    expect(milesOf(dayIn(running), true).review).toBe("running");
    expect(milesOf(dayIn(keyed), true).review).toBe("now");
    expect(milesOf(dayIn(waitsKey), false).review).toBe("waiting");
    expect(milesOf(dayIn(member), false).review).toBe("waiting");
    expect(milesOf(day({ waits_for: "account" }), true).review).toBe("waiting");
  });

  it("marks the check done when every repository is, running while one runs, and waiting otherwise", () => {
    expect(milesOf(dayIn(checked), true).security).toBe("done");
    expect(milesOf(dayIn(keyed), true).security).toBe("waiting");
    expect(milesOf(day({ security: { done: 1, of: 2, running: true } }), true).security).toBe("running");
    expect(milesOf(day({ security: { done: 0, of: 1, running: false } }), true).security).toBe("waiting");
    expect(milesOf(dayIn(notOn), false).security).toBeNull();
  });

  it("leaves to the list under the stage only steps the server calls optional, on every recorded day", () => {
    const days = [waitsKey, keyed, checked, running, notOn, member, unreadable].map(dayIn);
    const off = days.flatMap((one) => one.steps.filter((step) => !ON_THE_PATH.includes(step.code)));
    expect(off.length).toBeGreaterThan(0);
    expect(off.every((step) => step.state === "optional")).toBe(true);
  });
});
