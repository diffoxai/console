import { ApiProblem } from "../api/problem";
import type { TokenAnswer } from "../api/types";
import { challengeOf, randomText } from "./pkce";
import type { KeyValue, Session, TokenRequest } from "./session";

/**
 * Signing in: OAuth 2.1's authorization code with PKCE, the server its own authorization server.
 * 1. `begin` keeps a state and a verifier in this tab and sends the person to the server's `/auth/authorize`.
 * 2. The server sends them through GitHub and back to `redirectUri` with a one-time `code`, or an `error`.
 * 3. `finish` checks the state is the one this tab kept, and trades the code and the verifier for the two tokens.
 */

/**
 * The storage key the sign-in in flight is kept under, between leaving for GitHub and coming back. IN THE TAB'S OWN
 * STORAGE, unlike the sign-in itself: the server sends the person back to the tab that left, and no other tab has
 * any use for its verifier.
 */
export const PENDING_KEY = "diffox.console.signin";

/** The server takes a state of 16 to 512 unreserved characters and a verifier of 43 to 128. */
const STATE_LENGTH = 32;
const VERIFIER_LENGTH = 64;

interface Pending {
  state: string;
  verifier: string;
  /** The console path the person asked for before they were sent to sign in. */
  returnTo: string;
}

/**
 * How a return from the server ended:
 * - `signed_in`: the tokens are held, go to `returnTo`;
 * - `declined`: the person said no at GitHub;
 * - `unavailable`: GitHub did not complete, or the server could not be reached: try again;
 * - `not_started`: this tab started no sign-in this return answers (a stale link, another tab's, or a forgery);
 * - `refused`: the server would not trade the code.
 */
export type Outcome =
  | { kind: "signed_in"; returnTo: string }
  | { kind: "declined" | "unavailable" | "not_started" | "refused" };

/** A console path is one of ours only when it is a plain absolute path: never another site's address. */
export function safeReturn(path: string | null | undefined): string {
  return typeof path === "string" && /^\/(?![/\\])/.test(path) ? path : "/";
}

/** Step 1: the address to send the person to. The state and the verifier stay in this tab. */
export async function begin(
  storage: KeyValue,
  where: { authorizeUrl: string; redirectUri: string; returnTo: string },
): Promise<string> {
  const pending: Pending = {
    state: randomText(STATE_LENGTH), verifier: randomText(VERIFIER_LENGTH), returnTo: safeReturn(where.returnTo),
  };
  storage.setItem(PENDING_KEY, JSON.stringify(pending));
  const query = new URLSearchParams({
    redirect_uri: where.redirectUri,
    state: pending.state,
    code_challenge: await challengeOf(pending.verifier),
    code_challenge_method: "S256",
  });
  return `${where.authorizeUrl}?${query.toString()}`;
}

function taken(storage: KeyValue): Pending | undefined {
  const raw = storage.getItem(PENDING_KEY);
  storage.removeItem(PENDING_KEY);
  if (raw === null) return undefined;
  try {
    const kept = JSON.parse(raw) as Partial<Pending>;
    if (typeof kept.state === "string" && typeof kept.verifier === "string" && typeof kept.returnTo === "string") {
      return { state: kept.state, verifier: kept.verifier, returnTo: kept.returnTo };
    }
  } catch {
    // damaged: no sign-in was started
  }
  return undefined;
}

/**
 * Step 3, for the query the server sent the person back with. THE SIGN-IN IN FLIGHT IS TAKEN OUT OF STORAGE BEFORE
 * ANYTHING ELSE, so a return is answered once: a one-time code presented twice ends the whole sign-in at the server.
 */
export async function finish(
  storage: KeyValue,
  session: Session,
  token: TokenRequest,
  returned: { query: URLSearchParams; redirectUri: string },
): Promise<Outcome> {
  const pending = taken(storage);
  const state = returned.query.get("state");
  if (pending === undefined || state === null || state !== pending.state) return { kind: "not_started" };
  const error = returned.query.get("error");
  if (error === "access_denied") return { kind: "declined" };
  if (error !== null) return { kind: "unavailable" };
  const code = returned.query.get("code");
  if (code === null || code === "") return { kind: "not_started" };
  let answer: TokenAnswer;
  try {
    answer = await token({
      grant_type: "authorization_code", code, code_verifier: pending.verifier, redirect_uri: returned.redirectUri,
    });
  } catch (failed) {
    // THE SERVER'S OWN NO IS `refused`; no answer at all is `unavailable`, which a second try may mend.
    return { kind: failed instanceof ApiProblem ? "refused" : "unavailable" };
  }
  session.adopt(answer);
  return { kind: "signed_in", returnTo: pending.returnTo };
}
