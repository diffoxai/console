import { describe, expect, it, vi } from "vitest";
import { ApiProblem, problemOf, Unreachable } from "../api/problem";
import byCode from "../test/fixtures/token_by_code.json";
import byRefresh from "../test/fixtures/token_by_refresh.json";
import refreshReused from "../test/fixtures/token_refresh_reused.json";
import { answer, tabStorage, tokensOf } from "../test/server";
import { EARLY_MS, Session, SESSION_KEY, type Later, type Lock, type TokenRequest } from "./session";
import { signOut } from "./signOut";

/** Eight hours before the recorded refresh tokens end. */
const NOON = Date.parse("2026-12-06T12:00:00Z");
/** Past the recorded access token's life. */
const STALE_MS = byCode.body.expires_in * 1000;

/** A lock two sessions share, as two tabs share the browser's. */
function sharedLock(): Lock {
  let tail: Promise<unknown> = Promise.resolve();
  return (run) => {
    const mine = tail.then(run, run);
    tail = mine.catch(() => undefined);
    return mine;
  };
}

/** A timer that only runs when the test says so. */
function heldTimer() {
  const set: Array<{ run: () => void; ms: number; off: boolean }> = [];
  const later: Later = (run, ms) => {
    const one = { run, ms, off: false };
    set.push(one);
    return () => { one.off = true; };
  };
  return { later, live: () => set.filter((one) => !one.off) };
}

function signedIn(token: TokenRequest, more: { storage?: Storage; lock?: Lock; later?: Later } = {}) {
  const clock = { at: NOON };
  const storage = more.storage ?? tabStorage();
  const session = new Session(storage, token, { now: () => clock.at, lock: more.lock, later: more.later });
  session.adopt(tokensOf(byCode));
  return { session, clock, storage };
}

const stored = (storage: Storage) => JSON.parse(storage.getItem(SESSION_KEY) ?? "null") as unknown;

