import { describe, expect, it, vi } from "vitest";
import { Session, type TokenRequest } from "../auth/session";
import badRedirect from "../test/fixtures/authorize_bad_redirect.json";
import missing from "../test/fixtures/installation_missing.json";
import installations from "../test/fixtures/installations.json";
import me from "../test/fixtures/me.json";
import noToken from "../test/fixtures/me_no_token.json";
import meta from "../test/fixtures/meta.json";
import revoke from "../test/fixtures/revoke.json";
import sheet from "../test/fixtures/reviews_csv.json";
import sheetUnreadable from "../test/fixtures/reviews_csv_unreadable.json";
import account from "../test/fixtures/settings_account.json";
import accountLangTr from "../test/fixtures/settings_account_lang_tr.json";
import accountMember from "../test/fixtures/settings_account_member.json";
import byCode from "../test/fixtures/token_by_code.json";
import byRefresh from "../test/fixtures/token_by_refresh.json";
import { fakeFetch, tabStorage, tokensOf, type Asked, type Recorded } from "../test/server";
import { createApi, publicGet, revokeRequest, tokenRequest } from "./client";
import { ApiProblem, Unreachable } from "./problem";
import type { InstallationList, Me, Meta } from "./types";

const BASE = "/api/v1";
const NOON = Date.parse("2026-12-06T12:00:00Z");

function signedIn(reply: (asked: Asked) => Recorded | Response, token: TokenRequest = vi.fn<TokenRequest>()) {
  const session = new Session(tabStorage(), token, { now: () => NOON });
  session.adopt(tokensOf(byCode));
  const { fetcher, asked } = fakeFetch(reply);
  return { api: createApi(BASE, session, fetcher), session, asked, token };
}

