import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ApiProblem, problemOf, Unreachable } from "../api/problem";
import { language } from "../i18n/language";
import { tr } from "../i18n/tr";
import { show, world } from "../test/console";
import afterScan from "../test/fixtures/security_after_code_scan.json";
import afterCheck from "../test/fixtures/security_after_rule_check.json";
import closed from "../test/fixtures/security_closure_closed.json";
import closureMissing from "../test/fixtures/security_closure_not_found.json";
import codeAfter from "../test/fixtures/security_code_after_closing.json";
import codeBefore from "../test/fixtures/security_code_before_closing.json";
import codeProblem from "../test/fixtures/security_code_problem_before_closing.json";
import scanAsked from "../test/fixtures/security_code_scan_asked.json";
import scanNoKey from "../test/fixtures/security_code_scan_key_missing.json";
import scanMissing from "../test/fixtures/security_code_scan_not_found.json";
import scanWaiting from "../test/fixtures/security_code_scan_waiting.json";
import secretProblem from "../test/fixtures/security_problem_secret.json";
import checkOff from "../test/fixtures/security_rule_check_account_not_allowed.json";
import checkAsked from "../test/fixtures/security_rule_check_asked.json";
import checkSilent from "../test/fixtures/security_rule_check_github_unavailable.json";
import checkRecent from "../test/fixtures/security_rule_check_recent.json";
import writable from "../test/fixtures/security_writable.json";
import { answer, type Asked, type Recorded } from "../test/server";
import { securityRefusal } from "./writes";

