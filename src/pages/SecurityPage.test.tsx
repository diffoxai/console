import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { ProblemTitle, Security, SecurityProblem, SecurityProblemDetail } from "../api/types";
import { tr } from "../i18n/tr";
import { placeOf, titleOf } from "../security/words";
import { SECURITY_REPOSITORY, show, world } from "../test/console";
import whole from "../test/fixtures/security.json";
import oneRepository from "../test/fixtures/security_api.json";
import codeProblem from "../test/fixtures/security_problem_code.json";
import dependencyProblem from "../test/fixtures/security_problem_dependency.json";
import secretProblem from "../test/fixtures/security_problem_secret.json";
import secrets from "../test/fixtures/security_secret.json";
import unreadable from "../test/fixtures/security_unreadable.json";
import type { Recorded } from "../test/server";
import { kindAsked } from "./SecurityPage";

const say = (key: keyof typeof tr, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((words, [name, value]) => words.replace(`{${name}}`, String(value)), tr[key] as string);
const stage = () => screen.findByRole("region", { name: tr["security.label"] });
const list = () => screen.findByRole("region", { name: tr["security.problems"] });
const pane = () => screen.findByRole("region", { name: tr["security.selected"] });
const problems = (body: unknown) => (body as Security).problems?.items ?? [];
const titles = (all: SecurityProblem[]) => all.map((one) => titleOf(one.title as ProblemTitle));
const shown = async () => [...(await list()).querySelectorAll(".problem-row .row-title")].map((one) => one.textContent);
const reads = (all: { path: string }[]) => all.map((one) => one.path).filter((path) => /\/security(\?|$)/.test(path));
const KEY = /sk_live_[A-Za-z0-9]{12,}/;

describe("the security screen", () => {
  it("draws how many problems are open, how many are critical, and how many checks were made", async () => {
    const { services } = world();
    show("/a/21/security", services);
    const region = await stage();
    expect(whole.body.tabs.all).toBe(9);
    expect(region.querySelector(".stage-figure")).toHaveTextContent("9");
    expect(problems(whole.body).filter((one) => one.severity === "critical")).toHaveLength(1);
    expect(region).toHaveTextContent(`${say("security.critical", { n: "1’i" })}, ${say("security.keys", { n: 1 })}`);
    expect(region).toHaveTextContent(say("security.checks", { all: 7, done: "7’si" }));
    expect(region.querySelector(".stage-key")).toHaveTextContent(say("security.key.critical", { n: 1 }));
    expect(region.querySelector(".stage-key")).toHaveTextContent(say("security.key.other", { n: 8 }));
    expect(screen.getByText(`acme, 2 depo, ${say("security.lastChecked", { date: "9 Ara" })}`)).toBeInTheDocument();
  });

  it("draws each repository's checks: a square an open problem, a hollow one for clean, a dash where no scan is on", async () => {
    const { services } = world();
    show("/a/21/security", services);
    const table = within(await stage()).getByRole("table", { name: tr["security.matrix"] });
    expect(within(table).getAllByRole("columnheader").map((one) => one.textContent))
      .toEqual([tr["security.col.repository"], tr["security.col.code"], tr["security.col.secret"], tr["security.col.dependency"], tr["security.col.agent"]]);
    const [api, web] = within(table).getAllByRole("row").slice(1);
    const cells = (row: HTMLElement | undefined) => within(row as HTMLElement).getAllByRole("cell");
    expect(within(api as HTMLElement).getByRole("rowheader")).toHaveTextContent("acme/api");
    const marks = (cell: HTMLElement | undefined) => [...(cell as HTMLElement).querySelectorAll(".mark")].map((one) => one.className.replace("mark bar ", ""));
    expect(cells(api).map(marks)).toEqual([["warn", "warn"], ["critical"], ["warn"], ["warn", "warn"]]);
    expect(within(cells(api)[1] as HTMLElement).getByRole("img")).toHaveAccessibleName(say("security.cell.open", { n: 1, worst: "kritik" }));
    // acme/web: no code scan is switched on (a dash that says so), and its keys were looked at and are clean
    expect(cells(web)[0]).toHaveTextContent("–");
    expect(within(cells(web)[0] as HTMLElement).getByLabelText(tr["security.cell.off"])).toBeInTheDocument();
    expect(marks(cells(web)[1])).toEqual(["clean"]);
    expect(within(cells(web)[1] as HTMLElement).getByRole("img")).toHaveAccessibleName(tr["security.cell.clean"]);
  });

  it("says a look not made yet, one under way and one that failed apart from a clean one", async () => {
    const rows = (whole.body.repositories as Security["repositories"]).map((row) => ({
      ...row, code: { state: "running" as const },
      rules: { secret: { state: "never" as const }, dependency: { state: "nothing_to_read" as const }, agent: { state: "failed" as const } },
    }));
    const waiting: Recorded = { ...whole, body: { ...whole.body, repositories: rows } };
    const { services } = world({ reply: (one) => (/\/security(\?|$)/.test(one.path) ? waiting : undefined) });
    show("/a/21/security", services);
    const table = within(await stage()).getByRole("table", { name: tr["security.matrix"] });
    const cells = within(within(table).getAllByRole("row")[1] as HTMLElement).getAllByRole("cell");
    expect(cells[0]).toHaveTextContent(tr["security.cell.running"]);
    expect(within(cells[1] as HTMLElement).getByRole("img")).toHaveAccessibleName(tr["security.cell.never"]);
    expect(cells[1]?.querySelector(".mark")).toHaveClass("open");
    expect(within(cells[2] as HTMLElement).getByLabelText(tr["security.cell.nothing_to_read"])).toHaveTextContent("–");
    expect(cells[3]).toHaveTextContent(tr["security.cell.failed"]);
    expect((await stage()).querySelectorAll(".matrix .mark.clean")).toHaveLength(0);
    // one of eight checks was made: the dependency look that found no lockfile, in each of the two repositories
    expect(await stage()).toHaveTextContent(say("security.checks", { all: 8, done: "2’si" }));
  });

  it("lists the open problems as the server ordered them, and opens the first beside the list", async () => {
    const { services, asked } = world();
    show("/a/21/security", services);
    expect(await shown()).toEqual(titles(problems(whole.body)));
    const first = problems(whole.body)[0] as SecurityProblem;
    const rows = within(await list()).getAllByRole("link", { name: /ayrıntıyı göster/ });
    expect(rows[0]).toHaveAttribute("aria-current", "true");
    expect(rows[0]).toHaveTextContent(`${placeOf(first.place)}, acme/api, ${tr["security.kind.secret"]}, ${tr["security.severity.critical"]}`);
    expect(rows[0]?.querySelector(".mark")).toHaveClass("critical");
    expect(rows[1]?.querySelector(".mark")).toHaveClass("warn");
    const detail = secretProblem.body as unknown as SecurityProblemDetail;
    expect(detail.problem_id).toBe(first.problem_id);
    const region = await pane();
    expect(await within(region).findByRole("heading", { level: 3 })).toHaveTextContent("Canlı bir Stripe anahtarı");
    expect(region).toHaveTextContent(`${tr["security.severity.critical"]}, ${tr["security.kind.secret"]}, acme/api`);
    expect(region).toHaveTextContent(tr["security.remedy.secret"].replace("{issuer}", "Stripe"));
    expect(within(region).getByRole("link", { name: new RegExp(tr["security.open"]) })).toHaveAttribute("href", detail.blob_url);
    expect(asked.map((one) => one.path).filter((path) => path.includes("/security/problems/"))).toEqual([`/api/v1/installations/21/security/problems/${first.problem_id}`]);
  });

  it("draws a key's line as the server masked it, and no key's value anywhere on the page", async () => {
    const { services } = world();
    show("/a/21/security", services);
    const region = await pane();
    const masked = (secretProblem.body as unknown as SecurityProblemDetail).rule?.masked_line ?? "";
    expect(masked).toContain("…");
    expect(masked).not.toMatch(KEY);
    const line = await within(region).findByRole("list", { name: say("security.lines", { place: "src/pay.py:2" }) });
    expect(within(line).getByRole("listitem")).toHaveTextContent(`2${masked}`);
    expect(document.body.textContent ?? "").not.toMatch(KEY);
  });

  it("opens the problem a row names: a code finding with its lines, its own marked, and what the model wrote", async () => {
    const { services } = world();
    show("/a/21/security", services);
    const detail = codeProblem.body as unknown as SecurityProblemDetail;
    await userEvent.click(await within(await list()).findByRole("link", { name: say("security.row", { title: "SQL built from input" }) }));
    const region = await pane();
    expect(await within(region).findByRole("heading", { level: 3 })).toHaveTextContent("SQL built from input");
    expect(region).toHaveTextContent(`${tr["security.severity.high"]}, ${tr["security.kind.code"]}, acme/api, CWE-89`);
    const lines = within(region).getByRole("list", { name: say("security.lines", { place: "src/app.py:10-11" }) });
    expect(within(lines).getAllByRole("listitem").map((one) => [one.textContent, one.className]))
      .toEqual(detail.code?.excerpt.map((one) => [`${one.line}${one.text}`, one.hit ? "flagged" : ""]));
    expect(within(region).getAllByRole("term").map((one) => one.textContent)).toEqual([tr["security.attack"], tr["security.impact"], tr["security.fix"]]);
    expect(within(region).getAllByRole("definition").map((one) => one.textContent))
      .toEqual([detail.code?.model.attack_path, detail.code?.model.impact, detail.code?.model.fix]);
    expect(region).toHaveTextContent(say("security.firstSeen", { date: "9 Ara" }));
    // one problem is chosen at a time (the card's own tab is current too, and is not a problem)
    const chosen = (await list()).querySelectorAll(".problem-row[aria-current]");
    expect(chosen).toHaveLength(1);
    expect(chosen[0]).toHaveTextContent("SQL built from input");
  });

  it("says a development dependency as one, and nothing of the kind for one that ships", async () => {
    const shipped = dependencyProblem.body as unknown as SecurityProblemDetail;
    expect(shipped.rule?.development).toBe(false);
    const dev: Recorded = { ...dependencyProblem, body: { ...shipped, rule: { ...shipped.rule, development: true } } };
    const { services } = world({ reply: (one) => (one.path.endsWith(`/security/problems/${shipped.problem_id}`) ? dev : undefined) });
    show(`/a/21/security?problem=${shipped.problem_id}`, services);
    const region = await pane();
    expect(await within(region).findByRole("heading", { level: 3 })).toHaveTextContent("pyasn1 0.6.4: bilinen 4 açık, 0.6.5 düzeltiyor");
    expect(region).toHaveTextContent(tr["security.development"]);
    expect(region).toHaveTextContent("pyasn1 paketini 0.6.5 ya da üstüne yükseltin.");
    expect(region.querySelector(".code")).toBeNull();
    const ships = world();
    show(`/a/21/security?problem=${shipped.problem_id}`, ships.services);
    await waitFor(() => expect(screen.getAllByRole("region", { name: tr["security.selected"] })).toHaveLength(2));
    const second = screen.getAllByRole("region", { name: tr["security.selected"] })[1] as HTMLElement;
    expect(await within(second).findByRole("heading", { level: 3 })).toBeInTheDocument();
    expect(second).not.toHaveTextContent(tr["security.development"]);
  });

  it("counts every kind, and a kind narrows the list while the stage stays whole", async () => {
    const { services, asked } = world();
    show("/a/21/security", services);
    const tabs = within(await screen.findByRole("navigation", { name: tr["security.tabs"] }));
    expect(tabs.getAllByRole("link").map((one) => one.textContent)).toEqual([
      `${tr["security.tab.all"]}${whole.body.tabs.all}`, `${tr["security.kind.code"]}${whole.body.tabs.code}`,
      `${tr["security.kind.secret"]}${whole.body.tabs.secret}`, `${tr["security.kind.dependency"]}${whole.body.tabs.dependency}`,
      `${tr["security.kind.agent"]}${whole.body.tabs.agent}`]);
    await userEvent.click(tabs.getByRole("link", { name: new RegExp(`^${tr["security.kind.secret"]}`) }));
    await waitFor(async () => expect(await shown()).toEqual(titles(problems(secrets.body))));
    expect(problems(secrets.body)).toHaveLength(whole.body.tabs.secret);
    expect(new URLSearchParams(reads(asked).at(-1)?.split("?")[1] ?? "").get("kind")).toBe("secret");
    expect(tabs.getByRole("link", { current: true })).toHaveTextContent(tr["security.kind.secret"]);
    expect((await stage()).querySelector(".stage-figure")).toHaveTextContent(String(whole.body.tabs.all));
    expect((await stage()).querySelectorAll(".matrix tbody tr")).toHaveLength(whole.body.repositories.length);
    // a kind with no critical problem of its own: the stage still counts the key, and still paints its square
    await userEvent.click(tabs.getByRole("link", { name: new RegExp(`^${tr["security.kind.code"]}`) }));
    await waitFor(async () => expect(await shown()).toEqual(["SQL built from input", "A path is opened unchecked"]));
    expect(await stage()).toHaveTextContent(say("security.critical", { n: "1’i" }));
    expect((await stage()).querySelector(".stage-key")).toHaveTextContent(say("security.key.other", { n: 8 }));
    expect((await stage()).querySelectorAll(".matrix .mark.critical")).toHaveLength(1);
  });

  it("asks a kind's list of the repository that is chosen", async () => {
    const { services, asked } = world();
    show(`/a/21/security?repo=${SECURITY_REPOSITORY}&kind=secret`, services);
    await stage();
    await waitFor(() => expect(reads(asked).map((path) => new URLSearchParams(path.split("?")[1]).get("kind"))).toContain("secret"));
    const kinds = reads(asked).filter((path) => new URLSearchParams(path.split("?")[1]).get("kind") === "secret");
    expect(kinds.every((path) => new URLSearchParams(path.split("?")[1]).get("repository") === SECURITY_REPOSITORY)).toBe(true);
    expect(reads(asked).every((path) => new URLSearchParams(path.split("?")[1]).get("repository") === SECURITY_REPOSITORY)).toBe(true);
  });

  it("counts the repositories a live key sits in, not the keys", async () => {
    const figures = { ...whole.body.figures, secret: { ...whole.body.figures.secret, open: 5, repositories_with_open: ["acme/api", "acme/web"] } };
    const two: Recorded = { ...whole, body: { ...whole.body, figures } };
    const { services } = world({ reply: (one) => (/\/security(\?|$)/.test(one.path) ? two : undefined) });
    show("/a/21/security", services);
    expect(await stage()).toHaveTextContent(say("security.keys", { n: 2 }));
  });

  it("says the open keys alone where the whole list holds no critical problem, and no count of critical ones", async () => {
    const items = problems(whole.body).filter((one) => one.severity !== "critical");
    const none: Recorded = { ...whole, body: { ...whole.body, problems: { ...whole.body.problems, total: items.length, items } } };
    const { services } = world({ reply: (one) => (/\/security(\?|$)/.test(one.path) ? none : undefined) });
    show("/a/21/security", services);
    const region = await stage();
    // the floor: the line is drawn, on the key it does have
    expect(items.length).toBeGreaterThan(0);
    expect(region).toHaveTextContent(say("security.keys", { n: 1 }));
    expect(region).not.toHaveTextContent(say("security.critical", { n: "0’ı" }));
    expect(region).not.toHaveTextContent(`${say("security.critical", { n: "" }).trim()},`);
  });

  it("reads one repository when one is chosen, and closes the problem that was open", async () => {
    const other = problems(whole.body).find((one) => one.repository.full_name !== SECURITY_REPOSITORY) as SecurityProblem;
    const { services, asked } = world();
    show(`/a/21/security?problem=${other.problem_id}`, services);
    const picker = await screen.findByRole("combobox", { name: tr["repo.label"] });
    await waitFor(() => expect(within(picker).getAllByRole("option").map((one) => one.textContent))
      .toEqual([tr["repo.all"], ...whole.body.repositories_offered]));
    await userEvent.selectOptions(picker, SECURITY_REPOSITORY);
    await waitFor(async () => expect(await shown()).toEqual(titles(problems(oneRepository.body))));
    expect(new URLSearchParams(reads(asked).at(-1)?.split("?")[1] ?? "").get("repository")).toBe(SECURITY_REPOSITORY);
    expect((await stage()).querySelectorAll(".matrix tbody tr")).toHaveLength(1);
    // the list's first is the one open now, not the other repository's problem the address named before
    expect(within(await list()).getAllByRole("link", { name: /ayrıntıyı göster/ })[0]).toHaveAttribute("aria-current", "true");
  });

  it("counts no critical ones where the open problems in hand are not all of them, and still names every mark it draws", async () => {
    const part: Recorded = { ...whole, body: { ...whole.body, problems: { ...whole.body.problems, total: 240, items: whole.body.problems.items.slice(0, 3) } } };
    const { services } = world({ reply: (one) => (/\/security(\?|$)/.test(one.path) ? part : undefined) });
    show("/a/21/security", services);
    const region = await stage();
    const key = region.querySelector(".stage-key");
    expect(key).toHaveTextContent(tr["security.key.clean"]);
    // neither count is drawn: not the critical ones, and not the rest
    expect([...(key?.querySelectorAll("span") ?? [])].map((one) => one.textContent).filter((said) => /\d/.test(said ?? ""))).toEqual([]);
    expect(region.querySelector(".stage-lines")).not.toHaveTextContent(say("security.critical", { n: "" }).trim());
    // and yet each mark the matrix draws is named in the key, the orange one first
    expect([...(key?.querySelectorAll("span") ?? [])].slice(0, 2).map((one) => [one.querySelector("i")?.className, one.textContent]))
      .toEqual([["mark critical", tr["security.key.critical.some"]], ["mark warn", tr["security.key.open.some"]]]);
    expect(await list()).toHaveTextContent(say("security.more", { shown: 3, total: 240 }));
    // the cell still says its gravest: one orange square, and no more than that
    expect(region.querySelectorAll(".matrix .mark.critical")).toHaveLength(1);
  });

  it("says why there is nothing to draw, each reason in its own words", async () => {
    for (const state of ["unreadable", "no_repository", "account_off", "not_on"] as const) {
      const said: Recorded = { ...unreadable, body: { ...unreadable.body, state } };
      const { services } = world({ reply: (one) => (/\/security(\?|$)/.test(one.path) ? said : undefined) });
      const drawn = show("/a/22/security", services);
      expect(await within(drawn.container).findByText(tr[`security.state.${state}`])).toBeInTheDocument();
      expect(drawn.container.querySelector(".matrix")).toBeNull();
      expect(within(drawn.container).queryByRole("region", { name: tr["security.problems"] })).toBeNull();
      drawn.unmount();
    }
    expect(unreadable.body.state).toBe("unreadable");
  });

  it("says a problem that could not be read as a failure, and keeps the list", async () => {
    const broken = () => new Response(JSON.stringify({ type: "about:blank", title: "boom", status: 500 }),
                                      { status: 500, headers: { "content-type": "application/problem+json" } });
    const { services } = world({ reply: (one) => (one.path.includes("/security/problems/") ? broken() : undefined) });
    show("/a/21/security", services);
    expect(await within(await pane()).findByRole("alert")).toHaveTextContent(tr["load.failed"]);
    expect(await shown()).toEqual(titles(problems(whole.body)));
  });

  it("is in the menu, and reads the address as what it offers and nothing wider", async () => {
    const { services } = world();
    show("/a/21/security", services);
    const menu = within(await screen.findByRole("navigation", { name: tr["frame.nav"] }));
    expect(menu.getByRole("link", { name: tr["nav.security"] })).toHaveAttribute("aria-current", "page");
    expect([kindAsked("code"), kindAsked("secret"), kindAsked("dependency"), kindAsked("agent"), kindAsked("all"), kindAsked(null)])
      .toEqual(["code", "secret", "dependency", "agent", "", ""]);
  });
});
