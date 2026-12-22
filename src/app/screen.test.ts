import { describe, expect, it } from "vitest";
import { accountOf, screenOf } from "./screen";

/** The server's own test of a screen (`crash_reports._SCREEN`): a part is a lower-case word or a `:name`. */
const KEPT = /^\/(?:(?::[a-z]+|[a-z][a-z-]*)(?:\/(?::[a-z]+|[a-z][a-z-]*))*)?$/;

describe("where a screen broke", () => {
  it("is the route's pattern, never the address: no account, review, repository or login leaves in it", () => {
    const said: [string, string][] = [
      ["/", "/"],
      ["/sign-in", "/sign-in"],
      ["/a/21", "/a/:id"],
      ["/a/21/home", "/a/:id/home"],
      ["/a/21/reviews/9f8e7d6c5b4a", "/a/:id/reviews/:review"],
      ["/a/187759107/repos/acme/payments-api", "/a/:id/repos/:owner/:name"],
      ["/a/21/team/octocat", "/a/:id/team/:login"],
      ["/a/21/ask/4012", "/a/:id/ask/:conversation"],
      ["/a/21/costs", "/a/:id/costs"],
      ["/a/21/Something/else-9", "/a/:id/:part/:part"],
      ["/octocat", "/:part"],
    ];
    expect(said.map(([address]) => screenOf(address))).toEqual(said.map(([, pattern]) => pattern));
    for (const [address] of said) expect(screenOf(address)).toMatch(KEPT);
    for (const secret of ["187759107", "9f8e7d6c5b4a", "payments-api", "octocat", "4012", "Something"]) {
      expect(said.map(([address]) => screenOf(address)).join(" ")).not.toContain(secret);
    }
  });

  it("names the account an address is drawn for, and none elsewhere", () => {
    expect([accountOf("/a/21/home"), accountOf("/a/21"), accountOf("/"), accountOf("/a/x/home"), accountOf("/ab/21")])
      .toEqual([21, 21, null, null, null]);
  });
});
