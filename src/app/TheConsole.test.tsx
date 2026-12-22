import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Api } from "../api/client";
import { ask } from "../ask/asks";
import { de } from "../i18n/de";
import { en } from "../i18n/en";
import { LANGUAGE_KEY, LANGUAGE_NAMES, LANGUAGES, setLanguage } from "../i18n/language";
import { tr } from "../i18n/tr";
import { WELCOME_MARK } from "../pages/HomePage";
import { askCodeScan } from "../security/writes";
import { ACME, BASE, BETA, NO_ACCOUNT, show, world } from "../test/console";
import installations from "../test/fixtures/installations.json";
import me from "../test/fixtures/me.json";
import type { Recorded } from "../test/server";
import { siteOf } from "./AccountMenu";

type Words = Record<keyof typeof tr, string>;
/** The chip at the foot of the side menu, as `words` says it. */
const chip = (words: Words = tr) =>
  screen.findByRole("button", { name: words["menu.chip"].replace("{account}", ACME!.login).replace("{login}", me.body.login) });
const languageChoice = (words: Words = tr) => screen.getByRole("combobox", { name: words["menu.language"] });
const accountsAs = (items: unknown[]): Recorded => ({ ...installations, body: { ...installations.body, items } });

describe("the console in the reader's language", () => {
  it("offers the six languages, each by its own name, and is drawn again in the one chosen", async () => {
    const { services, choices } = world();
    show("/a/21/home", services);
    await userEvent.click(await chip());
    expect(within(languageChoice()).getAllByRole("option").map((one) => one.textContent)).toEqual(LANGUAGES.map((one) => LANGUAGE_NAMES[one]));
    expect(languageChoice()).toHaveValue("tr");
    expect(screen.getByRole("link", { name: tr["nav.reviews"] })).toBeInTheDocument();

    await userEvent.selectOptions(languageChoice(), "en");
    // THE WHOLE SCREEN, NOT THE MENU ALONE: the side menu's rows and the page's own heading are English now
    expect(await screen.findByRole("link", { name: en["nav.reviews"] })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: en["home.title"] })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: tr["nav.reviews"] })).toBeNull();
    expect(en["nav.reviews"]).not.toBe(tr["nav.reviews"]);
    // and it is kept for the next visit, and said on the document
    expect(choices.getItem(LANGUAGE_KEY)).toBe("en");
    expect(document.documentElement.lang).toBe("en");
  });

  it("keeps the address and what was already read when the language changes", async () => {
    const { services, asked } = world();
    show("/a/21/reviews", services);
    await userEvent.click(await chip());
    const before = asked.filter((one) => one.path.endsWith("/installations")).length;
    await userEvent.selectOptions(languageChoice(), "de");
    expect(await screen.findByRole("heading", { name: de["reviews.title"] })).toBeInTheDocument();
    expect(asked.filter((one) => one.path.endsWith("/installations")).length).toBe(before);
  });

  it("points at the site's pages in the page's language: English at the site's root, the others under their code", async () => {
    expect(siteOf("en")).toEqual({ home: "/", help: "/help", privacy: "/privacy", terms: "/terms" });
    expect(siteOf("de")).toEqual({ home: "/de/", help: "/de/help", privacy: "/de/privacy", terms: "/de/terms" });
    const { services } = world();
    show("/a/21/home", services);
    await userEvent.click(await chip());
    await userEvent.selectOptions(languageChoice(), "en");
    await userEvent.click(await chip(en));
    expect(screen.getByRole("link", { name: `${en["menu.help"]} ${en["menu.newTab"]}` })).toHaveAttribute("href", "/help");
    await userEvent.selectOptions(languageChoice(en), "de");
    await userEvent.click(await chip(de));
    expect(screen.getByRole("link", { name: `${de["menu.privacy"]} ${de["menu.newTab"]}` })).toHaveAttribute("href", "/de/privacy");
    // the choice shows the language the page speaks now
    expect(languageChoice(de)).toHaveValue("de");
  });

  it("asks for an answer and for a scan's texts in the language the page speaks", async () => {
    const sent: unknown[] = [];
    const api = { send: (_method: string, _path: string, options?: { body?: unknown }) => { sent.push(options?.body); return Promise.resolve({}); } } as unknown as Api;
    setLanguage("de");
    await ask(api, 21, { repositoryId: 9, text: "Wo wird das gelesen?" });
    await askCodeScan(api, 21, 9);
    setLanguage("it");
    await askCodeScan(api, 21, 9);
    expect(sent).toEqual([{ repository_id: 9, text: "Wo wird das gelesen?", lang: "de" }, { lang: "de" }, { lang: "it" }]);
  });
});