describe("the API client", () => {
  it("asks with the access token as a bearer, and never with a cookie", async () => {
    const { api, asked } = signedIn(() => me);
    const answered = await api.get<Me>("/me");
    expect(answered.login).toBe("octocat");
    expect(asked).toEqual([{
      method: "GET", path: "/api/v1/me", authorization: `Bearer ${byCode.body.access_token}`, ifMatch: null,
      credentials: "omit", body: undefined,
    }]);
  });

  it("leaves out a query value nobody gave", async () => {
    const { api, asked } = signedIn(() => installations);
    await api.get<InstallationList>("/installations", { query: { days: 30, repository: undefined } });
    expect(asked[0]?.path).toBe("/api/v1/installations?days=30");
  });

  it("refreshes once and asks again when the server says the token is dead", async () => {
    const token = vi.fn<TokenRequest>(async () => tokensOf(byRefresh));
    const { api, asked } = signedIn(
      (one) => (one.authorization === `Bearer ${byRefresh.body.access_token}` ? me : noToken), token);
    expect((await api.get<Me>("/me")).github_user_id).toBe(me.body.github_user_id);
    expect(asked.map((one) => one.authorization)).toEqual([
      `Bearer ${byCode.body.access_token}`, `Bearer ${byRefresh.body.access_token}`,
    ]);
    expect(token).toHaveBeenCalledTimes(1);
  });

  it("ends the sign-in when a refreshed token is refused too", async () => {
    const { api, session, asked } = signedIn(() => noToken, vi.fn<TokenRequest>(async () => tokensOf(byRefresh)));
    await expect(api.get("/me")).rejects.toMatchObject({ status: 401, code: "unauthenticated" });
    expect(asked).toHaveLength(2);
    expect(session.signedIn()).toBe(false);
  });

  it("throws a refusal as the problem the server named", async () => {
    const { api } = signedIn((one) => (one.path.endsWith("/999") ? missing : badRedirect));
    const notFound = await api.get("/installations/999").catch((thrown: unknown) => thrown);
    expect(notFound).toBeInstanceOf(ApiProblem);
    expect(notFound).toMatchObject({ status: 404, code: "not_found", requestId: missing.body.request_id });
    await expect(api.get("/anything")).rejects.toMatchObject({
      status: 400, code: "redirect_uri_not_allowed", detail: badRedirect.body.detail,
    });
  });

  it("names a refusal that is no problem document by its status, and reads how long to wait", async () => {
    const { api } = signedIn((one) => one.path.endsWith("/html")
      ? new Response("<html>bad gateway</html>", { status: 502, headers: { "content-type": "text/html" } })
      : new Response(JSON.stringify({ code: "github_unavailable", status: 503, fields: ["x"] }),
                     { status: 503, headers: { "content-type": "application/problem+json", "retry-after": "30" } }));
    await expect(api.get("/html")).rejects.toMatchObject({ status: 502, code: "http_502", retryAfterS: undefined });
    await expect(api.get("/busy")).rejects.toMatchObject({
      status: 503, code: "github_unavailable", retryAfterS: 30, extra: { fields: ["x"] },
    });
  });

  it("answers nothing for an answer with no body, and sends a body as JSON", async () => {
    const { api, asked } = signedIn(() => revoke);
    expect(await api.send("POST", "/auth/revoke")).toBeUndefined();
    await api.send("PATCH", "/installations/21/settings", { body: { lang: "tr" } });
    expect(asked.map((one) => [one.method, one.body])).toEqual([["POST", undefined], ["PATCH", { lang: "tr" }]]);
  });

  it("keeps the tag a read answered, and sends it back with the save made over it", async () => {
    const { api, asked } = signedIn((one) => (one.method === "GET" ? account : accountLangTr));
    const read = await api.read("/installations/21/settings");
    expect(read).toEqual({ value: account.body, tag: account.headers.etag });
    const saved = await api.write("PATCH", "/installations/21/settings", { body: { lang: "tr" }, ifMatch: read.tag });
    expect(saved).toEqual({ value: accountLangTr.body, tag: accountLangTr.headers.etag });
    expect(saved.tag).not.toBe(read.tag);
    expect(asked.map((one) => [one.method, one.ifMatch, one.body])).toEqual([
      ["GET", null, undefined], ["PATCH", account.headers.etag, { lang: "tr" }],
    ]);
  });

  it("reads no tag where the server gave none, and sends none with a save that has none", async () => {
    const { api, asked } = signedIn(() => accountMember);
    expect((await api.read("/installations/22/settings")).tag).toBeNull();
    await api.write("PATCH", "/installations/22/settings", { body: { lang: "tr" }, ifMatch: null });
    await api.write("DELETE", "/installations/22/key");
    expect(asked.map((one) => one.ifMatch)).toEqual([null, null, null]);
  });

  it("reads a file the server hands over as its text, with the name and the type the server gave", async () => {
    const { api, asked } = signedIn((one) => (one.path.includes("/22/") ? sheetUnreadable : sheet));
    const handed = await api.file("/installations/21/reviews.csv", { query: { days: 30, repository: undefined } });
    expect(handed).toEqual({ name: "diffox-reviews-21-30d.csv", text: sheet.text, type: "text/csv; charset=utf-8", scope: "ok" });
    expect(asked.map((one) => [one.method, one.path, one.authorization])).toEqual([
      ["GET", "/api/v1/installations/21/reviews.csv?days=30", `Bearer ${byCode.body.access_token}`],
    ]);
    // a refusal is the problem the server named, never an empty file
    await expect(api.file("/installations/22/reviews.csv")).rejects.toMatchObject({ status: 503, code: "github_unavailable", retryAfterS: 30 });
  });

  it("says the server could not be reached, and lets a cancelled request stay cancelled", async () => {
    const down = signedIn(() => { throw new TypeError("Failed to fetch"); });
    await expect(down.api.get("/me")).rejects.toBeInstanceOf(Unreachable);
    const cancelled = signedIn(() => { throw new DOMException("aborted", "AbortError"); });
    await expect(cancelled.api.get("/me")).rejects.toMatchObject({ name: "AbortError" });
  });

  it("tells the server of a sign-out with the token it was given, and nothing else", async () => {
    const { fetcher, asked } = fakeFetch(() => revoke);
    expect(await revokeRequest(BASE, fetcher)("the-token-in-hand")).toBeUndefined();
    expect(asked).toEqual([{
      method: "POST", path: "/api/v1/auth/revoke", authorization: "Bearer the-token-in-hand", ifMatch: null,
      credentials: "omit", body: undefined,
    }]);
  });

  it("asks the two requests nobody is signed in for without a bearer", async () => {
    const { fetcher, asked } = fakeFetch((one) => (one.path.endsWith("/meta") ? meta : byCode));
    expect((await publicGet<Meta>(BASE, "/meta", fetcher)).sign_in.provider).toBe("github");
    const sent = { grant_type: "refresh_token", refresh_token: byCode.body.refresh_token };
    expect(await tokenRequest(BASE, fetcher)(sent)).toEqual(byCode.body);
    expect(asked).toEqual([
      { method: "GET", path: "/api/v1/meta", authorization: null, ifMatch: null, credentials: "omit", body: undefined },
      { method: "POST", path: "/api/v1/auth/token", authorization: null, ifMatch: null, credentials: "omit", body: sent },
    ]);
  });
});
