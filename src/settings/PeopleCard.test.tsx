import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { problemOf } from "../api/problem";
import { tr } from "../i18n/tr";
import { show, world } from "../test/console";
import oldServer from "../test/fixtures/settings_account.json";
import cleared from "../test/fixtures/settings_people_cleared.json";
import forbidden from "../test/fixtures/settings_people_forbidden.json";
import full from "../test/fixtures/settings_people_full.json";
import invalid from "../test/fixtures/settings_people_invalid.json";
import member from "../test/fixtures/settings_people_member.json";
import none from "../test/fixtures/settings_people_none.json";
import one from "../test/fixtures/settings_people_one.json";
import removed from "../test/fixtures/settings_people_removed.json";
import stale from "../test/fixtures/settings_people_stale.json";
import tooMany from "../test/fixtures/settings_people_too_many.json";
import two from "../test/fixtures/settings_people_two.json";
import twoRead from "../test/fixtures/settings_people_two_read.json";
import { answer, type Asked, type Recorded } from "../test/server";
import { loginsOf, withLogins } from "./PeopleCard";
import { refusalOf } from "./saves";

const say = (key: keyof typeof tr, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((words, [name, value]) => words.replace(`{${name}}`, String(value)), tr[key] as string);
const card = () => screen.findByRole("region", { name: tr["settings.people.title"] });
const field = () => screen.findByRole("textbox", { name: tr["settings.people.add"] });
const chips = async () => [...(await card()).querySelectorAll(".tag.branch .mono")].map((chip) => chip.textContent);
const said = () => screen.getByRole("status");
const saves = (asked: Asked[]) => asked.filter((sent) => sent.method !== "GET").map((sent) => [sent.method, sent.path.replace("/api/v1/installations/", ""), sent.ifMatch, sent.body]);
const tagOf = (recorded: Recorded) => String(recorded.headers.etag);
/** A world whose account settings are read as `reads` answers them and saved as `writes` does, each answer once in turn
 *  and the last one again after that. */
function settingsWorld(reads: Recorded[], writes: Recorded[] = []) {
  const left = { GET: [...reads], PATCH: [...writes] };
  return world({
    reply: (sent) => {
      if (!/\/installations\/\d+\/settings$/.test(sent.path)) return undefined;
      const all = left[sent.method === "GET" ? "GET" : "PATCH"];
      return all.length > 1 ? all.shift() : all[0];
    },
  });
}

describe("the logins typed into the field", () => {
  it("are split on commas and blanks, each without its @, each once", () => {
    expect(loginsOf("@mona, lisa  mona @Zed,")).toEqual(["mona", "lisa", "Zed"]);
    expect(loginsOf("  ")).toEqual([]);
  });

  it("are added after the ones held, and one typed in another case is one already there", () => {
    expect(withLogins(["Lisa"], ["lisa", "mona"])).toEqual(["Lisa", "mona"]);
    expect(withLogins(["Lisa", "mona"], ["LISA", "Mona"])).toBeNull();
    expect(withLogins([], ["zed"])).toEqual(["zed"]);
  });
});

describe("who else may open a person's page, on the settings screen", () => {
  it("is drawn for an owner where the server says the list, with what it is for and that nobody was named", async () => {
    const { services } = settingsWorld([none]);
    show("/a/21/settings", services);
    const region = await card();
    expect(region).toHaveTextContent(tr["settings.people.help"]);
    expect(region).toHaveTextContent(tr["settings.people.none"]);
    expect(await chips()).toEqual([]);
    expect(await field()).toHaveValue("");
    const nav = screen.getByRole("navigation", { name: tr["settings.nav"] });
    expect(within(nav).getByRole("link", { name: tr["settings.people.title"] })).toHaveAttribute("href", "#people");
    expect(region).toHaveAttribute("id", "people");
  });

  it("names the logins typed, over the tag it read, and draws what the server answered it stored", async () => {
    const { services, asked } = settingsWorld([none], [one, two]);
    show("/a/21/settings", services);
    await userEvent.type(await field(), "@mona{Enter}");
    await waitFor(async () => expect(await chips()).toEqual(["mona"]));
    expect(await field()).toHaveValue("");
    expect(said()).toHaveTextContent(say("settings.said.saved", { what: tr["settings.people.what"] }));
    expect(await card()).not.toHaveTextContent(tr["settings.people.none"]);
    await userEvent.type(await field(), "Lisa{Enter}");
    // the server keeps them in the alphabet's order: the card draws its answer, not the order they were typed in
    await waitFor(async () => expect(await chips()).toEqual(["Lisa", "mona"]));
    expect(saves(asked)).toEqual([
      ["PATCH", "21/settings", tagOf(none), { person_pages: { viewers: ["mona"] } }],
      ["PATCH", "21/settings", tagOf(one), { person_pages: { viewers: ["mona", "Lisa"] } }],
    ]);
  });

  it("takes one off, and sends who is left", async () => {
    const { services, asked } = settingsWorld([twoRead], [removed]);
    show("/a/21/settings", services);
    expect(await chips()).toEqual(["Lisa", "mona"]);
    await userEvent.click(screen.getByRole("button", { name: say("settings.people.remove", { login: "mona" }) }));
    await waitFor(async () => expect(await chips()).toEqual(["Lisa"]));
    expect(saves(asked)).toEqual([["PATCH", "21/settings", tagOf(twoRead), { person_pages: { viewers: ["Lisa"] } }]]);
    expect(screen.queryByRole("button", { name: say("settings.people.remove", { login: "mona" }) })).toBeNull();
  });

  it("says nobody was named once the last one is taken off", async () => {
    const { services, asked } = settingsWorld([{ ...removed, body: { ...removed.body, changed: undefined } }], [cleared]);
    show("/a/21/settings", services);
    await userEvent.click(await screen.findByRole("button", { name: say("settings.people.remove", { login: "Lisa" }) }));
    await waitFor(async () => expect(await card()).toHaveTextContent(tr["settings.people.none"]));
    expect(saves(asked).map((sent) => sent[3])).toEqual([{ person_pages: { viewers: [] } }]);
  });

  it("sends nothing for somebody already named, however their login was typed, and says nothing changed", async () => {
    const { services, asked } = settingsWorld([twoRead]);
    show("/a/21/settings", services);
    await userEvent.type(await field(), "MONA, @lisa{Enter}");
    await waitFor(() => expect(said()).toHaveTextContent(tr["settings.said.same"]));
    expect(saves(asked)).toEqual([]);
    expect(await chips()).toEqual(["Lisa", "mona"]);
  });

  it("says and sends nothing when the field is entered with no login in it", async () => {
    const { services, asked } = settingsWorld([twoRead]);
    show("/a/21/settings", services);
    await userEvent.type(await field(), " , {Enter}");
    // a save's words come a turn later, so the turn is let pass before the line is read
    await act(() => new Promise((done) => setTimeout(done, 0)));
    expect(said()).toHaveTextContent(tr["settings.said.idle"]);
    expect(said()).toHaveAttribute("data-tone", "idle");
    expect(saves(asked)).toEqual([]);
    // THE LINE DOES SPEAK WHEN SOMEBODY IS ENTERED, so its silence above is the field's and not the line's
    await userEvent.clear(await field());
    await userEvent.type(await field(), "mona{Enter}");
    await waitFor(() => expect(said()).toHaveTextContent(tr["settings.said.same"]));
  });

  it("sends one save for somebody taken off twice before the first answer came", async () => {
    const { services, asked } = settingsWorld([twoRead], [removed]);
    show("/a/21/settings", services);
    const off = await screen.findByRole("button", { name: say("settings.people.remove", { login: "mona" }) });
    fireEvent.click(off);
    fireEvent.click(off);
    // the second one's turn finds her gone, and says so
    await waitFor(() => expect(said()).toHaveTextContent(tr["settings.said.same"]));
    expect(saves(asked).map((sent) => sent[3])).toEqual([{ person_pages: { viewers: ["Lisa"] } }]);
    expect(await chips()).toEqual(["Lisa"]);
  });

  it("sends nothing more once the server stops saying the list, and the card is gone", async () => {
    // the first save loses to somebody else's (412), the list is read again, and that answer says no list at all:
    // the reader manages the account no longer. The save waiting behind it has nothing to change.
    const { services, asked } = settingsWorld([twoRead, member], [stale]);
    show("/a/21/settings", services);
    fireEvent.click(await screen.findByRole("button", { name: say("settings.people.remove", { login: "mona" }) }));
    fireEvent.click(screen.getByRole("button", { name: say("settings.people.remove", { login: "Lisa" }) }));
    await waitFor(() => expect(said()).toHaveTextContent(tr["settings.said.same"]));
    expect(said()).toHaveAttribute("data-tone", "saved");
    expect(saves(asked).map((sent) => sent[3])).toEqual([{ person_pages: { viewers: ["Lisa"] } }]);
    expect(screen.queryByRole("region", { name: tr["settings.people.title"] })).toBeNull();
  });

  it("says a login the server refuses is no login, and keeps who was named", async () => {
    const { services, asked } = settingsWorld([twoRead], [invalid]);
    show("/a/21/settings", services);
    await userEvent.type(await field(), "not/a/login{Enter}");
    await waitFor(() => expect(said()).toHaveTextContent(tr["settings.refused.people.login"]));
    expect(said()).toHaveAttribute("data-tone", "refused");
    expect(await chips()).toEqual(["Lisa", "mona"]);
    expect(saves(asked).map((sent) => sent[3])).toEqual([{ person_pages: { viewers: ["Lisa", "mona", "not/a/login"] } }]);
  });

  it("says the account is not theirs to change when the server refuses the save, and keeps who was named", async () => {
    const { services, asked } = settingsWorld([twoRead], [forbidden]);
    show("/a/21/settings", services);
    await userEvent.type(await field(), "zed{Enter}");
    await waitFor(() => expect(said()).toHaveTextContent(tr["settings.refused.forbidden"]));
    expect(said()).toHaveAttribute("data-tone", "refused");
    expect(saves(asked)).toHaveLength(1);
    expect(await chips()).toEqual(["Lisa", "mona"]);
  });

  it("reads the list again when it moved since it was read, and says so", async () => {
    const { services, asked } = settingsWorld([none, twoRead], [stale]);
    show("/a/21/settings", services);
    await userEvent.type(await field(), "zed{Enter}");
    await waitFor(() => expect(said()).toHaveTextContent(tr["settings.refused.moved"]));
    await waitFor(async () => expect(await chips()).toEqual(["Lisa", "mona"]));
    expect(asked.filter((sent) => sent.method === "GET" && sent.path.endsWith("/21/settings")).length).toBeGreaterThan(1);
  });

  it("offers no field once as many are named as can be, and says how many that is", async () => {
    const { services } = settingsWorld([{ ...full, body: { ...full.body, changed: undefined } }]);
    show("/a/21/settings", services);
    const region = await card();
    const most = full.body.person_pages.most;
    expect(full.body.person_pages.viewers).toHaveLength(most);
    expect(await chips()).toEqual(full.body.person_pages.viewers);
    expect(region).toHaveTextContent(say("settings.people.full", { most }));
    expect(within(region).queryByRole("textbox")).toBeNull();
    expect(within(region).getAllByRole("button")).toHaveLength(most);
  });

  it("is not drawn for a member, nor on a server that says no list", async () => {
    const asMember = settingsWorld([member]);
    const first = show("/a/22/settings", asMember.services);
    await screen.findByRole("region", { name: tr["settings.review.title"] });
    expect(member.body.person_pages).toBeNull();
    expect(screen.queryByRole("region", { name: tr["settings.people.title"] })).toBeNull();
    expect(within(screen.getByRole("navigation", { name: tr["settings.nav"] })).queryByRole("link", { name: tr["settings.people.title"] })).toBeNull();
    first.unmount();
    // AN OWNER ON A SERVER FROM BEFORE THE LIST: the recorded answer says nothing of it, and neither does the screen
    expect(Object.hasOwn(oldServer.body, "person_pages")).toBe(false);
    const before = world();
    show("/a/21/settings", before.services);
    await screen.findByRole("region", { name: tr["settings.review.title"] });
    expect(screen.queryByRole("region", { name: tr["settings.people.title"] })).toBeNull();
  });

  it("is not drawn for a member even where an answer names a list", async () => {
    // SHAPED BY HAND: a member's read that carries a list, which the server never sends. The console still draws none:
    // its role says a member changes nothing on this screen.
    const leaked: Recorded = { ...member, body: { ...member.body, person_pages: { viewers: ["mona"], most: 50 } } };
    const { services } = settingsWorld([leaked]);
    show("/a/22/settings", services);
    await screen.findByRole("region", { name: tr["settings.review.title"] });
    expect(screen.queryByRole("region", { name: tr["settings.people.title"] })).toBeNull();
    expect(screen.queryByText("mona")).toBeNull();
  });
});

describe("a refused list of logins", () => {
  it("is worded by what was wrong with it", async () => {
    expect(refusalOf(await problemOf(answer(invalid)))).toBe(tr["settings.refused.people.login"]);
    expect(refusalOf(await problemOf(answer(tooMany)))).toBe(tr["settings.refused.people.most"]);
    expect(tr["settings.refused.people.login"]).not.toBe(tr["settings.refused.people.most"]);
  });
});
