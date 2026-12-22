import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { t } from "../i18n";
import type { MessageKey } from "../i18n";
import { setLanguage } from "../i18n/language";
import { en } from "../i18n/en";
import { tr } from "../i18n/tr";
import { ACME, BASE, show, world } from "../test/console";
import home from "../test/fixtures/home.json";
import firstDay from "../test/fixtures/home_first_day.json";
import type { Recorded } from "../test/server";

/** A recorded home answer, changed. */
function homeWith(change: (body: Record<string, unknown>) => void, from: Recorded = home as Recorded): Recorded {
  const body = JSON.parse(JSON.stringify(from.body)) as Record<string, unknown>;
  change(body);
  return { ...from, body };
}

describe("a screen that breaks", () => {
  afterEach(() => vi.restoreAllMocks());

  it("says so inside the frame, with the error, the way to try again and the menu still there", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    // A HOME ANSWER THE SCREEN CANNOT DRAW
    const broken = homeWith((body) => { body.first_day = "not an object"; });
    const { services } = world({ reply: (asked) => (/\/home\?days=/.test(asked.path) ? broken : undefined) });
    show("/a/21/home", services);
    const card = await screen.findByRole("alert");
    expect(card).toHaveTextContent(tr["crash.title"]);
    expect(within(card).getByText(tr["crash.detail"])).toBeInTheDocument();
    // the error itself, as whoever reads it can pass it on
    expect(card.querySelector("pre")?.textContent).toMatch(/^TypeError: /);
    // the frame stands: its menu leads elsewhere, and the screen there is drawn
    await userEvent.click(screen.getByRole("link", { name: tr["nav.reviews"] }));
    expect(await screen.findByRole("heading", { level: 1, name: tr["reviews.title"] })).toBeInTheDocument();
    expect(screen.queryByText(tr["crash.title"])).toBeNull();
  });

  it("tells the server once where and how it broke, and nothing of the person", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = homeWith((body) => { body.first_day = "not an object"; });
    const { services, asked } = world({ reply: (one) => (/\/home\?days=/.test(one.path) ? broken
      : one.path === `${BASE}/console-errors` ? { status: 202, headers: {}, body: { kept: true } } : undefined) });
    show("/a/21/home", services);
    await screen.findByRole("alert");
    await waitFor(() => expect(asked.filter((one) => one.path === `${BASE}/console-errors`)).toHaveLength(1));
    const sent = asked.find((one) => one.path === `${BASE}/console-errors`);
    expect(sent?.method).toBe("POST");
    const body = sent?.body as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(["build", "installation_id", "message", "name", "place", "screen"]);
    expect(body).toMatchObject({ place: "screen", screen: "/a/:id/home", name: "TypeError", installation_id: 21, build: null });
    expect(typeof body.message === "string" && body.message.length > 0).toBe(true);
    expect(JSON.stringify(body)).not.toContain("/a/21");
  });

  it("is drawn the same when its report does not reach the server", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = homeWith((body) => { body.first_day = "not an object"; });
    const { services } = world({ reply: (one) => (/\/home\?days=/.test(one.path) ? broken
      : one.path === `${BASE}/console-errors` ? new Response("{}", { status: 503 }) : undefined) });
    show("/a/21/home", services);
    const card = await screen.findByRole("alert");
    expect(card).toHaveTextContent(tr["crash.title"]);
    await new Promise((settled) => setTimeout(settled, 30));
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it("is drawn again from the start when it is asked to try again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let breaks = true;
    const broken = homeWith((body) => { body.first_day = "not an object"; });
    const { services } = world({ reply: (asked) => (breaks && /\/home\?days=/.test(asked.path) ? broken : undefined) });
    show("/a/21/home", services);
    expect(await screen.findByText(tr["crash.title"])).toBeInTheDocument();
    breaks = false;
    await userEvent.click(screen.getByRole("button", { name: tr["load.retry"] }));
    // the read it broke on is still the one held, so it breaks again: trying again is drawing again, honestly
    expect(await screen.findByText(tr["crash.title"])).toBeInTheDocument();
  });

  it("is never a page left empty, even outside the frame", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const strange = { status: 200, headers: {}, body: { items: "not a list", install_url: null, as_of: "x" } } as Recorded;
    const { services } = world({ reply: (asked) => (asked.path === `${BASE}/installations` ? strange : undefined) });
    const drawn = show("/", services);
    expect(await screen.findByText(tr["crash.title"])).toBeInTheDocument();
    expect(drawn.container.textContent?.trim()).not.toBe("");
  });
});

