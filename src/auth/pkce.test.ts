import { describe, expect, it } from "vitest";
import { challengeOf, randomText, UNRESERVED } from "./pkce";

describe("PKCE", () => {
  it("makes the challenge RFC 7636's own example makes", async () => {
    // Appendix B of the RFC: this verifier, this challenge.
    expect(await challengeOf("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"))
      .toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });

  it("draws text of the length asked from the unreserved characters alone", () => {
    const text = randomText(64);
    expect(text).toHaveLength(64);
    expect([...text].every((character) => UNRESERVED.includes(character))).toBe(true);
    expect(randomText(64)).not.toBe(text);
  });

  it("throws away a byte that would favour the first characters, and draws again", () => {
    // 66 characters fit 3 whole times in 256, so 198 to 255 are thrown away: with them kept, 255 would read as the
    // character at 255 % 66 = 57.
    const draws = [new Uint8Array([255, 198, 0]), new Uint8Array([65, 66])];
    const text = randomText(3, (bytes) => {
      const next = draws.shift();
      if (next === undefined) throw new Error("asked for more bytes than the test has");
      bytes.set(next.subarray(0, bytes.length));
      return bytes;
    });
    expect(text).toBe(UNRESERVED[0]! + UNRESERVED[65]! + UNRESERVED[0]!);
  });
});
