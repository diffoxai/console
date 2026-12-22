import type { Session, TokenRequest } from "../auth/session";
import { problemOf, Unreachable } from "./problem";
import type { TokenAnswer } from "./types";

/**
 * The console's requests to one server's API.
 *
 * NO COOKIE IS EVER SENT (`credentials: "omit"`): the API reads none, and a sign-in is the bearer token alone.
 * A REFUSAL IS THROWN AS WHAT IT IS: `ApiProblem` for an answer that said no, `Unreachable` for no answer. Neither
 * is ever turned into an empty result.
 */

export type Query = Record<string, string | number | undefined>;

/**
 * An answer with the tag the server gave it (`ETag`), `null` where it gave none. A SAVE SENDS THE TAG BACK
 * (`If-Match`), and the server refuses it (`412 precondition_failed`) when what is stored has moved since, so nothing is
 * ever saved over somebody else's change unseen. A reader who may not write is given no tag.
 */
export interface Tagged<T> {
  value: T;
  tag: string | null;
}

export type Write = "POST" | "PUT" | "PATCH" | "DELETE";

/** A file as the server handed it over: its text, its type, and the name its `Content-Disposition` gave (`null` for none). */
export interface Handed {
  name: string | null;
  text: string;
  type: string;
  /**
   * How well the reader's repositories were read for the file (`Diffox-Scope-State`, the `scope.state` a list says in
   * its body): `"cut"` where GitHub's list went on past what was read, so the file lacks what was not. `null` where the
   * server did not say, which is then not known: no file is called whole on the console's own word.
   */
  scope: string | null;
}

/** The file name a `Content-Disposition` header gives (`filename="…"`), or `null`. Only a plain name is taken: no
 *  path, so nothing the header says can name a place. */
export function fileNameOf(disposition: string | null): string | null {
  const named = /filename="([^"\\/]+)"/.exec(disposition ?? "");
  return named === null ? null : (named[1] ?? null);
}

export interface Api {
  get<T>(path: string, options?: { query?: Query; signal?: AbortSignal }): Promise<T>;
  send<T = void>(method: Write, path: string, options?: { body?: unknown; signal?: AbortSignal }): Promise<T>;
  /** A read that keeps the answer's tag, for something the screen may save over. */
  read<T>(path: string, options?: { signal?: AbortSignal }): Promise<Tagged<T>>;
  /** A file the server itself hands over (a sheet), with the name it gave it: read as text, never parsed here. */
  file(path: string, options?: { query?: Query }): Promise<Handed>;
  /** A save over what was read: `ifMatch` is the tag that read (or the last save) answered, left out where there is none. */
  write<T>(method: Write, path: string, options?: { body?: unknown; ifMatch?: string | null }): Promise<Tagged<T>>;
}

type Fetch = typeof fetch;

async function reach(fetcher: Fetch, url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetcher(url, { ...init, credentials: "omit" });
  } catch (failed) {
    if (failed instanceof DOMException && failed.name === "AbortError") throw failed;
    throw new Unreachable(failed);
  }
}

async function answered<T>(response: Response): Promise<T> {
  if (!response.ok) throw await problemOf(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

function address(base: string, path: string, query?: Query): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) if (value !== undefined) params.set(key, String(value));
  const tail = params.toString();
  return `${base}${path}${tail ? `?${tail}` : ""}`;
}

/** A request nobody needs to be signed in for (`GET /meta`). */
export function publicGet<T>(base: string, path: string, fetcher: Fetch = fetch): Promise<T> {
  return reach(fetcher, address(base, path), { headers: { Accept: "application/json" } }).then(answered<T>);
}

/** The server's token endpoint: a code or a refresh token for the two tokens. Sent without a bearer. */
export function tokenRequest(base: string, fetcher: Fetch = fetch): TokenRequest {
  return (body) => reach(fetcher, address(base, "/auth/token"), {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then(answered<TokenAnswer>);
}

/** Tells the server a sign-in is over, with the access token that names it. Resolves once the server answered. */
export type RevokeRequest = (accessToken: string) => Promise<void>;

/**
 * The server's sign-out. SENT WITH THE TOKEN IN HAND AND NO REFRESH FIRST: the server ends a sign-in for any access
 * token it issued, one that ran out included, so a sign-out never spends a refresh token and never waits on GitHub.
 */
export function revokeRequest(base: string, fetcher: Fetch = fetch): RevokeRequest {
  return (accessToken) => reach(fetcher, address(base, "/auth/revoke"), {
    method: "POST",
    headers: { Accept: "application/json", Authorization: `Bearer ${accessToken}` },
  }).then(answered<void>);
}

/** The signed-in requests: each carries the session's access token. */
export function createApi(base: string, session: Session, fetcher: Fetch = fetch): Api {
  async function reply(method: string, path: string, options: {
    query?: Query; body?: unknown; ifMatch?: string | null; signal?: AbortSignal;
  } = {}): Promise<Response> {
    const call = (token: string) => reach(fetcher, address(base, path, options.query), {
      method,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
        ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(typeof options.ifMatch === "string" ? { "If-Match": options.ifMatch } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });
    const first = await session.accessToken();
    let response = await call(first);
    if (response.status === 401) {
      // THE TOKEN DIED BEFORE ITS TIME (the sign-in was ended elsewhere, or the clocks disagree): one refresh and
      // one more try, saying which token was refused so another tab's newer one is used and not spent again. A
      // second 401 is the server saying this sign-in is over.
      response = await call(await session.refresh(first));
      if (response.status === 401) session.clear();
    }
    return response;
  }
  async function tagged<T>(response: Response): Promise<Tagged<T>> {
    return { value: await answered<T>(response), tag: response.headers.get("etag") };
  }
  return {
    get: <T>(path: string, options?: { query?: Query; signal?: AbortSignal }) =>
      reply("GET", path, options).then((response) => answered<T>(response)),
    send: <T>(method: Write, path: string, options?: { body?: unknown; signal?: AbortSignal }) =>
      reply(method, path, options).then((response) => answered<T>(response)),
    read: <T>(path: string, options?: { signal?: AbortSignal }) =>
      reply("GET", path, options).then((response) => tagged<T>(response)),
    write: <T>(method: Write, path: string, options?: { body?: unknown; ifMatch?: string | null }) =>
      reply(method, path, options).then((response) => tagged<T>(response)),
    file: async (path: string, options?: { query?: Query }) => {
      const response = await reply("GET", path, options);
      if (!response.ok) throw await problemOf(response);
      return {
        name: fileNameOf(response.headers.get("content-disposition")), text: await response.text(),
        type: response.headers.get("content-type") ?? "application/octet-stream",
        scope: response.headers.get("diffox-scope-state"),
      };
    },
  };
}
