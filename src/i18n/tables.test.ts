import { describe, expect, it } from "vitest";
import { LANGUAGES } from "./language";
import { tr } from "./tr";

/** Every language's table that is in the tree, by its language. Read from the files, so a language is checked from
 *  the day its file is written. */
const files = import.meta.glob<Record<string, Record<string, string>>>("./{en,de,fr,es,it}.ts", { eager: true });
const tables = Object.entries(files).map(([path, module]) => {
  const code = path.replace(/^\.\/|\.ts$/g, "");
  return [code, module[code]] as const;
});

/** The names a message takes a value for: `{name}` and `{name|one|other}` alike. */
const namesOf = (words: string) => [...new Set([...words.matchAll(/\{(\w+)(?:\|[^{}|]*\|[^{}|]*)?\}/g)].map((found) => found[1]))].sort();
/** What is left of a message once every well-formed `{name}` and `{name|one|other}` is taken out. */
const outside = (words: string) => words.replace(/\{\w+(?:\|[^{}|]*\|[^{}|]*)?\}/g, "");

describe("the console's words in every language", () => {
  it("has a table for every language but the one the screens are written in", () => {
    expect(tables.map(([code]) => code).sort()).toEqual(LANGUAGES.filter((code) => code !== "tr").sort());
    for (const [code, table] of tables) expect(table, code).toBeTypeOf("object");
  });

  it.each(tables)("%s names every message, and no other", (_code, table) => {
    expect(Object.keys(table ?? {}).sort()).toEqual(Object.keys(tr).sort());
  });

  it.each(tables)("%s takes the values the Turkish message takes, by the same names", (_code, table) => {
    const wrong = Object.entries(tr)
      .filter(([key, words]) => namesOf(words).join() !== namesOf(table?.[key] ?? "").join())
      .map(([key, words]) => `${key}: ${namesOf(words).join()} != ${namesOf(table?.[key] ?? "").join()}`);
    expect(wrong).toEqual([]);
  });

  it.each(tables)("%s leaves no brace that is not a value's", (_code, table) => {
    expect(Object.entries(table ?? {}).filter(([, words]) => /[{}]/.test(outside(words))).map(([key]) => key)).toEqual([]);
  });

  it.each(tables)("%s says something for every message that says something, and carries no Turkish letter", (_code, table) => {
    const silent = Object.entries(tr).filter(([key, words]) => words.trim() !== "" && (table?.[key] ?? "").trim() === "").map(([key]) => key);
    expect(silent).toEqual([]);
    // ş, ğ, ı and İ are in none of the five languages: a message carrying one was left as it was written
    expect(Object.entries(table ?? {}).filter(([, words]) => /[şğıİŞĞ]/.test(words)).map(([key]) => key)).toEqual([]);
  });

  it("names every category of a finding the console draws, in every language", async () => {
    const { CATEGORIES, categoryOf } = await import("../home/FindingBlock");
    // a category the console has no words for is written as the server names it
    expect(categoryOf("quantum")).toBe("quantum");
    for (const [code, table] of [["tr", tr] as const, ...tables]) {
      expect(CATEGORIES.filter((one) => !Object.hasOwn(table ?? {}, `category.${one}`)), code).toEqual([]);
    }
  });

  it("checks the Turkish table by the same reading (the positive control)", () => {
    expect(namesOf("{n} {n|review|reviews} in {repo}")).toEqual(["n", "repo"]);
    expect(outside("a {n} b {n|x|y} c")).toBe("a  b  c");
    expect(/[{}]/.test(outside("{n|one|other|more}"))).toBe(true);
    expect(Object.values(tr).some((words) => /[şğıİŞĞ]/.test(words))).toBe(true);
  });
});
