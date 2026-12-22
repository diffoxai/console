/**
 * PKCE (RFC 7636) for the console's sign-in: a random verifier this browser keeps, and the S256 challenge the
 * server is shown first. The server refuses any other shape (`code_challenge_method=S256`, a 43-character challenge,
 * a verifier and a state of RFC 3986's unreserved characters).
 */

/** RFC 3986's unreserved characters: what a verifier and a state may be made of. */
export const UNRESERVED = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";

/** Fills an array with random bytes, as `crypto.getRandomValues` does. A test passes its own. */
export type RandomBytes = (bytes: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer>;

const systemRandom: RandomBytes = (bytes) => crypto.getRandomValues(bytes);

/**
 * `length` random unreserved characters. EVERY CHARACTER IS EQUALLY LIKELY: a byte past the last whole multiple of
 * the alphabet is thrown away and drawn again, because `byte % 66` alone would favour the first 58 characters.
 */
export function randomText(length: number, random: RandomBytes = systemRandom): string {
  const ceiling = 256 - (256 % UNRESERVED.length);
  let text = "";
  while (text.length < length) {
    for (const byte of random(new Uint8Array(length - text.length))) {
      if (byte < ceiling) text += UNRESERVED[byte % UNRESERVED.length];
    }
  }
  return text;
}

/** The S256 challenge of a verifier: its SHA-256, in base64url without padding. */
export async function challengeOf(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  let binary = "";
  for (const byte of new Uint8Array(digest)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
