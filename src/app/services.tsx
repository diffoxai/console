import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import { createApi, publicGet, revokeRequest, tokenRequest, type Api, type RevokeRequest } from "../api/client";
import type { Meta } from "../api/types";
import { Session, SESSION_KEY, type KeyValue, type Lock, type TokenRequest } from "../auth/session";
import { browserSystemTheme, type Choices, type SystemTheme } from "./theme";

/** Everything the screens reach the outside world through. A test passes its own. */
export interface Services {
  /** The server's API, without a trailing slash: `/api/v1` on the console's own origin. */
  apiBase: string;
  session: Session;
  api: Api;
  /** What this server is (`GET /meta`), asked without a token. */
  meta(): Promise<Meta>;
  token: TokenRequest;
  revoke: RevokeRequest;
  /** The tab's own storage: where a sign-in in flight waits for its return. */
  tab: KeyValue;
  /** The console address the server sends a person back to from GitHub. It must be on the server's console origins. */
  redirectUri: string;
  /** Leaves the console for another address: the server's sign-in. */
  leave(url: string): void;
  /** The person's own choices (their theme), kept in the browser for every tab. */
  choices: Choices;
  /** What the person's system shows, for somebody who chose to follow it. */
  system: SystemTheme;
  /** How long the console waits between two reads of an answer that is still being written. A test gives a short one. */
  answerPollMs?: number;
  /** How long the search waits after the last key before it asks. A test gives none. */
  searchWaitMs?: number;
  /** Puts words on the person's clipboard, at their press. The browser's own outside a test. */
  copy?: (text: string) => Promise<void>;
  /** Hands the person a file to keep, at their press. The browser's own download outside a test. */
  save?: (name: string, text: string, type: string) => void;
}

/** The name every tab's refresh takes its turn under. */
export const REFRESH_LOCK = "diffox.console.refresh";

/** The browser's own lock across tabs, where it has one; a browser without it takes turns inside each tab alone. */
function browserLock(): Lock | undefined {
  if (typeof navigator === "undefined" || navigator.locks === undefined) return undefined;
  return (run) => navigator.locks.request(REFRESH_LOCK, run) as ReturnType<typeof run>;
}

/** The console's services in a browser, for the server at `apiBase`. */
export function browserServices(apiBase: string = import.meta.env.VITE_API_BASE ?? "/api/v1"): Services {
  const token = tokenRequest(apiBase);
  const session = new Session(window.localStorage, token, { lock: browserLock() });
  // ANOTHER TAB SIGNED IN OR OUT: the browser says so to every tab but the one that did it.
  window.addEventListener("storage", (event) => {
    if (event.storageArea === window.localStorage && (event.key === SESSION_KEY || event.key === null)) session.settle();
  });
  return {
    apiBase,
    session,
    api: createApi(apiBase, session),
    meta: () => publicGet<Meta>(apiBase, "/meta"),
    token,
    revoke: revokeRequest(apiBase),
    tab: window.sessionStorage,
    redirectUri: new URL(`${import.meta.env.BASE_URL}signed-in`, window.location.origin).toString(),
    leave: (url) => window.location.assign(url),
    choices: window.localStorage,
    system: browserSystemTheme(),
  };
}

const Context = createContext<Services | null>(null);

export function ServicesProvider({ services, children }: { services: Services; children: ReactNode }) {
  return <Context.Provider value={services}>{children}</Context.Provider>;
}

export function useServices(): Services {
  const services = useContext(Context);
  if (services === null) throw new Error("useServices is called outside ServicesProvider");
  return services;
}

/** Whether this browser holds a sign-in, kept current as it begins and ends. */
export function useSignedIn(): boolean {
  const { session } = useServices();
  return useSyncExternalStore(session.subscribe, () => session.signedIn());
}
