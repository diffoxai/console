import { describe, expect, it, vi } from "vitest";
import { problemOf, Unreachable } from "../api/problem";
import byCode from "../test/fixtures/token_by_code.json";
import codeReused from "../test/fixtures/token_code_reused.json";
import { answer, tabStorage, tokensOf } from "../test/server";
import { challengeOf } from "./pkce";
import { Session, type TokenRequest } from "./session";
import { begin, finish, PENDING_KEY, safeReturn } from "./signIn";

const AUTHORIZE = "/api/v1/auth/authorize";
const BACK = "https://diffox.ai/console/signed-in";
const NOON = Date.parse("2026-12-06T12:00:00Z");

/** A sign-in begun in a tab: what was kept, and the query the server was sent. */
async function begun(returnTo = "/a/21/home") {
  const storage = tabStorage();
  const url = await begin(storage, { authorizeUrl: AUTHORIZE, redirectUri: BACK, returnTo });
  const kept = JSON.parse(storage.getItem(PENDING_KEY) ?? "null") as { state: string; verifier: string; returnTo: string };
  return { storage, url, kept, sent: new URLSearchParams(url.slice(url.indexOf("?") + 1)) };
}

function returning(storage: Storage, token: TokenRequest, query: string) {
  const session = new Session(tabStorage(), token, { now: () => NOON });
  return { session, outcome: finish(storage, session, token, { query: new URLSearchParams(query), redirectUri: BACK }) };
}

describe("signing in", () => {
  it("sends the server what it takes, and keeps the verifier in the tab", async () => {
    const { url, kept, sent } = await begun();
    expect(url.startsWith(`${AUTHORIZE}?`)).toBe(true);
    expect([...sent.keys()].sort()).toEqual(["code_challenge", "code_challenge_method", "redirect_uri", "state"]);
    expect(sent.get("redirect_uri")).toBe(BACK);
    expect(sent.get("code_challenge_method")).toBe("S256");
    // the server's own shapes (its sign-in refuses anything else)
    expect(kept.state).toMatch(/^[A-Za-z0-9._~-]{16,512}$/);
    expect(kept.verifier).toMatch(/^[A-Za-z0-9._~-]{43,128}$/);
    expect(sent.get("state")).toBe(kept.state);
    expect(sent.get("code_challenge")).toBe(await challengeOf(kept.verifier));
    expect(url).not.toContain(kept.verifier);
    expect(kept.returnTo).toBe("/a/21/home");
  });

  it("trades the code once with the verifier it kept, and goes where the person was headed", async () => {
    const { storage, kept } = await begun();
    const token = vi.fn<TokenRequest>(async () => tokensOf(byCode));
    const { session, outcome } = returning(storage, token, `code=one-time&state=${kept.state}`);
    expect(await outcome).toEqual({ kind: "signed_in", returnTo: "/a/21/home" });
    expect(token).toHaveBeenCalledWith({
      grant_type: "authorization_code", code: "one-time", code_verifier: kept.verifier, redirect_uri: BACK,
    });
    expect(session.signedIn()).toBe(true);
    // the same return a second time is no sign-in, and the code is never presented twice
    const again = returning(storage, token, `code=one-time&state=${kept.state}`);
    expect(await again.outcome).toEqual({ kind: "not_started" });
    expect(token).toHaveBeenCalledTimes(1);
  });

  it("trades nothing for a return this tab did not start", async () => {
    const token = vi.fn<TokenRequest>(async () => tokensOf(byCode));
    const { storage } = await begun();
    const forged = returning(storage, token, "code=one-time&state=somebody-elses-state-0123");
    expect(await forged.outcome).toEqual({ kind: "not_started" });
    expect(forged.session.signedIn()).toBe(false);
    const cold = returning(tabStorage(), token, "code=one-time&state=any-state-at-all-0123");
    expect(await cold.outcome).toEqual({ kind: "not_started" });
    expect(token).not.toHaveBeenCalled();
  });

  it("says why a sign-in ended without one", async () => {
    const refused = await problemOf(answer(codeReused));
    const ends: Array<[string, TokenRequest, string]> = [
      ["error=access_denied", vi.fn<TokenRequest>(), "declined"],
      ["error=temporarily_unavailable", vi.fn<TokenRequest>(), "unavailable"],
      ["error=server_error", vi.fn<TokenRequest>(), "unavailable"],
      ["code=one-time", vi.fn<TokenRequest>(async () => { throw refused; }), "refused"],
      ["code=one-time", vi.fn<TokenRequest>(async () => { throw new Unreachable(); }), "unavailable"],
    ];
    for (const [query, token, kind] of ends) {
      const { storage, kept } = await begun();
      const { session, outcome } = returning(storage, token, `${query}&state=${kept.state}`);
      expect(await outcome, query).toEqual({ kind });
      expect(session.signedIn(), query).toBe(false);
      if (query.startsWith("error=")) expect(token, query).not.toHaveBeenCalled();
    }
  });

  it("returns only to a path of the console's own", async () => {
    expect(safeReturn("/a/21/home?tab=1")).toBe("/a/21/home?tab=1");
    for (const elsewhere of ["//evil.example/x", "https://evil.example", "/\\evil.example", "a/21", "", null, undefined]) {
      expect(safeReturn(elsewhere), String(elsewhere)).toBe("/");
    }
    expect((await begun("//evil.example")).kept.returnTo).toBe("/");
  });
});