const say = (key: keyof typeof tr, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((words, [name, value]) => words.replace(`{${name}}`, String(value)), tr[key] as string);
const [API, WEB] = writable.body.repositories.map((row) => row.repository) as [{ repository_id: number; full_name: string }, { repository_id: number; full_name: string }];
const writes = (all: Asked[]) => all.filter((one) => one.method !== "GET");
const reads = (all: Asked[]) => all.filter((one) => one.method === "GET" && /\/security(\?|$)/.test(one.path));
const said = () => screen.getByRole("status");
const checkButton = () => screen.findByRole("button", { name: tr["security.act.check"] });
const scanButton = () => screen.getByRole("button", { name: tr["security.act.scan"] });
/** A world whose security screen reads `screens` in turn, and whose writes are answered by `to` in turn. */
function acting(screens: Recorded[], to: (Recorded | Response)[] = []) {
  const [left, replies] = [[...screens], [...to]];
  return world({
    reply: (one) => {
      if (one.method !== "GET") return replies.length > 1 ? replies.shift() : replies[0];
      if (!/\/21\/security(\?|$)/.test(one.path)) return undefined;
      return left.length > 1 ? left.shift() : left[0];
    },
  });
}

describe("what a reader starts on the security screen", () => {
  it("offers nothing to start until the screen is narrowed to one repository", async () => {
    const { services, asked } = acting([writable]);
    show("/a/21/security", services);
    expect(await screen.findByText(tr["security.act.pick"])).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: tr["security.act.check"] })).toBeNull();
    expect(screen.queryByRole("button", { name: tr["security.act.scan"] })).toBeNull();
    expect(writes(asked)).toEqual([]);
  });

  it("asks for a rule check of the repository chosen, says it was queued, and reads the screen again", async () => {
    const { services, asked } = acting([writable, writable, afterCheck], [checkAsked, checkRecent]);
    show(`/a/21/security?repo=${API.full_name}`, services);
    await userEvent.click(await checkButton());
    await waitFor(() => expect(said()).toHaveTextContent(say("security.said.check", { repo: API.full_name })));
    expect(said()).toHaveAttribute("data-tone", "saved");
    expect(writes(asked).map((one) => [one.method, one.path, one.body]))
      .toEqual([["POST", `/api/v1/installations/21/repositories/${API.repository_id}/rule-checks`, undefined]]);
    const before = reads(asked).length;
    expect(before).toBeGreaterThanOrEqual(2);
    // a second one a moment later is refused, with how long to wait as the server said it
    await userEvent.click(await checkButton());
    expect(checkRecent.headers["retry-after"]).toBe("600");
    await waitFor(() => expect(said()).toHaveTextContent(say("security.refused.recent", { n: 10 })));
    expect(said()).toHaveAttribute("data-tone", "refused");
    expect(reads(asked)).toHaveLength(before);
    // what was said is of that repository: it does not stay over another one
    await userEvent.selectOptions(screen.getByRole("combobox", { name: tr["repo.label"] }), WEB.full_name);
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    expect(await checkButton()).toBeEnabled();
  });

  it("asks once more before a code scan, scans in the console's language, and draws the cell as being scanned", async () => {
    const { services, asked } = acting([writable, afterScan], [scanAsked, scanWaiting]);
    show(`/a/21/security?repo=${API.full_name}`, services);
    await checkButton();
    await userEvent.click(scanButton());
    expect(screen.getByRole("group", { name: tr["security.act.scan"] })).toHaveTextContent(say("security.act.scan.ask", { repo: API.full_name }));
    expect(screen.queryByRole("button", { name: tr["security.act.check"] })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: tr["security.act.no"] }));
    expect(screen.queryByRole("group", { name: tr["security.act.scan"] })).toBeNull();
    expect(writes(asked)).toEqual([]);
    await userEvent.click(scanButton());
    await userEvent.click(screen.getByRole("button", { name: tr["security.act.scan.yes"] }));
    await waitFor(() => expect(said()).toHaveTextContent(say("security.said.scan", { repo: API.full_name })));
    expect(writes(asked).map((one) => [one.method, one.path, one.body]))
      .toEqual([["POST", `/api/v1/installations/21/repositories/${API.repository_id}/code-scans`, { lang: language() }]]);
    // the screen is read again: the code scan's cell says it is running
    expect(afterScan.body.repositories[0]?.code).toEqual({ state: "running" });
    expect(await within(await screen.findByRole("region", { name: tr["security.label"] })).findByText(tr["security.cell.running"])).toBeInTheDocument();
    // one that is already waiting is said so, and not as a new one
    await userEvent.click(scanButton());
    await userEvent.click(screen.getByRole("button", { name: tr["security.act.scan.yes"] }));
    expect(scanWaiting.body.created).toBe(false);
    await waitFor(() => expect(said()).toHaveTextContent(say("security.said.scan.waiting", { repo: API.full_name })));
  });

  it("offers no code scan for a repository the server offers none for", async () => {
    const { services } = acting([writable]);
    show(`/a/21/security?repo=${WEB.full_name}`, services);
    expect(writable.body.repositories[1]?.code).toBeNull();
    expect(await checkButton()).toBeEnabled();
    expect(screen.queryByRole("button", { name: tr["security.act.scan"] })).toBeNull();
  });

  it.each([
    ["an account with no key", scanNoKey, "security.refused.key"],
    ["a repository out of reach", scanMissing, "security.refused.gone"],
  ] as const)("says why a code scan of %s was not started", async (_why, refusal, words) => {
    const { services } = acting([writable], [refusal]);
    show(`/a/21/security?repo=${API.full_name}`, services);
    await checkButton();
    await userEvent.click(scanButton());
    await userEvent.click(screen.getByRole("button", { name: tr["security.act.scan.yes"] }));
    await waitFor(() => expect(said()).toHaveTextContent(tr[words]));
    expect(said()).toHaveAttribute("data-tone", "refused");
    expect(scanButton()).toBeEnabled();
  });

  it.each([
    ["GitHub is silent", checkSilent as Recorded, "security.refused.github"],
    ["the account is not on", checkOff as Recorded, "security.refused.account"],
  ] as const)("says why a check was not started while %s, and reads nothing again", async (_why, refusal, words) => {
    const { services, asked } = acting([writable], [refusal]);
    show(`/a/21/security?repo=${API.full_name}`, services);
    await userEvent.click(await checkButton());
    await waitFor(() => expect(said()).toHaveTextContent(tr[words]));
    const then = reads(asked).length;
    await new Promise((done) => setTimeout(done, 60));
    expect(reads(asked)).toHaveLength(then);
    expect(await checkButton()).toBeEnabled();
  });

  it("says the server could not be reached when a request got no answer", async () => {
    const { services } = world({
      reply: (one) => { if (one.method !== "GET") throw new TypeError("Failed to fetch"); return /\/21\/security(\?|$)/.test(one.path) ? writable : undefined; },
    });
    show(`/a/21/security?repo=${API.full_name}`, services);
    await userEvent.click(await checkButton());
    await waitFor(() => expect(said()).toHaveTextContent(tr["security.refused.unreachable"]));
  });
});

