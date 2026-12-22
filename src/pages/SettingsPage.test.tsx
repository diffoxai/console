import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ApiProblem, problemOf, Unreachable } from "../api/problem";
import { dayOf, dayWithYear } from "../i18n/numbers";
import { tr } from "../i18n/tr";
import { limitOf } from "../settings/LimitsCard";
import { namesOf, USUAL_BRANCHES, withBranches } from "../settings/RepositoriesCard";
import { languageName } from "../settings/ReviewCard";
import { refusalOf } from "../settings/saves";
import { show, world } from "../test/console";
import account from "../test/fixtures/settings_account.json";
import accountDaily from "../test/fixtures/settings_account_daily_50.json";
import accountForbidden from "../test/fixtures/settings_account_forbidden.json";
import accountLangTr from "../test/fixtures/settings_account_lang_tr.json";
import accountNotesOff from "../test/fixtures/settings_account_notes_off.json";
import accountRange from "../test/fixtures/settings_account_out_of_range.json";
import accountStale from "../test/fixtures/settings_account_stale.json";
import accountPerPull from "../test/fixtures/settings_account_per_pull_request_0.json";
import accountPlain from "../test/fixtures/settings_account_plain.json";
import accountUltra from "../test/fixtures/settings_account_ultra.json";
import accountWeekly from "../test/fixtures/settings_account_weekly_default.json";
import everyApi from "../test/fixtures/settings_every_api.json";
import everyWeb from "../test/fixtures/settings_every_web.json";
import keyAbsent from "../test/fixtures/settings_key_absent.json";
import keyEmpty from "../test/fixtures/settings_key_empty.json";
import keyForbidden from "../test/fixtures/settings_key_forbidden.json";
import keyMember from "../test/fixtures/settings_key_member.json";
import keyNoVault from "../test/fixtures/settings_key_no_vault.json";
import keyPresent from "../test/fixtures/settings_key_present.json";
import keyRateLimited from "../test/fixtures/settings_key_rate_limited.json";
import keyRefused from "../test/fixtures/settings_key_refused.json";
import keyRemoved from "../test/fixtures/settings_key_removed.json";
import keySaved from "../test/fixtures/settings_key_saved.json";
import keyShape from "../test/fixtures/settings_key_shape.json";
import keyStale from "../test/fixtures/settings_key_stale.json";
import keyUnreachable from "../test/fixtures/settings_key_unreachable.json";
import keyVaultUnavailable from "../test/fixtures/settings_key_vault_unavailable.json";
import repositories from "../test/fixtures/settings_repositories.json";
import repositoriesAfter from "../test/fixtures/settings_repositories_after_switches.json";
import repositoriesMember from "../test/fixtures/settings_repositories_member.json";
import repositoriesMemberUnreadable from "../test/fixtures/settings_repositories_member_unreadable.json";
import repositoriesPlain from "../test/fixtures/settings_repositories_plain.json";
import repositoriesUnreadable from "../test/fixtures/settings_repositories_unreadable.json";
import branchAdded from "../test/fixtures/settings_repository_api_branch_added.json";
import branchRemoved from "../test/fixtures/settings_repository_api_branch_removed.json";
import apiInherit from "../test/fixtures/settings_repository_api_inherit.json";
import apiManual from "../test/fixtures/settings_repository_api_manual.json";
import apiScanOff from "../test/fixtures/settings_repository_api_scan_off.json";
import apiUltra from "../test/fixtures/settings_repository_api_ultra.json";
import badBranch from "../test/fixtures/settings_repository_bad_branch.json";
import forbidden from "../test/fixtures/settings_repository_forbidden.json";
import githubDown from "../test/fixtures/settings_repository_github_unavailable.json";
import notOffered from "../test/fixtures/settings_repository_not_offered.json";
import stale from "../test/fixtures/settings_repository_stale.json";
import webAutomatic from "../test/fixtures/settings_repository_web_automatic.json";
import webScan from "../test/fixtures/settings_repository_web_scan.json";
import { answer, type Asked, type Recorded } from "../test/server";
import { SECTIONS } from "./SettingsPage";

