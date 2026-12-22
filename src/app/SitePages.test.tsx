import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { de } from "../i18n/de";
import { tr } from "../i18n/tr";
import { BASE, show, world } from "../test/console";
import meta from "../test/fixtures/meta.json";
import metaNoSite from "../test/fixtures/meta_no_site.json";
import metaUnnamed from "../test/fixtures/meta_unnamed.json";
import type { Recorded } from "../test/server";

type Answer = Recorded | Response;
/** `GET /meta` answered as `answer`, everything else as the world answers it. */
const asking = (answer: Answer, signedIn = true) =>
  world({ signedIn, reply: (one) => (one.path === `${BASE}/meta` ? answer : undefined) });
const serving = (site_pages: unknown): Recorded => ({ ...meta, body: { ...meta.body, site_pages } });

const back = () => screen.queryByRole("link", { name: tr["door.back"] });
const brand = () => screen.queryByRole("link", { name: tr["brand"] });
const footLinks = () => {
  const nav = screen.queryByRole("navigation", { name: tr["door.links"] });
  return nav === null ? null : within(nav).getAllByRole("link").map((one) => one.getAttribute("href"));
};
const door = () => screen.findByRole("button", { name: tr["signIn.button"] });

/** The account menu, opened: the addresses of the rows that leave the console, and how many lines divide it. */
async function menu() {
  await userEvent.click(await screen.findByRole("button", { name: /acme/ }));
  const box = screen.getByRole("group", { name: tr["menu.label"] });
  return {
    away: () => [...box.querySelectorAll('a[target="_blank"]')].map((one) => one.getAttribute("href")),
    lines: () => box.querySelectorAll("hr").length,
    box,
  };
}

describe("the site's pages beside the console", () => {
  it("are linked from the sign-in where the server has them", async () => {
    show("/sign-in", asking(meta, false).services);
    await door();
    await waitFor(() => expect(footLinks()).toEqual(["/tr/help", "/tr/privacy", "/tr/terms"]));
    expect(back()).toHaveAttribute("href", "/tr/");
    expect(brand()).toHaveAttribute("href", "/tr/");
  });

  it("are not linked from the sign-in of a server with no site: no page there would answer", async () => {
    show("/sign-in", asking(metaNoSite, false).services);
    await door();
    await waitFor(() => expect(footLinks()).toBeNull());
    expect(back()).toBeNull();
    expect(brand()).toBeNull();
    // the mark is still drawn, and the language is still chosen there
    expect(document.querySelector(".entry-top .entry-brand")).toHaveTextContent(tr["brand"]);
    expect(screen.getByRole("combobox", { name: tr["menu.language"] })).toBeInTheDocument();
  });

  it("are linked from the account menu where the server has them, and not where it has none", async () => {
    const { unmount } = show("/a/21/home", asking(meta).services);
    const whole = await menu();
    await waitFor(() => expect(whole.away()).toEqual(["/tr/help", "/tr/privacy", "/tr/terms"]));
    expect(whole.lines()).toBe(3);
    unmount();

    show("/a/21/home", asking(metaNoSite).services);
    const bare = await menu();
    await waitFor(() => expect(bare.away()).toEqual([]));
    // no empty part between two lines, and the way out is still there
    expect(bare.lines()).toBe(2);
    expect(within(bare.box).getByRole("button", { name: tr["frame.signOut"] })).toBeInTheDocument();
  });

  it("are linked one by one: a server that has only some links only those, in the page's language", async () => {
    show("/sign-in", asking(serving(["/terms"]), false).services);
    await door();
    await waitFor(() => expect(footLinks()).toEqual(["/tr/terms"]));
    expect(back()).toBeNull();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: tr["menu.language"] }), "de");
    expect(await screen.findByRole("link", { name: de["menu.terms"] })).toHaveAttribute("href", "/de/terms");
  });

  it.each<[string, () => Answer]>([
    ["an older server, which does not say", () => metaUnnamed],
    ["a server that could not be asked", () => Response.error()],
    ["an answer of another shape", () => serving("/help")],
  ])("are all linked on %s", async (_which, answer) => {
    const { services, asked } = asking(answer(), false);
    show("/sign-in", services);
    await door();
    await waitFor(() => expect(asked.some((one) => one.path === `${BASE}/meta`)).toBe(true));
    // one turn for the answer to be drawn: what is asserted is that it took nothing away
    await new Promise((done) => setTimeout(done, 50));
    expect(footLinks()).toEqual(["/tr/help", "/tr/privacy", "/tr/terms"]);
    expect(back()).toHaveAttribute("href", "/tr/");
  });
});