describe("closing a code scan's issue", () => {
  const problemPath = `/security/problems/${codeProblem.body.problem_id}`;
  const fingerprint = codeProblem.body.code.fingerprint;
  function closing(to: Recorded, before: Recorded = codeBefore) {
    let wrote = false;
    return world({
      reply: (one) => {
        if (one.method !== "GET") { wrote = true; return to; }
        if (one.path.endsWith(problemPath)) return codeProblem;
        if (/\/21\/security(\?|$)/.test(one.path)) return wrote && to.status === 200 ? codeAfter : before;
        return undefined;
      },
    });
  }
  const pane = () => screen.findByRole("region", { name: tr["security.selected"] });

  it("asks once more, closes it by its fingerprint, and reads the screen again without it", async () => {
    const { services, asked } = closing(closed);
    show(`/a/21/security?kind=code&problem=${codeProblem.body.problem_id}`, services);
    await userEvent.click(await within(await pane()).findByRole("button", { name: tr["security.close"] }));
    expect(await pane()).toHaveTextContent(tr["security.close.ask"]);
    await userEvent.click(within(await pane()).getByRole("button", { name: tr["security.act.no"] }));
    expect(writes(asked)).toEqual([]);
    await userEvent.click(within(await pane()).getByRole("button", { name: tr["security.close"] }));
    await userEvent.click(within(await pane()).getByRole("button", { name: tr["security.close.yes"] }));
    await waitFor(() => expect(writes(asked)).toHaveLength(1));
    expect(writes(asked).map((one) => [one.method, one.path])).toEqual([
      ["PUT", `/api/v1/installations/21/repositories/${codeProblem.body.repository.repository_id}/code-findings/${fingerprint}/closure`],
    ]);
    // the list is read again and holds it no more, and the pane has nothing chosen
    expect(codeAfter.body.problems.total).toBe(0);
    expect(await screen.findByText(tr["security.none.filtered"])).toBeInTheDocument();
    expect(await pane()).toHaveTextContent(tr["security.pick"]);
  });

  it("says a closing the server did not take, and leaves the pane on the problem it was on", async () => {
    // the whole list, where the code scan's issue is not the first: a pane that moved would show another problem
    const { services } = closing(closureMissing, writable);
    expect(writable.body.problems.items[0]?.problem_id).not.toBe(codeProblem.body.problem_id);
    expect(writable.body.problems.items.some((item) => item.problem_id === codeProblem.body.problem_id)).toBe(true);
    show(`/a/21/security?problem=${codeProblem.body.problem_id}`, services);
    await userEvent.click(await within(await pane()).findByRole("button", { name: tr["security.close"] }));
    await userEvent.click(within(await pane()).getByRole("button", { name: tr["security.close.yes"] }));
    expect(await within(await pane()).findByRole("alert")).toHaveTextContent(tr["security.refused.gone"]);
    await new Promise((done) => setTimeout(done, 60));
    expect(within(await pane()).getByRole("button", { name: tr["security.close"] })).toBeInTheDocument();
    expect(await pane()).toHaveTextContent(codeProblem.body.place.path);
  });

  it("offers no closing for a problem a rule found", async () => {
    const { services } = world();
    show(`/a/21/security?problem=${secretProblem.body.problem_id}`, services);
    const region = await pane();
    await within(region).findByRole("heading", { level: 3 });
    expect("code" in secretProblem.body).toBe(false);
    expect(within(region).queryByRole("button", { name: tr["security.close"] })).toBeNull();
  });
});

describe("the words for a security request that was not taken", () => {
  it("words each refusal the server recorded by its code, and how long to wait where the server said", async () => {
    const said_ = async (one: Recorded) => securityRefusal(await problemOf(answer(one)));
    expect(await said_(checkRecent)).toBe(say("security.refused.recent", { n: 10 }));
    expect(await said_(scanNoKey)).toBe(tr["security.refused.key"]);
    expect(await said_(checkOff)).toBe(tr["security.refused.account"]);
    expect(await said_(checkSilent)).toBe(tr["security.refused.github"]);
    expect(await said_(scanMissing)).toBe(tr["security.refused.gone"]);
    // WHAT NO RECORDING HOLDS: a check refused with no time named, a minute and a second rounded up, and two requests at once
    expect(securityRefusal(new ApiProblem(429, "rule_check_recent"))).toBe(tr["security.refused.recent.soon"]);
    expect(securityRefusal(new ApiProblem(429, "rule_check_recent", { retryAfterS: 61 }))).toBe(say("security.refused.recent", { n: 2 }));
    expect(securityRefusal(new ApiProblem(503, "busy"))).toBe(tr["security.refused.busy"]);
    expect(securityRefusal(new ApiProblem(500, "internal_error"))).toBe(tr["security.refused.any"]);
    expect(securityRefusal(new Error("anything"))).toBe(tr["security.refused.any"]);
    expect(securityRefusal(new Unreachable())).toBe(tr["security.refused.unreachable"]);
  });
});
