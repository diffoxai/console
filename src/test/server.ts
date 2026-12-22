import { vi } from "vitest";
import type { TokenAnswer } from "../api/types";

/** One recorded answer (`fixtures/README.md`). */
export interface Recorded {
  status: number;
  headers: Record<string, unknown>;
  body?: unknown;
  /** The answer's text as it was, for one that is no JSON (a sheet). */
  text?: string;
}

/** A recorded answer as the `Response` a browser would hand the console. */
export function answer(recorded: Recorded): Response {
  const headers = new Headers();
  for (const [name, value] of Object.entries(recorded.headers)) if (typeof value === "string") headers.set(name, value);
  // an answer with no body at all (a 204) is recorded with an empty text, and is built with none
  const sent = recorded.text !== undefined && recorded.text !== "" ? recorded.text
    : recorded.body === undefined ? null : JSON.stringify(recorded.body);
  return new Response(sent, { status: recorded.status, headers });
}

/** The tokens a recorded token answer gave. */
export function tokensOf(recorded: Recorded): TokenAnswer {
  return recorded.body as TokenAnswer;
}

export interface Asked {
  method: string;
  /** The path and query, without the origin. */
  path: string;
  authorization: string | null;
  /** The tag a save was sent over (`If-Match`), `null` for a request that sent none. */
  ifMatch: string | null;
  credentials: RequestCredentials | undefined;
  body: unknown;
}

/**
 * A `fetch` that answers from `reply` and keeps what it was asked. `reply` may throw, as a network that is down does,
 * and may hand back a promise, as a server that has not answered yet does: the read stays on its way until it settles.
 */
export function fakeFetch(reply: (asked: Asked) => Recorded | Response | Promise<Recorded | Response>) {
  const asked: Asked[] = [];
  const fetcher = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input), "https://console.test");
    const one: Asked = {
      method: init.method ?? "GET",
      path: `${url.pathname}${url.search}`,
      authorization: new Headers(init.headers).get("authorization"),
      ifMatch: new Headers(init.headers).get("if-match"),
      credentials: init.credentials,
      body: typeof init.body === "string" ? JSON.parse(init.body) : undefined,
    };
    asked.push(one);
    const replied = await reply(one);
    return replied instanceof Response ? replied : answer(replied);
  });
  return { fetcher: fetcher as unknown as typeof fetch, asked };
}

/** Storage as a tab has it, for a test that wants its own. */
export function tabStorage(): Storage {
  const kept = new Map<string, string>();
  return {
    get length() { return kept.size; },
    clear: () => kept.clear(),
    getItem: (key) => kept.get(key) ?? null,
    key: (index) => [...kept.keys()][index] ?? null,
    removeItem: (key) => void kept.delete(key),
    setItem: (key, value) => void kept.set(key, value),
  };
}
