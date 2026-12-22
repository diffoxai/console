import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { tr } from "../i18n/tr";
import { BASE, PERSON, show, world } from "../test/console";

/** Every screen of an account, with the reads its wait is for: each is held until the test has looked. */
const SCREENS: [string, string][] = [
  ["/a/21/home", "the opening page"],
  ["/a/21/reviews", "İncelemeler"],
  ["/a/21/reviews/a-api", "one review"],
  ["/a/21/findings", "Bulgular"],
  ["/a/21/security", "Güvenlik"],
  ["/a/21/repos", "Depolar"],
  ["/a/21/repos/acme/api", "one repository"],
  ["/a/21/team", "Ekip"],
  [`/a/21/team/${PERSON}`, "one person"],
  ["/a/21/log", "Depo günlüğü"],
  ["/a/21/costs", "Maliyet"],
  ["/a/21/settings", "Ayarlar"],
  ["/a/21/ask", "Yeni soru"],
  ["/a/21/conversations", "Konuşmalar"],
];

describe("a screen that waits", () => {
  it.each(SCREENS)("holds the room of what it loads, in its own shape, at %s (%s)", async (address) => {
    // EVERY READ OF THE ACCOUNT IS HELD; the sign-in, who is signed in and which accounts they read answer
    const held = new Promise<never>(() => undefined);
    const { services } = world({ reply: (one) => (one.path.startsWith(`${BASE}/installations/`) ? held : undefined) });
    const drawn = show(address, services);
    // the frame first, which waits in its own shape for the accounts, and then the screen inside it
    await screen.findByRole("navigation", { name: tr["frame.nav"] });
    const waits = await screen.findAllByRole("status", { name: tr["load.working"] });
    expect(waits.length).toBeGreaterThan(0);
    // a shape, with parts in it, and the word "loading" written nowhere on the page
    for (const wait of waits) expect(wait.querySelectorAll("i").length).toBeGreaterThan(2);
    expect(drawn.container.textContent).not.toContain(tr["load.working"]);
    // the screen's own head stands over it where it has one
    if (!address.includes("/ask") && !address.includes("/reviews/")) expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  });
});