const say = (key: keyof typeof tr, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((words, [name, value]) => words.replace(`{${name}}`, String(value)), tr[key] as string);
const [API, WEB, VAULT] = repositories.body.items.map((item) => item.repository.full_name) as [string, string, string];
const card = (title: string) => screen.findByRole("region", { name: title });
const repos = () => card(tr["settings.repos.title"]);
const reviewSwitch = (repo: string) => screen.findByRole("switch", { name: say("settings.repos.review.label", { repo }) });
const scanSwitch = (repo: string) => screen.findByRole("switch", { name: say("settings.repos.scan.label", { repo }) });
const branchField = (repo: string) => screen.findByRole("combobox", { name: say("settings.repos.skip.label", { repo }) });
// THE PAGE'S OWN LINE, at its head: the first status of the page. A card says its own outcome too (`inCard`).
const said = () => screen.getAllByRole("status")[0] as HTMLElement;
const inCard = (region: HTMLElement) => within(region).getByRole("status");
const writes = (asked: Asked[]) => asked.filter((one) => one.method !== "GET");
const sent = (asked: Asked[]) => writes(asked).map((one) => [one.method, one.path.replace("/api/v1/installations/", ""), one.ifMatch, one.body]);
const chips = async (repo: string) => {
  const row = (await reviewSwitch(repo)).closest("li") as HTMLElement;
  return [...row.querySelectorAll(".tag.branch .mono")].map((one) => one.textContent);
};
/** A world whose saves are answered by `saves`, by method and the end of the path, each answer used once in turn. */
function saving(saves: Record<string, Recorded[]>, reads: Record<string, Recorded[]> = {}) {
  const left = Object.fromEntries(Object.entries({ ...saves, ...reads }).map(([key, all]) => [key, [...all]]));
  return world({
    reply: (one) => {
      const key = Object.keys(left).find((name) => {
        const [method, tail] = name.split(" ") as [string, string];
        return one.method === method && one.path.endsWith(tail);
      });
      if (key === undefined) return undefined;
      const all = left[key] as Recorded[];
      return all.length > 1 ? all.shift() : all[0];
    },
  });
}

describe("the settings screen", () => {
  it("is in the menu, and lists its sections", async () => {
    const { services } = world();
    show("/a/21/settings", services);
    expect(await screen.findByRole("heading", { level: 1, name: tr["settings.title"] })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: tr["nav.settings"] })).toHaveAttribute("href", "/a/21/settings");
    expect(screen.getByText(say("settings.sub.owner", { login: "acme" }))).toBeInTheDocument();
    const nav = within(screen.getByRole("navigation", { name: tr["settings.nav"] }));
    expect(nav.getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")]))
      .toEqual(SECTIONS.map(([anchor, name]) => [tr[name], `#${anchor}`]));
    for (const [anchor, name] of SECTIONS) expect(await card(tr[name])).toHaveAttribute("id", anchor);
    expect(said()).toHaveTextContent(tr["settings.said.idle"]);
  });

  it("draws each repository as it is stored, and nothing to press for one diffox no longer reaches", async () => {
    const { services, asked } = world();
    show("/a/21/settings", services);
    const region = await repos();
    expect(region).toHaveTextContent(say("settings.repos.count", { n: repositories.body.items.length }));
    expect(region).toHaveTextContent(say("settings.repos.lead.mention", { mention: account.body.mention }));
    expect(within(region).getByRole("link", { name: tr["settings.repos.add"] }))
      .toHaveAttribute("href", repositories.body.add_repository_url);
    expect(await reviewSwitch(API)).toBeChecked();
    expect(await scanSwitch(API)).toBeChecked();
    expect(await reviewSwitch(WEB)).not.toBeChecked();
    expect(await scanSwitch(WEB)).not.toBeChecked();
    expect(await chips(API)).toEqual(["staging"]);
    expect(await chips(WEB)).toEqual(["staging", "release/*"]);
    const [api, , vault] = repositories.body.items;
    expect(region).toHaveTextContent(say("settings.repos.last", { day: dayOf(String(api?.last_review_at).slice(0, 10)) }));
    // the repository GitHub's whole list no longer holds: said, and nothing of it can be pressed
    expect(vault?.accessible).toBe(false);
    const gone = (await reviewSwitch(VAULT)).closest("li") as HTMLElement;
    expect(gone).toHaveTextContent(tr["settings.repos.gone"]);
    expect(within(gone).getAllByRole("switch").every((one) => (one as HTMLButtonElement).disabled)).toBe(true);
    expect(within(gone).queryByRole("combobox", { name: say("settings.repos.skip.label", { repo: VAULT }) })).toBeNull();
    // it skips no branch and none can be added: said, not left as a label with nothing after it
    expect(gone.querySelector(".repo-set-skip")).toHaveTextContent(`${tr["settings.repos.skip"]}${tr["settings.repos.skip.none"]}`);
    expect(((await reviewSwitch(API)).closest("li") as HTMLElement).querySelector(".repo-set-skip"))
      .not.toHaveTextContent(tr["settings.repos.skip.none"]);
    expect((await reviewSwitch(API)).closest("li")).not.toHaveTextContent(tr["settings.repos.gone"]);
    expect(await reviewSwitch(API)).toBeEnabled();
    // the usual names are offered to every branch field
    expect([...region.querySelectorAll("#usual-branches option")].map((one) => one.getAttribute("value"))).toEqual(USUAL_BRANCHES);
    expect(await branchField(API)).toHaveAttribute("list", "usual-branches");
    expect(writes(asked)).toEqual([]);
    // GitHub's list was read whole: nothing is said about it
    expect(repositories.body.list_state).toBe("complete");
    expect(region).not.toHaveTextContent(tr["settings.repos.unreadable"]);
    expect(region).not.toHaveTextContent(tr["settings.repos.cut"]);
  });

  it("says GitHub's list was cut short, in other words than for one it did not give", async () => {
    // THE RECORDED LIST WITH ONE WORD CHANGED: no recording holds a list GitHub cut, which takes more repositories than a test world has
    const cut = { ...repositories, body: { ...repositories.body, list_state: "cut" } };
    const { services } = saving({}, { "GET /installations/21/repositories": [cut] });
    show("/a/21/settings", services);
    expect(await within(await repos()).findByText(tr["settings.repos.cut"])).toBeInTheDocument();
    expect(await repos()).not.toHaveTextContent(tr["settings.repos.unreadable"]);
  });

  it("offers no branch for every repository where there is one to set, and none to a member", async () => {
    // THE RECORDED LISTS REARRANGED, their rows as recorded: the owner's account with one repository, and the member's with two
    const [first, second] = repositories.body.items;
    const one = { ...repositories, body: { ...repositories.body, items: [first] } };
    const two = { ...repositoriesMember, body: { ...repositoriesMember.body, items: [first, second] } };
    const { services } = saving({}, { "GET /installations/21/repositories": [one], "GET /installations/22/repositories": [two] });
    const owner = show("/a/21/settings", services);
    expect(await branchField(API)).toBeInTheDocument();
    expect(screen.queryByLabelText(tr["settings.repos.every"])).toBeNull();
    owner.unmount();
    show("/a/22/settings", services);
    expect(await reviewSwitch(WEB)).toBeDisabled();
    expect(screen.queryByLabelText(tr["settings.repos.every"])).toBeNull();
  });

  it("links to GitHub for adding a repository only when the address is GitHub's", async () => {
    // THE RECORDED LIST WITH ITS ADDRESS CHANGED: the server writes that address itself, and the page still opens no other site's
    const elsewhere = { ...repositories, body: { ...repositories.body, add_repository_url: "https://example.com/organizations/acme" } };
    const { services } = saving({}, { "GET /installations/21/repositories": [elsewhere] });
    show("/a/21/settings", services);
    expect(await reviewSwitch(API)).toBeEnabled();
    expect(screen.queryByRole("link", { name: tr["settings.repos.add"] })).toBeNull();
  });

  it("shows the product the server itself decides for a repository, and offers no choice over it", async () => {
    // THE RECORDED LIST WITH ONE REPOSITORY'S PRODUCT DECIDED BY THE SERVER: a setting of the server's own, which no test world's API sets
    const [first, ...rest] = repositories.body.items;
    const decided = { ...first, effective: { ...first?.effective, product: "ultra", product_source: "deployment" } };
    const list = { ...repositories, body: { ...repositories.body, items: [decided, ...rest] } };
    const { services } = saving({}, { "GET /installations/21/repositories": [list] });
    show("/a/21/settings", services);
    const row = (await reviewSwitch(API)).closest("li") as HTMLElement;
    expect(within(row).queryByRole("combobox", { name: say("settings.repos.product.label", { repo: API }) })).toBeNull();
    expect(row.querySelector(".repo-set-line")).toHaveTextContent(tr["settings.product.ultra"]);
    expect(await screen.findByRole("combobox", { name: say("settings.repos.product.label", { repo: WEB }) })).toBeEnabled();
  });

  it("lists a member nothing when GitHub did not say what they see, and says why", async () => {
    const { services } = saving({}, { "GET /installations/22/repositories": [repositoriesMemberUnreadable] });
    show("/a/22/settings", services);
    const region = await repos();
    expect(repositoriesMemberUnreadable.body.items).toEqual([]);
    expect(region).toHaveTextContent(tr["settings.repos.unreadable"]);
    expect(region).toHaveTextContent(tr["settings.repos.none"]);
    expect(screen.queryAllByRole("switch", { name: /pull request/ })).toEqual([]);
  });

  it("saves a switch as it is flipped, over the tag it read, and the next over the tag that save answered", async () => {
    const { services, asked } = saving({ "PATCH /repositories/501/settings": [apiManual], "PATCH /repositories/502/settings": [webScan] });
    show("/a/21/settings", services);
    await userEvent.click(await reviewSwitch(API));
    await waitFor(async () => expect(await reviewSwitch(API)).not.toBeChecked());
    expect(said()).toHaveTextContent(say("settings.said.saved", { what: API }));
    expect(said()).toHaveAttribute("data-tone", "saved");
    await userEvent.click(await scanSwitch(WEB));
    await waitFor(async () => expect(await scanSwitch(WEB)).toBeChecked());
    expect(sent(asked)).toEqual([
      ["PATCH", "21/repositories/501/settings", repositories.headers.etag, { mode: "manual" }],
      ["PATCH", "21/repositories/502/settings", apiManual.headers.etag, { code_scan: true }],
    ]);
    expect(apiManual.headers.etag).not.toBe(repositories.headers.etag);
    // the other repository is as it was
    expect(await scanSwitch(API)).toBeChecked();
  });

  it("turns reviewing back on by naming the mode, and scanning off by saying so", async () => {
    const { services, asked } = saving({ "PATCH /repositories/502/settings": [webAutomatic], "PATCH /repositories/501/settings": [apiScanOff] });
    show("/a/21/settings", services);
    await userEvent.click(await reviewSwitch(WEB));
    await waitFor(async () => expect(await reviewSwitch(WEB)).toBeChecked());
    await userEvent.click(await scanSwitch(API));
    await waitFor(async () => expect(await scanSwitch(API)).not.toBeChecked());
    expect(sent(asked).map((one) => one[3])).toEqual([{ mode: "automatic" }, { code_scan: false }]);
  });

  it("gives two changes made at once their turns: the second is decided from what the first left", async () => {
    const { services, asked } = saving({ "PATCH /repositories/501/settings": [branchAdded, branchRemoved] });
    show("/a/21/settings", services);
    const field = await branchField(API);
    // both entered before either save has answered
    fireEvent.change(field, { target: { value: "develop" } });
    fireEvent.keyDown(field, { key: "Enter" });
    fireEvent.change(field, { target: { value: "hotfix" } });
    fireEvent.keyDown(field, { key: "Enter" });
    await waitFor(() => expect(writes(asked)).toHaveLength(2));
    expect(branchAdded.body.stored.skip_branches).toEqual(["staging", "develop"]);
    expect(sent(asked)).toEqual([
      ["PATCH", "21/repositories/501/settings", repositories.headers.etag, { skip_branches: ["staging", "develop"] }],
      // not `["staging", "hotfix"]`, which is what the screen showed when it was typed
      ["PATCH", "21/repositories/501/settings", branchAdded.headers.etag, { skip_branches: ["staging", "develop", "hotfix"] }],
    ]);
  });

  it("saves a repository's product, and puts it back to the account's with null", async () => {
    const { services, asked } = saving({ "PATCH /repositories/501/settings": [apiUltra, apiInherit] });
    show("/a/21/settings", services);
    const choice = await screen.findByRole("combobox", { name: say("settings.repos.product.label", { repo: API }) });
    expect(choice).toHaveValue("");
    expect(within(choice).getAllByRole("option").map((one) => one.textContent)).toEqual([
      say("settings.repos.product.account", { product: tr["settings.product.diffox"] }), tr["settings.product.diffox"], tr["settings.product.ultra"],
    ]);
    await userEvent.selectOptions(choice, "ultra");
    await waitFor(() => expect(choice).toHaveValue("ultra"));
    await userEvent.selectOptions(choice, "");
    await waitFor(() => expect(choice).toHaveValue(""));
    expect(sent(asked).map((one) => one[3])).toEqual([{ product: "ultra" }, { product: null }]);
  });

  it("adds the branches typed into a repository's field, each once, and takes one off", async () => {
    const { services, asked } = saving({ "PATCH /repositories/501/settings": [branchAdded, branchRemoved] });
    show("/a/21/settings", services);
    const field = await branchField(API);
    await userEvent.type(field, "staging, develop develop{Enter}");
    await waitFor(async () => expect(await chips(API)).toEqual(["staging", "develop"]));
    expect(field).toHaveValue("");
    await userEvent.click(screen.getByRole("button", { name: say("settings.repos.skip.remove", { repo: API, branch: "staging" }) }));
    await waitFor(async () => expect(await chips(API)).toEqual(["develop"]));
    expect(sent(asked).map((one) => one[3])).toEqual([{ skip_branches: ["staging", "develop"] }, { skip_branches: ["develop"] }]);
    // the other repository's branches were not sent and did not move
    expect(await chips(WEB)).toEqual(["staging", "release/*"]);
  });

  it("sends nothing for a branch the repository already skips, and says nothing changed", async () => {
    const { services, asked } = world();
    show("/a/21/settings", services);
    await userEvent.type(await branchField(API), "staging{Enter}");
    await waitFor(() => expect(said()).toHaveTextContent(tr["settings.said.same"]));
    expect(writes(asked)).toEqual([]);
    expect(await chips(API)).toEqual(["staging"]);
  });

  it("adds a branch to every repository diffox reaches, each save over the tag the one before answered", async () => {
    const { services, asked } = saving({ "PATCH /repositories/501/settings": [everyApi], "PATCH /repositories/502/settings": [everyWeb] });
    show("/a/21/settings", services);
    const reached = repositories.body.items.filter((item) => item.accessible !== false).length;
    expect(reached).toBe(2);
    expect(await repos()).toHaveTextContent(say("settings.repos.every.note", { n: reached }));
    await userEvent.type(screen.getByLabelText(tr["settings.repos.every"]), "main{Enter}");
    await waitFor(() => expect(said()).toHaveTextContent(say("settings.repos.saved.every", { branches: "main", n: reached })));
    expect(sent(asked)).toEqual([
      ["PATCH", "21/repositories/501/settings", repositories.headers.etag, { skip_branches: ["staging", "main"] }],
      ["PATCH", "21/repositories/502/settings", everyApi.headers.etag, { skip_branches: ["staging", "release/*", "main"] }],
    ]);
    expect(await chips(API)).toEqual(["staging", "main"]);
    expect(await chips(WEB)).toEqual(["staging", "release/*", "main"]);
    expect(await chips(VAULT)).toEqual([]);
  });

  it("sends nothing for a branch every repository already skips", async () => {
    const { services, asked } = world();
    show("/a/21/settings", services);
    // Enter in an empty field, or one that holds only blanks and commas, is nothing asked: the line at the head stays
    await userEvent.type(await screen.findByLabelText(tr["settings.repos.every"]), "{Enter}");
    await userEvent.type(await branchField(API), " , {Enter}");
    expect(said()).toHaveTextContent(tr["settings.said.idle"]);
    expect(await branchField(API)).toHaveValue(" , ");
    await userEvent.type(screen.getByLabelText(tr["settings.repos.every"]), "staging{Enter}");
    await waitFor(() => expect(said()).toHaveTextContent(say("settings.repos.saved.everyNone", { branches: "staging" })));
    expect(writes(asked)).toEqual([]);
  });

  it("says a repository skips no branch only where none can be added, and that one was never reviewed", async () => {
    // THE RECORDED LIST WITH ONE REPOSITORY EMPTIED: every reachable repository of the recording skips a branch and was reviewed
    const [first, ...rest] = repositories.body.items;
    const bare = { ...first, last_review_at: null, stored: { ...first?.stored, skip_branches: [] } };
    const { services } = saving({}, { "GET /installations/21/repositories": [{ ...repositories, body: { ...repositories.body, items: [bare, ...rest] } }] });
    show("/a/21/settings", services);
    const row = (await reviewSwitch(API)).closest("li") as HTMLElement;
    expect(await chips(API)).toEqual([]);
    expect(await branchField(API)).toBeEnabled();
    expect(row.querySelector(".repo-set-skip")).not.toHaveTextContent(tr["settings.repos.skip.none"]);
    expect(row).toHaveTextContent(tr["settings.repos.never"]);
    expect(row).not.toHaveTextContent(tr["settings.repos.last"].replace(" {day}", ""));
    // control: the repository beside it was reviewed, and says when
    expect((await reviewSwitch(WEB)).closest("li")).toHaveTextContent(tr["settings.repos.last"].replace(" {day}", ""));
    expect((await reviewSwitch(WEB)).closest("li")).not.toHaveTextContent(tr["settings.repos.never"]);
  });

  it("reads the settings again when a save lost to somebody else's, says so, and saves next over the new tag", async () => {
    const { services, asked } = saving(
      { "PATCH /repositories/502/settings": [stale, webScan] }, { "GET /installations/21/repositories": [repositories, repositoriesAfter] });
    show("/a/21/settings", services);
    expect(await reviewSwitch(API)).toBeChecked();
    await userEvent.click(await reviewSwitch(WEB));
    await waitFor(() => expect(said()).toHaveTextContent(tr["settings.refused.moved"]));
    expect(said()).toHaveAttribute("data-tone", "refused");
    // what is stored now is what the screen shows: somebody turned acme/api's reviewing off meanwhile
    await waitFor(async () => expect(await reviewSwitch(API)).not.toBeChecked());
    expect(asked.filter((one) => one.method === "GET" && one.path.endsWith("/21/repositories"))).toHaveLength(2);
    await userEvent.click(await scanSwitch(WEB));
    await waitFor(() => expect(writes(asked)).toHaveLength(2));
    expect(sent(asked).map((one) => one[2])).toEqual([repositories.headers.etag, repositoriesAfter.headers.etag]);
  });

  it.each([
    ["an owner whose ownership was taken away", forbidden, "settings.refused.forbidden"],
    ["GitHub not answering", githubDown, "settings.refused.github"],
    ["a name that cannot be a branch", badBranch, "settings.refused.branch"],
  ] as const)("says why a save was refused for %s, and changes nothing", async (_why, refusal, words) => {
    const { services } = saving({ "PATCH /repositories/501/settings": [refusal] });
    show("/a/21/settings", services);
    await userEvent.click(await reviewSwitch(API));
    await waitFor(() => expect(said()).toHaveTextContent(tr[words]));
    expect(said()).toHaveAttribute("data-tone", "refused");
    expect(await reviewSwitch(API)).toBeChecked();
    expect(await chips(API)).toEqual(["staging"]);
  });

  it("says the server could not be reached when a save got no answer", async () => {
    const { services } = world({ reply: (one) => { if (one.method === "PATCH") throw new TypeError("Failed to fetch"); return undefined; } });
    show("/a/21/settings", services);
    await userEvent.click(await reviewSwitch(API));
    await waitFor(() => expect(said()).toHaveTextContent(tr["settings.refused.unreachable"]));
    expect(await reviewSwitch(API)).toBeChecked();
  });

  it("says GitHub's list was not read, and still draws what the account stored", async () => {
    const { services } = saving({}, { "GET /installations/21/repositories": [repositoriesUnreadable] });
    show("/a/21/settings", services);
    expect(await within(await repos()).findByText(tr["settings.repos.unreadable"])).toBeInTheDocument();
    expect(repositoriesUnreadable.body.items.map((item) => item.accessible)).toEqual([null, null, null]);
    // nobody knows a repository is gone, so none is said to be and each can still be set
    expect(await repos()).not.toHaveTextContent(tr["settings.repos.gone"]);
    expect(await reviewSwitch(VAULT)).toBeEnabled();
  });

  it("says what each control of a repository is on the control's own line, for a screen too narrow for the list's head", async () => {
    const { services } = world();
    show("/a/21/settings", services);
    const row = (await reviewSwitch(API)).closest("li") as HTMLElement;
    const cells = [...row.querySelectorAll<HTMLElement>(".repo-set-line > .repo-set-cell")];
    // the name a narrow screen draws beside the control is the column's own, in the head's order
    const head = [...(await repos()).querySelectorAll(".repo-set-head > span")].map((one) => one.textContent);
    expect(head).toEqual([tr["settings.repos.col.repo"], tr["settings.repos.col.review"], tr["settings.repos.col.scan"], tr["settings.repos.col.product"]]);
    expect(cells.map((cell) => cell.dataset.label)).toEqual(head.slice(1));
    // and each line holds the one control it names
    expect(cells.map((cell) => [cell.children.length, cell.firstElementChild?.getAttribute("aria-label")])).toEqual([
      [1, say("settings.repos.review.label", { repo: API })], [1, say("settings.repos.scan.label", { repo: API })],
      [1, say("settings.repos.product.label", { repo: API })]]);
  });

  it("offers a product and a code scan only where the server does", async () => {
    const plain = saving({}, { "GET /installations/21/repositories": [repositoriesPlain], "GET /installations/21/settings": [accountPlain] });
    show("/a/21/settings", plain.services);
    expect(await reviewSwitch(API)).toBeChecked();
    expect(accountPlain.body.product.offered).toEqual([]);
    expect(repositoriesPlain.body.items.some((item) => item.code_scan_offered)).toBe(false);
    expect(screen.queryByRole("radiogroup")).toBeNull();
    expect(screen.queryByRole("switch", { name: say("settings.repos.scan.label", { repo: API }) })).toBeNull();
    expect(screen.queryByRole("combobox", { name: say("settings.repos.product.label", { repo: API }) })).toBeNull();
    expect(await repos()).not.toHaveTextContent(tr["settings.repos.col.scan"]);
    expect(await repos()).not.toHaveTextContent(tr["settings.repos.col.product"]);
    // and no line for either under a repository's name: the one control there is is the review's
    const cells = [...((await reviewSwitch(API)).closest("li") as HTMLElement).querySelectorAll<HTMLElement>(".repo-set-cell")];
    expect(cells.map((cell) => cell.dataset.label)).toEqual([tr["settings.repos.col.review"]]);
  });

  it("saves the account's product, over the settings' own tag", async () => {
    const { services, asked } = saving({ "PATCH /installations/21/settings": [accountUltra, account] });
    show("/a/21/settings", services);
    const group = within(await screen.findByRole("radiogroup", { name: tr["settings.review.product"] }));
    const [diffox, ultra] = group.getAllByRole("radio") as [HTMLElement, HTMLElement];
    expect(diffox).toBeChecked();
    expect(ultra).not.toBeChecked();
    await userEvent.click(diffox);
    expect(writes(asked)).toEqual([]);
    await userEvent.click(ultra);
    await waitFor(() => expect(ultra).toBeChecked());
    expect(diffox).not.toBeChecked();
    // a repository that follows the account says what the account runs now
    expect(await screen.findByRole("combobox", { name: say("settings.repos.product.label", { repo: API }) }))
      .toHaveTextContent(say("settings.repos.product.account", { product: tr["settings.product.ultra"] }));
    await userEvent.click(diffox);
    await waitFor(() => expect(diffox).toBeChecked());
    expect(sent(asked)).toEqual([
      ["PATCH", "21/settings", account.headers.etag, { product: "ultra" }],
      ["PATCH", "21/settings", accountUltra.headers.etag, { product: null }],
    ]);
    expect(said()).toHaveTextContent(say("settings.said.saved", { what: tr["settings.review.product"] }));
  });

  it("saves the review language and the change summary", async () => {
    const { services, asked } = saving({ "PATCH /installations/21/settings": [accountLangTr, accountNotesOff, account] });
    show("/a/21/settings", services);
    const lang = await screen.findByRole("combobox", { name: tr["settings.review.lang"] });
    expect(lang).toHaveValue("");
    expect(within(lang).getAllByRole("option").map((one) => one.textContent))
      .toEqual([tr["settings.review.lang.default"], ...account.body.lang.offered.map(languageName)]);
    await userEvent.selectOptions(lang, "tr");
    await waitFor(() => expect(lang).toHaveValue("tr"));
    const notes = screen.getByRole("switch", { name: tr["settings.review.notes"] });
    expect(notes).toBeChecked();
    await userEvent.click(notes);
    await waitFor(() => expect(notes).not.toBeChecked());
    await userEvent.selectOptions(lang, "");
    await waitFor(() => expect(lang).toHaveValue(""));
    expect(sent(asked)).toEqual([
      ["PATCH", "21/settings", account.headers.etag, { lang: "tr" }],
      ["PATCH", "21/settings", accountLangTr.headers.etag, { change_notes: false }],
      ["PATCH", "21/settings", accountNotesOff.headers.etag, { lang: null }],
    ]);
  });

  it("saves a limit when its field is left, an empty field as the default, and nothing that is not a number", async () => {
    const { services, asked } = saving({ "PATCH /installations/21/settings": [accountDaily, accountWeekly, accountPerPull] });
    show("/a/21/settings", services);
    const region = await card(tr["settings.limits.title"]);
    const { daily, weekly, per_pull_request: perPull } = account.body.limits;
    expect(region).toHaveTextContent(say("settings.limits.daily.help", { n: daily.default, used: daily.used_today }));
    expect(region).toHaveTextContent(say("settings.limits.weekly.help", { used: weekly.used_this_week }));
    expect(region).toHaveTextContent(say("settings.limits.perPull.help", { n: perPull.default }));
    const field = (name: keyof typeof tr) => within(region).getByRole("textbox", { name: tr[name] });
    expect(field("settings.limits.daily")).toHaveValue("");
    expect(field("settings.limits.daily")).toHaveAttribute("placeholder", String(daily.default));
    expect(field("settings.limits.weekly")).toHaveValue(String(weekly.value));
    expect(field("settings.limits.weekly")).toHaveAttribute("placeholder", tr["settings.limits.none"]);
    // left as it was: nothing to save
    await userEvent.click(field("settings.limits.daily"));
    await userEvent.tab();
    expect(writes(asked)).toEqual([]);
    await userEvent.type(field("settings.limits.daily"), "50");
    expect(writes(asked)).toEqual([]);
    await userEvent.tab();
    await waitFor(() => expect(field("settings.limits.daily")).toHaveValue(String(accountDaily.body.limits.daily.value)));
    await userEvent.clear(field("settings.limits.weekly"));
    await userEvent.type(field("settings.limits.weekly"), "{Enter}");
    await waitFor(() => expect(said()).toHaveTextContent(say("settings.said.saved", { what: tr["settings.limits.weekly"] })));
    await userEvent.type(field("settings.limits.perPull"), "0{Enter}");
    await waitFor(() => expect(writes(asked)).toHaveLength(3));
    expect(sent(asked).map((one) => [one[2], one[3]])).toEqual([
      [account.headers.etag, { limits: { daily: 50 } }],
      [accountDaily.headers.etag, { limits: { weekly: null } }],
      [accountWeekly.headers.etag, { limits: { per_pull_request: 0 } }],
    ]);
    await waitFor(() => expect(field("settings.limits.perPull")).toHaveValue("0"));
    await userEvent.clear(field("settings.limits.daily"));
    await userEvent.type(field("settings.limits.daily"), "12a");
    await userEvent.tab();
    expect(within(region).getByRole("alert")).toHaveTextContent(tr["settings.limits.notNumber"]);
    expect(field("settings.limits.daily")).toBeInvalid();
    expect(field("settings.limits.weekly")).toBeValid();
    expect(writes(asked)).toHaveLength(3);
  });

  it("says a limit the server could not keep was not kept, and shows what is stored", async () => {
    const { services } = saving({ "PATCH /installations/21/settings": [accountRange] });
    show("/a/21/settings", services);
    const field = within(await card(tr["settings.limits.title"])).getByRole("textbox", { name: tr["settings.limits.daily"] });
    await userEvent.type(field, "999999999{Enter}");
    await waitFor(() => expect(said()).toHaveTextContent(tr["settings.refused.range"]));
  });

  it("shows what is stored in a limit's field after a save that lost to somebody else's, not what was typed", async () => {
    const { services, asked } = saving(
      { "PATCH /installations/21/settings": [accountStale] }, { "GET /installations/21/settings": [account, accountDaily] });
    show("/a/21/settings", services);
    const field = () => within(screen.getByRole("region", { name: tr["settings.limits.title"] })).getByRole("textbox", { name: tr["settings.limits.daily"] });
    await card(tr["settings.limits.title"]);
    await userEvent.type(field(), "70{Enter}");
    await waitFor(() => expect(said()).toHaveTextContent(tr["settings.refused.moved"]));
    expect(sent(asked)).toEqual([["PATCH", "21/settings", account.headers.etag, { limits: { daily: 70 } }]]);
    // somebody else set 50 meanwhile: that is what is stored, and what the field shows
    await waitFor(() => expect(field()).toHaveValue(String(accountDaily.body.limits.daily.value)));
  });

  it("shows the key's last four characters and who stored it when", async () => {
    const { services } = world();
    show("/a/21/settings", services);
    const region = await card(tr["settings.key.title"]);
    const { tail, set_at: at, set_by: by } = keyPresent.body;
    expect(within(region).getByLabelText(say("settings.key.tail", { tail }))).toHaveTextContent(`····${tail}`);
    expect(region).toHaveTextContent(say("settings.key.by", { login: by.login, day: dayWithYear(at.slice(0, 10)) }));
    expect(region).toHaveTextContent(tr["settings.key.new"]);
    expect(region).not.toHaveTextContent(tr["settings.key.absent"]);
    // open while the field is empty: pressing it says what is missing (below)
    expect(within(region).getByRole("button", { name: tr["settings.key.save"] })).toBeEnabled();
  });

  it("says what an empty save is missing beside the field, sends nothing, and stops saying it once a key is typed", async () => {
    const { services, asked } = saving({});
    show("/a/21/settings", services);
    const region = await card(tr["settings.key.title"]);
    const field = within(region).getByLabelText(tr["settings.key.field"]);
    expect(within(region).queryByRole("alert")).toBeNull();
    expect(field).not.toHaveAttribute("aria-invalid");
    await userEvent.type(field, "   ");
    await userEvent.click(within(region).getByRole("button", { name: tr["settings.key.save"] }));
    expect(within(region).getByRole("alert")).toHaveTextContent(tr["settings.key.empty"]);
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveAccessibleDescription(tr["settings.key.empty"]);
    expect(field).toHaveFocus();
    expect(writes(asked)).toEqual([]);
    await userEvent.type(field, "s");
    expect(within(region).queryByRole("alert")).toBeNull();
    expect(field).not.toHaveAttribute("aria-invalid");
    expect(writes(asked)).toEqual([]);
  });

  it("sends a new key once, in that request's body alone, and empties the field before the answer", async () => {
    const typed = `sk-ant-test-${"k".repeat(40)}`;
    const { services, asked } = saving({ "PUT /installations/21/key": [keySaved] }, { "GET /installations/21/key": [keyAbsent] });
    show("/a/21/settings", services);
    const region = await card(tr["settings.key.title"]);
    expect(region).toHaveTextContent(tr["settings.key.absent"]);
    expect(region).toHaveTextContent(tr["settings.key.first.help"]);
    expect(within(region).queryByRole("button", { name: tr["settings.key.remove"] })).toBeNull();
    const field = within(region).getByLabelText(tr["settings.key.field"]);
    expect(field).toHaveAttribute("type", "password");
    expect(field).toHaveAttribute("autocomplete", "off");
    const accountsRead = () => asked.filter((one) => one.path === "/api/v1/installations").length;
    const before = accountsRead();
    await userEvent.type(field, `  ${typed} `);
    await userEvent.click(within(region).getByRole("button", { name: tr["settings.key.save"] }));
    expect(field).toHaveValue("");
    await waitFor(() => expect(said().textContent).toBe(tr["settings.key.saved"]));
    // AND IN THE CARD, where it was pressed: the new key by its last four, and nothing replaced (there was none)
    expect(inCard(region)).toHaveTextContent(say("settings.key.said.saved", { tail: keySaved.body.tail }));
    expect(inCard(region)).not.toHaveTextContent(say("settings.key.said.replaced", { tail: keySaved.body.tail }));
    expect(keySaved.body.released_held_work).toBe(0);
    expect(sent(asked)).toEqual([["PUT", "21/key", keyAbsent.headers.etag, { key: typed }]]);
    expect(region).toHaveTextContent(`····${keySaved.body.tail}`);
    expect(region).toHaveTextContent(tr["settings.key.new"]);
    // the key is nowhere on the page, and in nothing the console asked but the one save
    expect(document.body.innerHTML).not.toContain(typed);
    expect(asked.filter((one) => JSON.stringify(one).includes(typed))).toHaveLength(1);
    // the accounts list says whether an account has a key: it is read again
    await waitFor(() => expect(accountsRead()).toBe(before + 1));
    // the field takes another key: the server can still keep one
    expect(field).toBeEnabled();
  });

  it("says how much held work a new key released", async () => {
    // THE RECORDED SAVE WITH ITS COUNT CHANGED: the recording's account held no work for a key to release
    const released = { ...keySaved, body: { ...keySaved.body, released_held_work: 3 } };
    const { services } = saving({ "PUT /installations/21/key": [released] });
    show("/a/21/settings", services);
    const region = await card(tr["settings.key.title"]);
    await userEvent.type(within(region).getByLabelText(tr["settings.key.field"]), `sk-ant-test-${"w".repeat(40)}{Enter}`);
    await waitFor(() => expect(said()).toHaveTextContent(say("settings.key.saved.released", { n: 3 })));
    expect(inCard(region)).toHaveTextContent(say("settings.key.said.released", { n: 3 }));
    // THE KEY IT REPLACED ENDS THE SAME WAY (the recording's two tails are one), so no "previous key ····b462" is said
    // beside a new key said by the same four
    expect(keySaved.body.tail).toBe(keyPresent.body.tail);
    expect(inCard(region)).not.toHaveTextContent(say("settings.key.said.replaced", { tail: keyPresent.body.tail }));
  });

  it("says in the card which key replaced which, by their last four, and holds the button while Anthropic is asked", async () => {
    // THE RECORDED SAVE WITH ANOTHER TAIL: the recording replaced a key with one that ends the same way
    const replacing = { ...keySaved, body: { ...keySaved.body, tail: "9f3c" } };
    // THE SAVE IS HELD until the test lets it go, as Anthropic's answer takes its time
    let answer: (one: Recorded) => void = () => {};
    const held = new Promise<Recorded>((resolve) => { answer = resolve; });
    const { services } = world({ reply: (one) => (one.method === "PUT" && one.path.endsWith("/installations/21/key") ? held : undefined) });
    show("/a/21/settings", services);
    const region = await card(tr["settings.key.title"]);
    expect(keyPresent.body.tail).not.toBe("9f3c");
    await userEvent.type(within(region).getByLabelText(tr["settings.key.field"]), `sk-ant-test-${"n".repeat(40)}`);
    await userEvent.click(within(region).getByRole("button", { name: tr["settings.key.save"] }));
    const checking = await within(region).findByRole("button", { name: tr["settings.key.checking"] });
    expect(checking).toBeDisabled();
    expect(checking).toHaveAttribute("aria-busy", "true");
    answer(replacing);
    await waitFor(() => expect(inCard(region)).toHaveTextContent(say("settings.key.said.saved", { tail: "9f3c" })));
    expect(inCard(region)).toHaveTextContent(say("settings.key.said.replaced", { tail: keyPresent.body.tail }));
    expect(within(region).getByRole("button", { name: tr["settings.key.save"] })).toBeEnabled();
  });

  it.each([
    ["Anthropic does not take", keyRefused, "settings.refused.key.refused"],
    ["Anthropic could not be asked about", keyUnreachable, "settings.refused.key.unreachable"],
    ["came past the hour's checks for", keyRateLimited, "settings.refused.key.limited"],
    ["has not the shape of", keyShape, "settings.refused.key.shape"],
    ["was sent over a key that moved", keyStale, "settings.refused.moved"],
  ] as const)("says why a key that %s a key was not kept, and leaves none on the screen", async (_why, refusal, words) => {
    const typed = `sk-ant-test-${"r".repeat(40)}`;
    const { services, asked } = saving({ "PUT /installations/21/key": [refusal] });
    show("/a/21/settings", services);
    const region = await card(tr["settings.key.title"]);
    await userEvent.type(within(region).getByLabelText(tr["settings.key.field"]), typed);
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(said()).toHaveTextContent(tr[words]));
    // the refusal is said in the card too, and no key is said saved
    expect(inCard(region)).toHaveTextContent(tr[words]);
    expect(inCard(region)).not.toHaveTextContent(say("settings.key.said.saved", { tail: keyPresent.body.tail }));
    expect(within(region).getByLabelText(tr["settings.key.field"])).toHaveValue("");
    expect(document.body.innerHTML).not.toContain(typed);
    expect(region).toHaveTextContent(`····${keyPresent.body.tail}`);
    // and another can be sent: the field and its button are not left shut
    await userEvent.type(within(region).getByLabelText(tr["settings.key.field"]), `${typed}2`);
    expect(within(region).getByRole("button", { name: tr["settings.key.save"] })).toBeEnabled();
    await userEvent.click(within(region).getByRole("button", { name: tr["settings.key.save"] }));
    await waitFor(() => expect(writes(asked)).toHaveLength(2));
  });

  it("asks once more before removing the key, and removes it over its tag", async () => {
    const { services, asked } = saving({ "DELETE /installations/21/key": [keyRemoved] });
    show("/a/21/settings", services);
    const region = await card(tr["settings.key.title"]);
    await userEvent.click(within(region).getByRole("button", { name: tr["settings.key.remove"] }));
    expect(region).toHaveTextContent(tr["settings.key.remove.ask"]);
    await userEvent.click(within(region).getByRole("button", { name: tr["settings.key.remove.no"] }));
    expect(region).not.toHaveTextContent(tr["settings.key.remove.ask"]);
    expect(writes(asked)).toEqual([]);
    await userEvent.click(within(region).getByRole("button", { name: tr["settings.key.remove"] }));
    await userEvent.click(within(region).getByRole("button", { name: tr["settings.key.remove.yes"] }));
    await waitFor(() => expect(said()).toHaveTextContent(tr["settings.key.removed"]));
    expect(inCard(region)).toHaveTextContent(tr["settings.key.said.removed"]);
    expect(sent(asked)).toEqual([["DELETE", "21/key", keyPresent.headers.etag, undefined]]);
    expect(region).toHaveTextContent(tr["settings.key.absent"]);
    expect(region).not.toHaveTextContent(`····${keyPresent.body.tail}`);
  });

  it("takes no key on a server that cannot keep one, and says so", async () => {
    const { services } = saving({}, { "GET /installations/21/key": [keyNoVault] });
    show("/a/21/settings", services);
    const region = await card(tr["settings.key.title"]);
    expect(keyNoVault.body.vault_ready).toBe(false);
    expect(region).toHaveTextContent(tr["settings.refused.key.vault"]);
    expect(within(region).getByLabelText(tr["settings.key.field"])).toBeDisabled();
    expect(within(region).getByRole("button", { name: tr["settings.key.save"] })).toBeDisabled();
  });

  it("shows a member the same settings with nothing to press", async () => {
    const { services, asked } = world();
    show("/a/22/settings", services);
    expect(await screen.findByText(say("settings.sub.member", { login: "beta" }))).toBeInTheDocument();
    const [site] = repositoriesMember.body.items.map((item) => item.repository.full_name) as [string];
    expect(await reviewSwitch(site)).toBeChecked();
    expect(screen.getAllByRole("switch").length).toBeGreaterThan(1);
    expect(screen.getAllByRole("switch").every((one) => (one as HTMLButtonElement).disabled)).toBe(true);
    expect(screen.getAllByRole("combobox").every((one) => (one as HTMLSelectElement).disabled)).toBe(true);
    expect(screen.getAllByRole("textbox").every((one) => (one as HTMLInputElement).disabled)).toBe(true);
    expect(screen.queryByRole("combobox", { name: say("settings.repos.skip.label", { repo: site }) })).toBeNull();
    expect(((await reviewSwitch(site)).closest("li") as HTMLElement).querySelector(".repo-set-skip"))
      .toHaveTextContent(`${tr["settings.repos.skip"]}${tr["settings.repos.skip.none"]}`);
    expect(screen.queryByLabelText(tr["settings.repos.every"])).toBeNull();
    expect(screen.queryByRole("link", { name: tr["settings.repos.add"] })).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    // the key: that one is stored and its last four characters, and not who stored it or when
    const region = await card(tr["settings.key.title"]);
    expect(region).toHaveTextContent(`····${keyMember.body.tail}`);
    expect(keyMember.body.set_by).toBeNull();
    expect(region).not.toHaveTextContent("kaydetti");
    expect(within(region).queryByLabelText(tr["settings.key.field"])).toBeNull();
    expect(within(region).queryByRole("button", { name: tr["settings.key.remove"] })).toBeNull();
    expect(writes(asked)).toEqual([]);
  });

  it("says in its place that one read failed, and still draws the others", async () => {
    let fails = true;
    const { services } = world({
      reply: (one) => (fails && one.path.endsWith("/21/key")
        ? new Response("{}", { status: 500, headers: { "content-type": "application/json" } }) : undefined),
    });
    show("/a/21/settings", services);
    expect(await reviewSwitch(API)).toBeChecked();
    expect(await screen.findByRole("alert")).toHaveTextContent(tr["load.failed"]);
    expect(screen.queryByRole("region", { name: tr["settings.key.title"] })).toBeNull();
    fails = false;
    await userEvent.click(screen.getByRole("button", { name: tr["load.retry"] }));
    expect(await card(tr["settings.key.title"])).toHaveTextContent(`····${keyPresent.body.tail}`);
  });

  it("says an owner's settings save was refused when GitHub says they own the account no longer", async () => {
    const { services } = saving({ "PATCH /installations/21/settings": [accountForbidden] });
    show("/a/21/settings", services);
    await userEvent.click(await screen.findByRole("switch", { name: tr["settings.review.notes"] }));
    await waitFor(() => expect(said()).toHaveTextContent(tr["settings.refused.forbidden"]));
    expect(screen.getByRole("switch", { name: tr["settings.review.notes"] })).toBeChecked();
  });
});

