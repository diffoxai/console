import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { UNREACHABLE_RETRIES } from "../api/queries";
import { SESSION_KEY } from "../auth/session";
import { begin, PENDING_KEY } from "../auth/signIn";
import { tr } from "../i18n/tr";
import { ACME, BACK, BASE, BETA, NO_ACCOUNT, ONE_ACCOUNT, show, world } from "../test/console";
import installations from "../test/fixtures/installations.json";
import me from "../test/fixtures/me.json";
import byCode from "../test/fixtures/token_by_code.json";
import { tokensOf } from "../test/server";
import themeScript from "../../public/theme.js?raw";
import { SYSTEM_DARK, THEME_KEY } from "./theme";

const home = () => screen.findByRole("heading", { name: tr["home.title"] });
const signedInAs = tr["menu.signedInAs"].replace("{login}", me.body.login);
/** The chip at the foot of the side menu: the account, who is signed in, and what it is. */
const chip = (account: string) =>
  screen.findByRole("button", { name: tr["menu.chip"].replace("{account}", account).replace("{login}", me.body.login) });
const stampOf = () => document.documentElement.dataset.theme;
const themeButton = (which: "light" | "dark" | "system") => screen.getByRole("button", { name: tr[`theme.${which}`] });

describe("the console", () => {
  it("sends somebody who is not signed in to the door, and from there to the server's sign-in", async () => {
    const { services, leave, tab, asked } = world({ signedIn: false });
    show("/a/21/home", services);
    await userEvent.click(await screen.findByRole("button", { name: tr["signIn.button"] }));
    await waitFor(() => expect(leave).toHaveBeenCalledTimes(1));
    const url = leave.mock.calls[0]?.[0] ?? "";
    expect(url.startsWith(`${BASE}/auth/authorize?`)).toBe(true);
    expect(new URLSearchParams(url.split("?")[1]).get("redirect_uri")).toBe(BACK);
    expect(JSON.parse(tab.getItem(PENDING_KEY) ?? "null")).toMatchObject({ returnTo: "/a/21/home" });
    // the door asks what this server is, as anybody may, and nothing that takes a person
    expect(asked.map((one) => [one.path, one.authorization])).toEqual([[`${BASE}/meta`, null]]);
  });

  it("trades the code once on the way back, and opens the page the person asked for", async () => {
    const { services, asked, tab } = world({ signedIn: false });
    const url = await begin(tab, { authorizeUrl: `${BASE}/auth/authorize`, redirectUri: BACK, returnTo: "/a/22/home" });
    const state = new URLSearchParams(url.split("?")[1]).get("state");
    show(`/signed-in?code=one-time&state=${state}`, services, true);
    expect(await chip(BETA!.login)).toBeInTheDocument();
    expect(await home()).toBeInTheDocument();
    // the page is mounted twice here, as a development build mounts it: the code is still presented once
    expect(asked.filter((one) => one.path === `${BASE}/auth/token`)).toHaveLength(1);
  });

  it("says why at the door when a sign-in ended without one", async () => {
    const { services } = world({ signedIn: false });
    show("/signed-in?error=access_denied&state=no-sign-in-was-started-0123", services);
    expect(await screen.findByRole("alert")).toHaveTextContent(tr["signIn.reason.not_started"]);
    expect(screen.getByRole("button", { name: tr["signIn.button"] })).toBeEnabled();
  });

  it("draws the door for any reason the address names, one it does not know included", async () => {
    for (const reason of ["constructor", "__proto__", "toString", "nonsense"]) {
      const { services } = world({ signedIn: false });
      show(`/sign-in?reason=${reason}`, services);
      expect(await screen.findByRole("button", { name: tr["signIn.button"] }), reason).toBeEnabled();
      expect(screen.queryByRole("alert"), reason).not.toBeInTheDocument();
      cleanup();
    }
    const { services } = world({ signedIn: false });
    show("/sign-in?reason=declined", services);
    expect(await screen.findByRole("alert")).toHaveTextContent(tr["signIn.reason.declined"]);
  });

  it("hands the button back and says so when a sign-in cannot be started", async () => {
    const { services, leave } = world({ signedIn: false });
    services.tab = { ...services.tab, setItem: () => { throw new DOMException("full", "QuotaExceededError"); } };
    show("/sign-in", services);
    const button = await screen.findByRole("button", { name: tr["signIn.button"] });
    await userEvent.click(button);
    expect(await screen.findByRole("alert")).toHaveTextContent(tr["signIn.reason.unavailable"]);
    expect(button).toBeEnabled();
    expect(leave).not.toHaveBeenCalled();
  });

  it("lists the accounts with the person's role in each", async () => {
    const { services } = world();
    show("/", services);
    const acme = await screen.findByRole("link", { name: tr["accounts.open"].replace("{login}", ACME!.login) });
    expect(acme).toHaveTextContent(tr["role.owner"]);
    expect(acme).toHaveAttribute("href", "/a/21/home");
    expect(screen.getByRole("link", { name: tr["accounts.open"].replace("{login}", BETA!.login) }))
      .toHaveTextContent(tr["role.member"]);
  });

  it("says on each account's row what kind of account it is, how much it was reviewed, and a state that is not 'it reviews'", async () => {
    // A PERSONAL ACCOUNT WAITING FOR ITS APPROVAL, with no review lately, beside the two the recording reads
    const waiting = { ...ACME!, installation_id: 23, login: "solo", type: "User", state: "pending",
      recent_reviews: { count: 0, days: 30 } };
    const three = { ...installations, body: { ...installations.body, items: [ACME, BETA, waiting] } };
    const { services } = world({ reply: (asked) => (asked.path === `${BASE}/installations` ? three : undefined) });
    show("/", services);
    expect(await screen.findByRole("heading", { name: tr["accounts.title"] })).toBeInTheDocument();
    const row = (login: string) => screen.getByRole("link", { name: tr["accounts.open"].replace("{login}", login) });
    expect(row(ACME!.login)).toHaveTextContent(tr["accounts.kind.org"]);
    expect(row(ACME!.login)).toHaveTextContent(
      tr["recent.total"].replace("{days}", String(ACME!.recent_reviews.days)).replace("{n}", String(ACME!.recent_reviews.count)));
    expect(row(ACME!.login).querySelector(".account-state")).toBeNull();
    expect(row("solo")).toHaveTextContent(tr["accounts.kind.user"]);
    expect(row("solo").querySelector(".account-state")).toHaveTextContent(tr["accounts.state.pending"]);
    // no "0 reviews" on a quiet account
    expect(row("solo")).not.toHaveTextContent(tr["recent.total"].replace("{days}", "30").replace("{n}", "0"));
    // and the way to install diffox on one more account, at GitHub
    expect(screen.getByRole("link", { name: tr["accounts.another"] })).toHaveAttribute("href", installations.body.install_url);
  });

  it("takes somebody with one account straight to it, and says who is signed in", async () => {
    const one = world({ reply: (asked) => (asked.path === `${BASE}/installations` ? ONE_ACCOUNT : undefined) });
    show("/", one.services);
    expect(await chip(ACME!.login)).toHaveTextContent(me.body.login);
    expect(await home()).toBeInTheDocument();
  });

  it("offers the install to somebody who reads no account", async () => {
    const none = world({ reply: (asked) => (asked.path === `${BASE}/installations` ? NO_ACCOUNT : undefined) });
    show("/", none.services);
    expect(await screen.findByText(tr["accounts.none"])).toBeInTheDocument();
    expect(screen.getByRole("link", { name: tr["accounts.install"] }))
      .toHaveAttribute("href", installations.body.install_url);
  });

  it("offers no install link that leads anywhere but GitHub", async () => {
    const elsewhere = { ...NO_ACCOUNT, body: { ...(NO_ACCOUNT.body as object), install_url: "javascript:alert(1)" } };
    const none = world({ reply: (asked) => (asked.path === `${BASE}/installations` ? elsewhere : undefined) });
    show("/", none.services);
    expect(await screen.findByText(tr["accounts.none"])).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: tr["accounts.install"] })).toBeNull();
    // and no dead words where the link would be
    expect(screen.queryByText(tr["accounts.install"])).toBeNull();
  });

  it("moves between accounts from the chip at the foot of the menu, and closes the menu behind it", async () => {
    const { services } = world();
    show("/a/21", services);
    expect(await home()).toBeInTheDocument();
    expect(screen.getByRole("link", { name: tr["nav.home"] })).toHaveClass("active");
    await userEvent.click(await chip(ACME!.login));
    const menu = within(screen.getByRole("group", { name: tr["menu.label"] }));
    expect(menu.getByRole("link", { name: `${ACME!.login}, ${tr["role.owner"]}` })).toHaveAttribute("aria-current", "true");
    const beta = menu.getByRole("link", { name: `${BETA!.login}, ${tr["role.member"]}` });
    expect(beta).not.toHaveAttribute("aria-current");
    await userEvent.click(beta);
    expect(await chip(BETA!.login)).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("group", { name: tr["menu.label"] })).not.toBeInTheDocument();
  });

  it("says an account the person does not read is not there", async () => {
    const { services } = world();
    show("/a/999/home", services);
    expect(await screen.findByRole("heading", { name: tr["account.missing.title"] })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: tr["account.missing.back"] })).toHaveAttribute("href", "/");
  });

  it("says the server could not be reached, after trying again by itself, and reads once it is back", async () => {
    let down = true;
    const { services, asked } = world({
      reply: (one) => {
        if (one.path === `${BASE}/installations` && down) throw new TypeError("Failed to fetch");
        return undefined;
      },
    });
    show("/", services);
    expect(await screen.findByRole("alert")).toHaveTextContent(tr["load.unreachable"]);
    expect(asked.filter((one) => one.path === `${BASE}/installations`)).toHaveLength(1 + UNREACHABLE_RETRIES);
    expect(screen.queryByText(tr["accounts.none"])).not.toBeInTheDocument();
    down = false;
    await userEvent.click(screen.getByRole("button", { name: tr["load.retry"] }));
    expect(await screen.findByRole("heading", { name: tr["accounts.title"] })).toBeInTheDocument();
  });

  it("does not ask again for an answer that said no", async () => {
    const refused = new Response(JSON.stringify({ code: "github_unavailable", status: 503 }),
                                 { status: 503, headers: { "content-type": "application/problem+json" } });
    const { services, asked } = world({
      reply: (one) => (one.path === `${BASE}/installations` ? refused.clone() : undefined),
    });
    show("/", services);
    expect(await screen.findByRole("alert")).toHaveTextContent(tr["load.failed"]);
    expect(asked.filter((one) => one.path === `${BASE}/installations`)).toHaveLength(1);
  });

  it("signs out: the server is told with the token in hand, the browser forgets, and the door is shown", async () => {
    const { services, asked, browser, clock } = world();
    show("/a/21/home", services);
    await userEvent.click(await chip(ACME!.login));
    const out = screen.getByRole("button", { name: tr["frame.signOut"] });
    expect(out).toHaveAccessibleDescription(signedInAs);
    // the access token has run out by now: a sign-out presents it all the same, and asks for no new one
    clock.at += byCode.body.expires_in * 1000 + 1;
    await userEvent.click(out);
    expect(await screen.findByRole("button", { name: tr["signIn.button"] })).toBeInTheDocument();
    expect(asked.find((one) => one.path === `${BASE}/auth/revoke`)).toMatchObject({
      method: "POST", authorization: `Bearer ${byCode.body.access_token}`,
    });
    expect(asked.filter((one) => one.path === `${BASE}/auth/token`)).toEqual([]);
    expect(browser.getItem(SESSION_KEY)).toBeNull();
  });

  it("drops what was read when the sign-in ends, so the next person in the tab reads their own", async () => {
    const { services, asked, session } = world();
    show("/", services);
    await screen.findByRole("heading", { name: tr["accounts.title"] });
    session.clear();
    await screen.findByRole("button", { name: tr["signIn.button"] });
    session.adopt(tokensOf(byCode));
    await screen.findByRole("heading", { name: tr["accounts.title"] });
    expect(asked.filter((one) => one.path === `${BASE}/installations`)).toHaveLength(2);
  });

  it("says a page that is not there is not there", async () => {
    const { services } = world();
    show("/nowhere", services);
    expect(await screen.findByRole("heading", { name: tr["notFound.title"] })).toBeInTheDocument();
  });
});

