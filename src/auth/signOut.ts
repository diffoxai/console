import type { RevokeRequest } from "../api/client";
import type { Session } from "./session";

/**
 * Ends the sign-in: the server is told with the access token in hand, so the tokens stop working everywhere, and
 * this browser forgets them either way. A server that cannot be told now is not a reason to keep a person signed in
 * here; the tokens then end on their own within their lifetime.
 */
export async function signOut(revoke: RevokeRequest, session: Session): Promise<void> {
  const token = session.lastAccessToken();
  try {
    if (token !== undefined) await revoke(token);
  } catch {
    // the browser still signs out
  }
  session.clear();
}