describe("the session", () => {
  it("gives the access token it was handed without asking the server", async () => {
    const token = vi.fn<TokenRequest>();
    const { session } = signedIn(token);
    expect(await session.accessToken()).toBe(byCode.body.access_token);
    expect(token).not.toHaveBeenCalled();
  });

  it("refreshes a token about to end once, for every caller waiting, and keeps the new pair", async () => {
    const token = vi.fn<TokenRequest>(async () => tokensOf(byRefresh));
    const { session, clock, storage } = signedIn(token);
    clock.at += STALE_MS - EARLY_MS;
    const [first, second] = await Promise.all([session.accessToken(), session.accessToken()]);
    expect([first, second]).toEqual([byRefresh.body.access_token, byRefresh.body.access_token]);
    expect(token).toHaveBeenCalledTimes(1);
    expect(token).toHaveBeenCalledWith({ grant_type: "refresh_token", refresh_token: byCode.body.refresh_token });
    expect(stored(storage)).toEqual({
      access: { token: byRefresh.body.access_token, until: clock.at + byRefresh.body.expires_in * 1000 },
      refresh: { token: byRefresh.body.refresh_token, expiresAt: byRefresh.body.refresh_expires_at },
    });
    // control: a moment earlier the token in hand was still good
    const early = signedIn(vi.fn<TokenRequest>());
    early.clock.at += STALE_MS - EARLY_MS - 1;
    expect(await early.session.accessToken()).toBe(byCode.body.access_token);
  });

  it("is one sign-in for a reload and for a second tab, which spend nothing while the access token is good", async () => {
    const { storage } = signedIn(vi.fn<TokenRequest>());
    const token = vi.fn<TokenRequest>();
    const other = new Session(storage, token, { now: () => NOON });
    expect(other.signedIn()).toBe(true);
    expect(await other.accessToken()).toBe(byCode.body.access_token);
    expect(token).not.toHaveBeenCalled();
  });

  it("spends the refresh token once when two tabs find the access token stale together", async () => {
    let answerFirst: () => void = () => undefined;
    const token = vi.fn<TokenRequest>()
      .mockImplementationOnce(() => new Promise((resolve) => { answerFirst = () => resolve(tokensOf(byRefresh)); }))
      .mockRejectedValue(new ApiProblem(400, "invalid_grant"));
    const lock = sharedLock();
    const one = signedIn(token, { lock });
    const two = new Session(one.storage, token, { now: () => one.clock.at, lock });
    one.clock.at += STALE_MS;
    const both = Promise.all([one.session.accessToken(), two.accessToken()]);
    await vi.waitFor(() => expect(token).toHaveBeenCalledTimes(1));
    answerFirst();
    expect(await both).toEqual([byRefresh.body.access_token, byRefresh.body.access_token]);
    expect(token).toHaveBeenCalledTimes(1);
    expect(two.signedIn()).toBe(true);
  });

  it("trades a token the server refused though the clock called it good, and never spends another tab's newer one", async () => {
    const token = vi.fn<TokenRequest>(async () => tokensOf(byRefresh));
    const { session } = signedIn(token);
    expect(await session.refresh(byCode.body.access_token)).toBe(byRefresh.body.access_token);
    expect(token).toHaveBeenCalledTimes(1);
    // the storage now holds the newer pair: a tab still holding the refused one is handed it, unspent
    expect(await session.refresh(byCode.body.access_token)).toBe(byRefresh.body.access_token);
    expect(token).toHaveBeenCalledTimes(1);
  });

  it("ends the sign-in when the server refuses the refresh token, and says so", async () => {
    const reused = await problemOf(answer(refreshReused));
    const revoked = new ApiProblem(401, "github_session_revoked");
    for (const refused of [reused, revoked]) {
      const { session, clock, storage } = signedIn(vi.fn<TokenRequest>(async () => { throw refused; }));
      const told = vi.fn();
      session.subscribe(told);
      clock.at += STALE_MS;
      await expect(session.accessToken(), refused.code).rejects.toBe(refused);
      expect(session.signedIn(), refused.code).toBe(false);
      expect(storage.getItem(SESSION_KEY), refused.code).toBeNull();
      expect(told, refused.code).toHaveBeenCalledTimes(1);
      await expect(session.accessToken()).rejects.toMatchObject({ status: 401, code: "unauthenticated" });
    }
  });

  it("keeps the sign-in when the server could not be reached or could not ask GitHub", async () => {
    for (const failure of [new Unreachable(), new ApiProblem(503, "github_unavailable", { retryAfterS: 30 })]) {
      const token = vi.fn<TokenRequest>().mockRejectedValueOnce(failure).mockResolvedValueOnce(tokensOf(byRefresh));
      const { session, clock } = signedIn(token);
      clock.at += STALE_MS;
      await expect(session.accessToken()).rejects.toBe(failure);
      expect(session.signedIn()).toBe(true);
      expect(await session.accessToken()).toBe(byRefresh.body.access_token);
    }
  });

  it("ends, and says so, when the sign-in's own time passes in a tab nobody touches", () => {
    const timer = heldTimer();
    const { session, clock, storage } = signedIn(vi.fn<TokenRequest>(), { later: timer.later });
    const told = vi.fn();
    session.subscribe(told);
    const ends = Date.parse(byCode.body.refresh_expires_at);
    expect(timer.live().map((one) => one.ms)).toEqual([ends - NOON]);
    // control: reading again before the time says nothing
    session.settle();
    expect(told).not.toHaveBeenCalled();
    clock.at = ends;
    timer.live()[0]?.run();
    expect(told).toHaveBeenCalledTimes(1);
    expect(session.signedIn()).toBe(false);
    expect(storage.getItem(SESSION_KEY)).toBeNull();
    expect(timer.live()).toEqual([]);
  });

  it("learns from the storage that another tab signed out, and in", () => {
    const one = signedIn(vi.fn<TokenRequest>());
    const two = new Session(one.storage, vi.fn<TokenRequest>(), { now: () => NOON });
    const told = vi.fn();
    two.subscribe(told);
    one.session.clear();
    two.settle();
    expect([told.mock.calls.length, two.signedIn()]).toEqual([1, false]);
    one.session.adopt(tokensOf(byCode));
    two.settle();
    expect([told.mock.calls.length, two.signedIn()]).toEqual([2, true]);
    two.settle();
    expect(told).toHaveBeenCalledTimes(2);
  });

  it("signs out with the token in hand, one that ran out included, and never refreshes for it", async () => {
    const token = vi.fn<TokenRequest>();
    const { session, clock } = signedIn(token);
    clock.at += STALE_MS + 1;
    const revoke = vi.fn(async () => undefined);
    await signOut(revoke, session);
    expect(revoke).toHaveBeenCalledWith(byCode.body.access_token);
    expect(token).not.toHaveBeenCalled();
    expect([session.signedIn(), session.lastAccessToken()]).toEqual([false, undefined]);
  });

  it("signs out here even when the server cannot be told", async () => {
    const { session } = signedIn(vi.fn<TokenRequest>());
    await signOut(vi.fn(async () => { throw new Unreachable(); }), session);
    expect(session.signedIn()).toBe(false);
  });
});