describe("the words for a save that was refused", () => {
  const recorded = (one: Recorded) => problemOf(answer(one));

  it("words each refusal the server recorded by the code it named", async () => {
    const said = async (one: Recorded) => refusalOf(await recorded(one));
    expect(await said(stale)).toBe(tr["settings.refused.moved"]);
    expect(await said(forbidden)).toBe(tr["settings.refused.forbidden"]);
    expect(await said(githubDown)).toBe(tr["settings.refused.github"]);
    expect(await said(badBranch)).toBe(tr["settings.refused.branch"]);
    expect(await said(accountRange)).toBe(tr["settings.refused.range"]);
    expect(await said(notOffered)).toBe(tr["settings.refused.offered"]);
    expect(await said(keyShape)).toBe(tr["settings.refused.key.shape"]);
    expect(await said(keyRefused)).toBe(tr["settings.refused.key.refused"]);
    expect(await said(keyUnreachable)).toBe(tr["settings.refused.key.unreachable"]);
    expect(await said(keyVaultUnavailable)).toBe(tr["settings.refused.key.vault"]);
    expect(await said(keyRateLimited)).toBe(tr["settings.refused.key.limited"]);
    // every sentence above is its own: a refusal is never worded as another
    const all = [stale, forbidden, githubDown, badBranch, accountRange, notOffered, keyShape, keyRefused, keyUnreachable, keyVaultUnavailable,
                 keyRateLimited];
    expect(new Set(await Promise.all(all.map(said))).size).toBe(all.length);
    // two codes share a sentence with another: a key of no characters is no key's shape, and a member is refused a key as anything else
    expect(await said(keyEmpty)).toBe(tr["settings.refused.key.shape"]);
    expect(await said(keyForbidden)).toBe(tr["settings.refused.forbidden"]);
  });

  it("words the refusals no recording holds by their codes, and anything else as a save that was not kept", () => {
    // CODES THE SERVER'S CONTRACT NAMES AND NO TEST WORLD PRODUCES ON DEMAND: a repository the App lost, a key write that met another
    expect(refusalOf(new ApiProblem(404, "not_found"))).toBe(tr["settings.refused.gone"]);
    expect(refusalOf(new ApiProblem(409, "key_busy"))).toBe(tr["settings.refused.key.busy"]);
    expect(refusalOf(new ApiProblem(400, "validation_failed"))).toBe(tr["settings.refused.any"]);
    expect(refusalOf(new ApiProblem(400, "validation_failed", { extra: { fields: "not a list" } }))).toBe(tr["settings.refused.any"]);
    expect(refusalOf(new ApiProblem(500, "internal_error", { detail: "never shown" }))).toBe(tr["settings.refused.any"]);
    expect(refusalOf(new Error("anything"))).toBe(tr["settings.refused.any"]);
    expect(refusalOf(new Unreachable())).toBe(tr["settings.refused.unreachable"]);
  });
});