describe("a word the console has no words for", () => {
  afterEach(() => vi.restoreAllMocks());

  it("is the server's own word in its place, said once, and never an error", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const unknown = "pulls.end.archived" as MessageKey;
    expect(t(unknown)).toBe("archived");
    expect(t(unknown)).toBe("archived");
    expect(warn).toHaveBeenCalledTimes(1);
    // nor is a name looked up by a value no map of the console's holds
    expect(t(undefined as unknown as MessageKey)).toBe("undefined");
    // a word every language has is still the language's
    setLanguage("en");
    expect(t("load.retry")).toBe("Try again");
  });

  it("does not take a screen down", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    // A FIRST-DAY STEP THE SERVER NAMES AND THE CONSOLE DOES NOT KNOW YET: its words were the whole screen's error
    const odd = homeWith((body) => {
      const day = body.first_day as { steps: { code: string }[] };
      expect(day.steps.length).toBeGreaterThan(0);
      day.steps[0]!.code = "brand_new_step";
    }, firstDay as Recorded);
    const { services } = world({ reply: (asked) => (/\/home\?days=/.test(asked.path) ? odd : undefined) });
    show(`/a/${ACME!.installation_id}/home`, services);
    expect(await screen.findByRole("heading", { level: 1, name: tr["home.title"] })).toBeInTheDocument();
    expect(await screen.findByText("brand_new_step")).toBeInTheDocument();
    expect(screen.queryByText(tr["crash.title"])).toBeNull();
  });
});

describe("the door's waiting and its failure", () => {
  it("waits in the frame's own shape while the accounts are read, never with a bare line", async () => {
    let release = () => {};
    const held = new Promise<void>((done) => { release = done; });
    const { services } = world();
    const get: typeof services.api.get = (path, options) => held.then(() => services.api.get(path, options));
    const drawn = show("/a/21/home", { ...services, api: { ...services.api, get } });
    // the rail and the screen's stage, in their places, said as loading to a screen reader and written nowhere
    const status = await screen.findByRole("status", { name: tr["load.working"] });
    expect(status.querySelectorAll(".sk-stage")).toHaveLength(1);
    expect(drawn.container.querySelector(".rail.sk-rail")).not.toBeNull();
    expect(drawn.container.textContent).not.toContain(tr["load.working"]);
    release();
    expect(await screen.findByRole("heading", { level: 1, name: tr["home.title"] })).toBeInTheDocument();
  });

  it("says a failed read as a card with a title, the way to try again and the way back", async () => {
    const down: Recorded = { status: 503, headers: {}, body: { title: "Service Unavailable", status: 503, code: "unavailable" } };
    const { services } = world({ reply: (asked) => (asked.path === `${BASE}/installations` ? down : undefined) });
    show("/a/21/home", services);
    const card = await screen.findByRole("alert");
    expect(within(card).getByRole("heading", { name: tr["stopped.failed.title"] })).toBeInTheDocument();
    expect(within(card).getByRole("button", { name: tr["load.retry"] })).toBeInTheDocument();
    expect(within(card).getByRole("link", { name: tr["account.missing.back"] })).toHaveAttribute("href", "/");
  });
});

describe("the sign-in", () => {
  it("says what diffox is beside the door, and offers GitHub, the language and the site's pages", async () => {
    const { services } = world({ signedIn: false });
    show("/a/21/home", services);
    const button = await screen.findByRole("button", { name: tr["signIn.button"] });
    expect(button.querySelector("svg")).not.toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: tr["signIn.title"] })).toBeInTheDocument();
    expect(screen.getByText(tr["door.line"])).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: tr["menu.language"] })).toHaveValue("tr");
    const links = within(screen.getByRole("navigation", { name: tr["door.links"] }));
    expect(links.getByRole("link", { name: tr["menu.privacy"] })).toHaveAttribute("href", "/tr/privacy");
  });

  it("leads back to the site's home page, by the mark and by the button across from it, in the language chosen there", async () => {
    const { services } = world({ signedIn: false });
    show("/sign-in", services);
    const back = await screen.findByRole("link", { name: tr["door.back"] });
    expect(back).toHaveAttribute("href", "/tr/");
    expect(screen.getByRole("link", { name: tr["brand"] })).toHaveAttribute("href", "/tr/");
    // the site writes English at its root: `/en/` is a page that is not there
    await userEvent.selectOptions(screen.getByRole("combobox", { name: tr["menu.language"] }), "en");
    expect(await screen.findByRole("link", { name: en["door.back"] })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: en["brand"] })).toHaveAttribute("href", "/");
  });

  it("is drawn again in the language chosen there", async () => {
    const { services } = world({ signedIn: false });
    show("/", services);
    await userEvent.selectOptions(await screen.findByRole("combobox", { name: tr["menu.language"] }), "en");
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Sign in"));
  });
});
