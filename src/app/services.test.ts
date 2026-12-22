import { describe, expect, it, vi } from "vitest";
import { SESSION_KEY } from "../auth/session";
import meta from "../test/fixtures/meta.json";
import byCode from "../test/fixtures/token_by_code.json";
import { browserServices } from "./services";

describe("the console in a browser", () => {
  it("hears from the browser that another tab signed in, and out", () => {
    const { session } = browserServices("/api/v1");
    const told = vi.fn();
    session.subscribe(told);
    expect(session.signedIn()).toBe(false);
    // what another tab's sign-in leaves in the storage every tab shares
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({
      access: { token: byCode.body.access_token, until: Date.now() + byCode.body.expires_in * 1000 },
      refresh: { token: byCode.body.refresh_token, expiresAt: new Date(Date.now() + 3_600_000).toISOString() },
    }));
    // control: a change to some other key is nobody's sign-in
    window.dispatchEvent(new StorageEvent("storage", { key: "diffox-theme", storageArea: window.localStorage }));
    expect(told).not.toHaveBeenCalled();
    window.dispatchEvent(new StorageEvent("storage", { key: SESSION_KEY, storageArea: window.localStorage }));
    expect([told.mock.calls.length, session.signedIn()]).toEqual([1, true]);
    window.localStorage.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: null, storageArea: window.localStorage }));
    expect([told.mock.calls.length, session.signedIn()]).toEqual([2, false]);
  });

  it("is sent back by the server to its own signed-in page, and waits for the return in the tab", () => {
    const services = browserServices("/api/v1");
    expect(services.redirectUri).toBe(`${window.location.origin}${import.meta.env.BASE_URL}signed-in`);
    expect(services.tab).toBe(window.sessionStorage);
  });

  it("asks the server what it is at its own address, with no token and nothing ambient", async () => {
    const asked: [string, RequestInit | undefined][] = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      asked.push([url, init]);
      return new Response(JSON.stringify(meta.body), { status: 200, headers: { "content-type": "application/json" } });
    });
    try {
      expect((await browserServices("/api/v1").meta()).release).toBe("v0.207");
    } finally {
      vi.unstubAllGlobals();
    }
    expect(asked.map(([url]) => url)).toEqual(["/api/v1/meta"]);
    expect(new Headers(asked[0]?.[1]?.headers).get("authorization")).toBeNull();
    expect(asked[0]?.[1]?.credentials).toBe("omit");
  });
});
