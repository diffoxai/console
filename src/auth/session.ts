import { ApiProblem } from "../api/problem";
import type { TokenAnswer } from "../api/types";

/**
 * The console's sign-in: the two opaque tokens the server gave it.
 *
 * ONE SIGN-IN FOR THE WHOLE BROWSER: both tokens
 * live in the browser's storage for this origin (`localStorage`), every tab reads the same pair, and signing out in
 * one tab signs out all of them. It lasts until the person signs out or the server's own time for it passes.
 *
 * WHY NOT A SIGN-IN PER TAB. A refresh token is spent on its first use, and the server ends the whole sign-in when
 * one is presented twice. A tab's own storage is COPIED into a duplicated tab, and a token kept only in memory makes
 * every reload spend one: both presented a spent token sooner or later, the person landed at the door, and the
 * server recorded a token reuse that was nobody's theft.
 *
 * SO A REFRESH TOKEN IS SPENT ONCE, WHOEVER ASKS. Inside a tab every caller waits on one refresh (`refreshing`);
 * across tabs a refresh takes the browser's lock first (`Lock`) and then reads the storage again, because the tab
 * before it in the queue has usually just done the work.
 *
 * WHAT THIS DOES NOT COVER: an answer to a refresh that never arrives (the page is closed mid-request, the network
 * drops it). The server has spent the token and the browser still holds it, so the next refresh ends the sign-in.
 * Only the server could forgive that.
 */

/** The storage key the sign-in is kept under. */
export const SESSION_KEY = "diffox.console.session";

/** How long before its end an access token is treated as spent, so a request does not leave with a dying one. */
export const EARLY_MS = 30_000;

/** The longest wait a browser's timer takes. */
const TIMER_MOST_MS = 2 ** 31 - 1;

/** Asks the server's token endpoint; resolves with its answer or rejects with what refused it. */
export type TokenRequest = (body: Record<string, string>) => Promise<TokenAnswer>;

/** The slice of `Storage` the console uses. */
export type KeyValue = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Runs `run` when no other tab is inside the same lock, and gives its answer. */
export type Lock = <T>(run: () => Promise<T>) => Promise<T>;

/** Calls `run` after `ms`. Returns the function that calls it off. */
export type Later = (run: () => void, ms: number) => () => void;

export interface SessionOptions {
  now?: () => number;
  /** The lock every tab's refresh takes. Without one, only this tab's callers take turns. */
  lock?: Lock;
  later?: Later;
}

interface Kept {
  /** `until` is when the server stops taking it, by this browser's clock, in milliseconds. */
  access: { token: string; until: number };
  /** `expiresAt` is RFC 3339: when the server stops taking it. */
  refresh: { token: string; expiresAt: string };
}

const alone: Lock = (run) => run();
const timer: Later = (run, ms) => {
  const id = setTimeout(run, ms);
  return () => clearTimeout(id);
};

export class Session {
  private refreshing: Promise<string> | undefined;
  /** Whether the listeners were last told there is a sign-in. */
  private said: boolean;
  private callOff: (() => void) | undefined;
  private readonly listeners = new Set<() => void>();
  private readonly now: () => number;
  private readonly lock: Lock;
  private readonly later: Later;

  constructor(
    private readonly storage: KeyValue,
    private readonly token: TokenRequest,
    options: SessionOptions = {},
  ) {
    this.now = options.now ?? (() => Date.now());
    this.lock = options.lock ?? alone;
    this.later = options.later ?? timer;
    this.said = this.signedIn();
    this.arm();
  }

  /** Whether this browser holds a sign-in the server may still take. */
  signedIn(): boolean {
    return this.kept() !== undefined;
  }

  /** Calls `listener` whenever the sign-in begins or ends. Returns the function that stops it. */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /**
   * Reads the sign-in again, and tells the listeners if it began or ended since they were last told. Called after
   * every change this tab makes, when another tab changes the storage, and when the sign-in's own time passes: a
   * sign-in that ends by the clock ends as loudly as one the server refused.
   */
  settle = (): void => {
    const is = this.signedIn();
    if (!is) this.storage.removeItem(SESSION_KEY);
    this.arm();
    if (is === this.said) return;
    this.said = is;
    for (const listener of this.listeners) listener();
  };

