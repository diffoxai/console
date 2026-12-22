/**
 * WHERE A SCREEN BROKE, AS A PATTERN AND NEVER AS AN ADDRESS: what a crash report names (`Crash`), so that nothing a
 * person was looking at — an account's id, a review, a repository, somebody's login — leaves the browser in it. Only the
 * console's own route words pass as they are; every other part of the address is named by what it is (`:id`, `:review`,
 * `:owner`, `:name`, `:login`, `:conversation`) or, where nothing says what it is, `:part`. The server keeps nothing else
 * (`crash_reports._SCREEN`: a part is a lower-case word or a `:name`).
 */
const WORDS = new Set(["a", "home", "reviews", "findings", "security", "repos", "team", "log", "costs", "settings",
                       "ask", "conversations", "sign-in", "signed-in"]);
/** The names of the parts that follow a route word, in order: `/a/21` is an account, `/repos/o/n` a repository. */
const AFTER: Record<string, readonly string[]> = {
  a: [":id"], reviews: [":review"], repos: [":owner", ":name"], team: [":login"], ask: [":conversation"],
};

export function screenOf(pathname: string): string {
  const parts = pathname.split("/").filter((part) => part !== "");
  const named: string[] = [];
  let expecting: string[] = [];
  for (const part of parts) {
    const next = expecting.shift();
    if (next !== undefined) {
      named.push(next);
      continue;
    }
    if (WORDS.has(part)) {
      named.push(part);
      expecting = [...(AFTER[part] ?? [])];
    } else {
      named.push(":part");
    }
  }
  return `/${named.join("/")}`;
}

/** The account an address is drawn for (`/a/21/…`), which a report names so the operator can find it; `null` elsewhere. */
export function accountOf(pathname: string): number | null {
  const at = /^\/a\/(\d+)(?:\/|$)/.exec(pathname);
  return at === null ? null : Number(at[1]);
}