describe("where an install lands", () => {
  const home = () => screen.findByRole("heading", { name: tr["home.title"] });
  const landing = `/a/${ACME!.installation_id}/home?${WELCOME_MARK}=1`;
  /** The person's two accounts, the first of them storing a key or not. */
  const keyed = (account: object, key: boolean) => world({
    reply: (asked) => (asked.path === `${BASE}/installations` ? accountsAs([{ ...account, key_present: key }, BETA]) : undefined),
  });
  const without = (account: object) => keyed(account, false);

  it("takes whoever manages an account that stores no key to the key's card", async () => {
    const brought: string[] = [];
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) { brought.push(this.id); });
    try {
      show(landing, without(ACME!).services);
      expect(await screen.findByRole("heading", { name: tr["settings.title"] })).toBeInTheDocument();
      expect(await screen.findByRole("region", { name: tr["settings.key.title"] })).toBeInTheDocument();
      expect(screen.queryByRole("heading", { name: tr["home.title"] })).toBeNull();
      // TO THE CARD, not the top of the screen
      await waitFor(() => expect(brought).toContain("key"));
    } finally {
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    }
  });

  it("leaves whoever manages an account that stores a key on its home", async () => {
    expect(ACME!.role).toBe("owner");
    show(landing, keyed(ACME!, true).services);
    expect(await home()).toBeInTheDocument();
  });

  it("leaves a member of an account without a key on its home", async () => {
    expect(BETA!.role).toBe("member");
    const beta = world({
      reply: (asked) => (asked.path === `${BASE}/installations` ? accountsAs([ACME, { ...BETA, key_present: false }]) : undefined),
    });
    show(`/a/${BETA!.installation_id}/home?${WELCOME_MARK}=1`, beta.services);
    expect(await home()).toBeInTheDocument();
  });

  it("leaves a visit that carries no mark, or another mark, on the home", async () => {
    show(`/a/${ACME!.installation_id}/home?${WELCOME_MARK}=yes`, without(ACME!).services);
    expect(await home()).toBeInTheDocument();
  });
});

describe("an address that names a card of the settings", () => {
  afterEach(() => {
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });

  it("is brought to that card once the card is drawn, and to nothing where it names none", async () => {
    const brought: string[] = [];
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) { brought.push(this.id); });
    show("/a/21/settings#key", world().services);
    expect(await screen.findByRole("region", { name: tr["settings.key.title"] })).toBeInTheDocument();
    await waitFor(() => expect(brought).toContain("key"));
    expect(new Set(brought)).toEqual(new Set(["key"]));
  });

  it("stays where it is for an address that names no card", async () => {
    const brought: string[] = [];
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) { brought.push(this.id); });
    show("/a/21/settings", world().services);
    expect(await screen.findByRole("region", { name: tr["settings.key.title"] })).toBeInTheDocument();
    show("/a/21/settings#nothing-here", world().services);
    expect(brought).toEqual([]);
  });
});

describe("the install link of a visit that arrived by a counted channel", () => {
  const PLAIN = installations.body.install_url;
  const CARRIED = `${PLAIN}?state=ch.google.seal`;
  const link = () => screen.findByRole("link", { name: tr["accounts.install"] });
  /** Nobody's accounts, and the carrying address for the one question that hands the channel and its seal back. */
  const none = (carried: Recorded | undefined) => world({
    reply: (asked) => {
      if (asked.path === `${BASE}/installations?ref=google&rs=seal`) return carried;
      return asked.path === `${BASE}/installations` ? NO_ACCOUNT : undefined;
    },
  });
  const carrying: Recorded = { ...NO_ACCOUNT, body: { ...(NO_ACCOUNT.body as object), install_url: CARRIED } };

  it("is the address the server answers for the channel and its seal, handed back as they came", async () => {
    const { services, asked } = none(carrying);
    show("/?ref=google&rs=seal", services);
    expect(await link()).toHaveAttribute("href", CARRIED);
    expect(asked.map((one) => one.path)).toContain(`${BASE}/installations?ref=google&rs=seal`);
    expect(CARRIED).not.toBe(PLAIN);
  });

  it("offers no link to press while the carrying address is still being read", async () => {
    const { services } = none(carrying);
    let release = () => {};
    const held = new Promise<void>((done) => { release = done; });
    const get: typeof services.api.get = (path, options) => (options?.query?.ref !== undefined
      ? held.then(() => services.api.get(path, options)) : services.api.get(path, options));
    show("/?ref=google&rs=seal", { ...services, api: { ...services.api, get } });
    // the accounts are read, and the page waits for the link that counts
    await waitFor(() => expect(screen.getByRole("status")).toBeInTheDocument());
    await new Promise((done) => setTimeout(done, 30));
    expect(screen.queryByRole("link", { name: tr["accounts.install"] })).toBeNull();
    release();
    expect(await link()).toHaveAttribute("href", CARRIED);
  });

  it("is the plain address for a visit that carries no channel, or half of one, and nothing more is asked", async () => {
    for (const address of ["/", "/?ref=google", "/?rs=seal", "/?ref=&rs=seal"]) {
      const { services, asked } = none(carrying);
      const drawn = show(address, services);
      expect(await link()).toHaveAttribute("href", PLAIN);
      expect(asked.filter((one) => one.path.includes("ref=") && one.path.includes("/installations?"))).toEqual([]);
      drawn.unmount();
    }
  });

  it("is the plain address where the carrying one could not be read", async () => {
    const { services } = none({ status: 503, headers: {}, body: { title: "Service Unavailable", status: 503, code: "unavailable" } });
    show("/?ref=google&rs=seal", services);
    expect(await link()).toHaveAttribute("href", PLAIN);
  });
});