  /** Takes the tokens a sign-in or a refresh was given. */
  adopt(answer: TokenAnswer): void {
    this.storage.setItem(SESSION_KEY, JSON.stringify({
      access: { token: answer.access_token, until: this.now() + answer.expires_in * 1000 },
      refresh: { token: answer.refresh_token, expiresAt: answer.refresh_expires_at },
    } satisfies Kept));
    this.settle();
  }

  /** Forgets the sign-in in this browser. The server is told separately (`signOut.ts`). */
  clear(): void {
    this.storage.removeItem(SESSION_KEY);
    this.settle();
  }

  /**
   * The access token last held, WHETHER OR NOT IT STILL WORKS: what a sign-out presents, because the server ends a
   * sign-in for any access token it issued, one that ran out included.
   */
  lastAccessToken(): string | undefined {
    return this.read()?.access.token;
  }

  /**
   * An access token the server will take, refreshed first when the one held is about to end.
   * Rejects with `ApiProblem(401, "unauthenticated")` when there is no sign-in to refresh.
   */
  accessToken(): Promise<string> {
    const kept = this.kept();
    if (kept !== undefined && this.fresh(kept)) return Promise.resolve(kept.access.token);
    return this.refresh();
  }

  /**
   * Trades the refresh token for a new pair, ONCE: for every caller in this tab, and for every tab. `dead` is an
   * access token the server has just refused although the clock said it was good; without it the clock decides.
   *
   * A refusal of the token itself (any 400 or 401: `invalid_grant`, `github_session_revoked`) ENDS THE SIGN-IN here.
   * Anything else (the server or GitHub not answering) leaves it, because a person is not signed out for a failure
   * that was not theirs.
   */
  refresh(dead?: string): Promise<string> {
    if (this.refreshing !== undefined) return this.refreshing;
    const attempt = this.lock(async () => {
      const kept = this.kept();
      if (kept === undefined) {
        this.clear();
        throw new ApiProblem(401, "unauthenticated");
      }
      // THE TAB BEFORE THIS ONE IN THE QUEUE MAY HAVE DONE THE WORK: the pair in storage is then new, and spending
      // its refresh token again would only be waste. The token the server refused is never handed back.
      if (kept.access.token !== dead && this.fresh(kept)) return kept.access.token;
      try {
        const answer = await this.token({ grant_type: "refresh_token", refresh_token: kept.refresh.token });
        this.adopt(answer);
        return answer.access_token;
      } catch (refused) {
        if (refused instanceof ApiProblem && (refused.status === 400 || refused.status === 401)) this.clear();
        throw refused;
      }
    }).finally(() => {
      this.refreshing = undefined;
    });
    this.refreshing = attempt;
    return attempt;
  }

  private fresh(kept: Kept): boolean {
    return kept.access.until - EARLY_MS > this.now();
  }

  /** What the storage holds, if it is a sign-in of ours at all. */
  private read(): Kept | undefined {
    const raw = this.storage.getItem(SESSION_KEY);
    if (raw === null) return undefined;
    try {
      const kept = JSON.parse(raw) as Partial<Kept> | null;
      if (typeof kept?.access?.token === "string" && typeof kept.access.until === "number"
          && typeof kept.refresh?.token === "string" && typeof kept.refresh.expiresAt === "string") {
        return { access: kept.access, refresh: kept.refresh };
      }
    } catch {
      // not ours, or damaged: no sign-in
    }
    return undefined;
  }

  /** The sign-in the server may still take: what is held, while its refresh token's own time has not passed. */
  private kept(): Kept | undefined {
    const kept = this.read();
    return kept !== undefined && Date.parse(kept.refresh.expiresAt) > this.now() ? kept : undefined;
  }

  /** Sets the one timer that ends the sign-in at its own time, for a tab nobody touches until then. */
  private arm(): void {
    this.callOff?.();
    this.callOff = undefined;
    const kept = this.kept();
    if (kept === undefined) return;
    const left = Date.parse(kept.refresh.expiresAt) - this.now();
    this.callOff = this.later(this.settle, Math.min(Math.max(left, 0), TIMER_MOST_MS));
  }
}