describe("what a settings field reads", () => {
  it("reads branch names split on commas and blanks, each once in the order typed", () => {
    expect(namesOf(" main,staging  release/* main\tdevelop,")).toEqual(["main", "staging", "release/*", "develop"]);
    expect(namesOf(" , ")).toEqual([]);
    expect(withBranches(["a", "b"], ["b", "c", "a", "d"])).toEqual(["a", "b", "c", "d"]);
  });

  it("reads a limit as a whole number, an empty field as the default, and anything else as nothing to send", () => {
    expect([limitOf("50"), limitOf(" 0 "), limitOf(""), limitOf("   ")]).toEqual([50, 0, null, null]);
    expect([limitOf("12a"), limitOf("-1"), limitOf("1.5"), limitOf("1e3"), limitOf("1234567890")])
      .toEqual([undefined, undefined, undefined, undefined, undefined]);
  });

  it("names a language by its own name, and one it does not know by its code", () => {
    expect([languageName("tr"), languageName("en"), languageName("xx"), languageName("constructor")])
      .toEqual(["Türkçe", "English", "xx", "constructor"]);
  });

  it("writes a day with its year", () => {
    expect(dayWithYear("2026-12-09")).toBe("9 Ara 2026");
    expect(dayWithYear("nonsense")).toBe("nonsense");
  });
});