describe("the frame", () => {
  it("closes the chip's menu on Escape, with the focus back on the chip, and on a press anywhere else", async () => {
    const { services } = world();
    show("/a/21/home", services);
    const button = await chip(ACME!.login);
    await userEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(themeButton("dark"));
    // a press inside the menu leaves it open
    expect(screen.getByRole("group", { name: tr["menu.label"] })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("group", { name: tr["menu.label"] })).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    await userEvent.click(button);
    await userEvent.click(await home());
    expect(screen.queryByRole("group", { name: tr["menu.label"] })).not.toBeInTheDocument();
    // and the chip itself closes what it opened
    await userEvent.click(button);
    await userEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "false");
  });

  it("draws the theme a person chooses, and keeps the choice: dark is stamped and stored, light takes both away", async () => {
    const { services, choices } = world();
    show("/a/21/home", services);
    await userEvent.click(await chip(ACME!.login));
    expect(themeButton("light")).toHaveAttribute("aria-pressed", "true");
    expect(stampOf()).toBeUndefined();
    await userEvent.click(themeButton("dark"));
    expect(stampOf()).toBe("dark");
    expect(choices.getItem(THEME_KEY)).toBe("dark");
    expect(themeButton("dark")).toHaveAttribute("aria-pressed", "true");
    expect(themeButton("light")).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(themeButton("light"));
    expect(stampOf()).toBeUndefined();
    expect(choices.getItem(THEME_KEY)).toBeNull();
  });

  it("follows the system for somebody who chose to, and stops listening once they choose for themselves", async () => {
    const { services, choices, heard, turnSystem } = world();
    show("/a/21/home", services);
    await userEvent.click(await chip(ACME!.login));
    await userEvent.click(themeButton("system"));
    expect(choices.getItem(THEME_KEY)).toBe("system");
    expect(stampOf()).toBeUndefined();
    turnSystem(true);
    expect(stampOf()).toBe("dark");
    turnSystem(false);
    expect(stampOf()).toBeUndefined();
    turnSystem(true);
    await userEvent.click(themeButton("light"));
    expect(stampOf()).toBeUndefined();
    expect(heard.size).toBe(0);
  });

  it("opens on the choice the browser kept, and takes anything else it finds there as light", async () => {
    for (const [kept, systemDark, stamped, pressed] of [
      ["dark", false, "dark", "dark"], ["system", true, "dark", "system"], ["system", false, undefined, "system"],
      ["purple", true, undefined, "light"], [null, true, undefined, "light"],
    ] as const) {
      const { services, choices, turnSystem } = world();
      if (kept !== null) choices.setItem(THEME_KEY, kept);
      turnSystem(systemDark);
      show("/a/21/home", services);
      await userEvent.click(await chip(ACME!.login));
      expect(stampOf(), String(kept)).toBe(stamped);
      expect(themeButton(pressed), String(kept)).toHaveAttribute("aria-pressed", "true");
      cleanup();
      delete document.documentElement.dataset.theme;
    }
  });

  it("stamps the same theme before the first paint, from the same key, in the page's own script", () => {
    const run = (kept: string | null | Error, systemDark: boolean) => {
      const page = { documentElement: { dataset: {} as Record<string, string> } };
      const storage = { getItem: (key: string) => {
        if (kept instanceof Error) throw kept;
        return key === THEME_KEY ? kept : null;
      } };
      const media = (query: string) => ({ matches: query === SYSTEM_DARK && systemDark });
      new Function("localStorage", "matchMedia", "document", themeScript)(storage, media, page);
      return page.documentElement.dataset.theme;
    };
    expect(run("dark", false)).toBe("dark");
    expect(run("system", true)).toBe("dark");
    expect(run("system", false)).toBeUndefined();
    expect(run("light", true)).toBeUndefined();
    expect(run(null, true)).toBeUndefined();
    expect(run(new Error("storage is closed"), true)).toBeUndefined();
  });

  it("points at the site's help and terms in a new tab, and says so", async () => {
    const { services } = world();
    show("/a/21/home", services);
    await userEvent.click(await chip(ACME!.login));
    for (const [words, address] of [[tr["menu.help"], "/tr/help"], [tr["menu.privacy"], "/tr/privacy"], [tr["menu.terms"], "/tr/terms"]] as const) {
      const link = screen.getByRole("link", { name: `${words} ${tr["menu.newTab"]}` });
      expect(link).toHaveAttribute("href", address);
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noreferrer");
    }
    expect(screen.getByRole("link", { name: tr["menu.allAccounts"] })).toHaveAttribute("href", "/");
  });

  it("opens the folded menu from its button on a narrow screen, and folds it again once a screen is chosen", async () => {
    const { services } = world();
    show("/a/21/home", services);
    const toggle = await screen.findByRole("button", { name: tr["frame.railToggle"] });
    const rail = screen.getByRole("complementary", { name: tr["frame.rail"] });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(rail).not.toHaveAttribute("data-open");
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(rail).toHaveAttribute("data-open");
    await userEvent.click(screen.getByRole("link", { name: tr["nav.home"] }));
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(rail).not.toHaveAttribute("data-open");
  });
});
