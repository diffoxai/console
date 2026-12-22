import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { tr } from "../i18n/tr";
import { BASE, show, world } from "../test/console";
import meta from "../test/fixtures/meta.json";
import metaUnnamed from "../test/fixtures/meta_unnamed.json";
import type { Recorded } from "../test/server";
import { RELEASE_NOTES } from "./AccountMenu";

/** `GET /meta` answered as `answer`, everything else as the world answers it. */
const asking = (answer: Recorded) => world({ reply: (one) => (one.path === `${BASE}/meta` ? answer : undefined) });
const named = (release: unknown): Recorded => ({ ...meta, body: { ...meta.body, release } });
/** The release line under the chip, by the name a reader of the page hears. */
const releaseLink = (release: string) =>
  screen.queryByRole("link", { name: `${tr["brand"]} ${release} ${tr["frame.releaseNotes"]} ${tr["menu.newTab"]}` });
/** The frame is drawn: its chip is there, so a missing line is missing and not yet to come. */
const framed = () => screen.findByRole("button", { name: /acme/ });

describe("the release the server is, at the foot of the side menu", () => {
  it("is named under the chip and opens that release's notes in a new tab", async () => {
    const { services, asked } = world();
    show("/a/21/home", services);

    const link = await screen.findByRole("link", { name: new RegExp(`^${tr["brand"]} v0\\.207 `) });
    expect(link).toHaveTextContent(`${tr["brand"]} v0.207`);
    expect(link).toHaveAttribute("href", `${RELEASE_NOTES}v0.207`);
    expect(link).toHaveAttribute("href", "https://github.com/diffoxai/diffox/releases/tag/v0.207");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noreferrer");
    expect(releaseLink("v0.207")).toBe(link);
    // asked once, and without the sign-in's token: the server answers it to anybody
    const metas = asked.filter((one) => one.path === `${BASE}/meta`);
    expect(metas).toHaveLength(1);
    expect(metas[0]?.authorization).toBeNull();
  });

  it("says nothing where the server named no release", async () => {
    const { services, asked } = asking(metaUnnamed);
    show("/a/21/home", services);
    await framed();
    await waitFor(() => expect(asked.some((one) => one.path === `${BASE}/meta`)).toBe(true));
    await screen.findByRole("heading", { name: tr["home.title"] });

    expect(screen.queryByRole("link", { name: new RegExp(`^${tr["brand"]} v`) })).toBeNull();
    expect(document.querySelector(".foot-release")).toBeNull();
  });

  it("says nothing where the server could not be asked, and the frame is drawn all the same", async () => {
    const { services } = world({ reply: (one) => (one.path === `${BASE}/meta` ? Response.error() : undefined) });
    show("/a/21/home", services);

    expect(await screen.findByRole("heading", { name: tr["home.title"] })).toBeInTheDocument();
    await framed();
    expect(document.querySelector(".foot-release")).toBeNull();
  });

  it.each([["v0.207/../../evil"], ["javascript:alert(1)"], ["0.207"], ["v0.207.1"], [""], [207], [{ name: "v0.207" }]])(
    "draws nothing for a release of any other shape (%j), since it ends up in a link", async (release) => {
      const { services, asked } = asking(named(release));
      show("/a/21/home", services);
      await framed();
      await waitFor(() => expect(asked.some((one) => one.path === `${BASE}/meta`)).toBe(true));
      await screen.findByRole("heading", { name: tr["home.title"] });

      expect(document.querySelector(".foot-release")).toBeNull();
    });

  it("leaves the open menu placed from the chip, so the line under the chip cannot push it over the chip", async () => {
    // THE PAGE'S GEOMETRY IS NOT MEASURED HERE (jsdom lays nothing out), so what is held is the structure the stylesheet
    // places from: the menu and the chip share one positioned box, and the release line is outside it. Measured from a
    // box that also held the line, the menu sat 18px over the chip it opened from.
    const { services } = world();
    show("/a/21/home", services);
    const line = await screen.findByRole("link", { name: new RegExp(`^${tr["brand"]} v0\\.207 `) });
    await userEvent.click(await framed());
    const menu = await screen.findByRole("group", { name: tr["menu.label"] });

    const anchor = menu.parentElement;
    expect(anchor).toHaveClass("foot-anchor");
    expect(anchor?.contains(await framed())).toBe(true);
    expect(anchor?.contains(line)).toBe(false);
    expect(anchor?.parentElement?.contains(line)).toBe(true);
  });

  it("draws a release of the one shape whatever its numbers", async () => {
    const { services } = asking(named("v1.12"));
    show("/a/21/home", services);

    const link = await screen.findByRole("link", { name: new RegExp(`^${tr["brand"]} v1\\.12 `) });
    expect(link).toHaveAttribute("href", `${RELEASE_NOTES}v1.12`);
  });
});
