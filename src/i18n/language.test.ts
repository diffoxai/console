import { describe, expect, it } from "vitest";
import { chosen, DEFAULT_LANGUAGE, keepLanguage, language, LANGUAGE_KEY, LANGUAGE_NAMES, LANGUAGES, setLanguage, storedLanguage } from "./language";
import { dayOf, dayWithYear, ofThem, percent, toThem } from "./numbers";
import { say } from "./say";

describe("which language a reader gets", () => {
  it("is the one they chose here, before anything their browser prefers", () => {
    expect(chosen("de", ["tr-TR", "en"])).toBe("de");
    expect(chosen("tr", [])).toBe("tr");
  });

  it("is otherwise the first of their browser's preferences the console speaks, by the language alone", () => {
    expect(chosen(null, ["tr-TR", "en-US"])).toBe("tr");
    expect(chosen(null, ["de-AT"])).toBe("de");
    expect(chosen(null, ["FR-ca"])).toBe("fr");
    // a preference the console does not speak is passed over, never guessed at
    expect(chosen(null, ["ja-JP", "pt-BR", "it"])).toBe("it");
  });

  it("is English where nothing says otherwise, and for a stored choice that is no language of the console's", () => {
    expect(DEFAULT_LANGUAGE).toBe("en");
    expect(chosen(null, [])).toBe("en");
    expect(chosen(null, ["ja", "zh-Hant"])).toBe("en");
    expect(chosen("klingon", ["ja"])).toBe("en");
    expect(chosen("", ["tr"])).toBe("tr");
    expect(chosen("constructor", ["tr"])).toBe("tr");
  });

  it("names each language as its own readers do, and the document as what it speaks", () => {
    expect(Object.keys(LANGUAGE_NAMES).sort()).toEqual([...LANGUAGES].sort());
    expect(LANGUAGE_NAMES.de).toBe("Deutsch");
    setLanguage("fr");
    expect(language()).toBe("fr");
    expect(document.documentElement.lang).toBe("fr");
  });

  it("keeps a choice in the browser, and reads a store that cannot be read as no choice", () => {
    const kept = new Map<string, string>();
    const store = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
    expect(storedLanguage(store)).toBeNull();
    keepLanguage(store, "es");
    expect(kept.get(LANGUAGE_KEY)).toBe("es");
    expect(storedLanguage(store)).toBe("es");
    const closed = { getItem: () => { throw new Error("closed"); }, setItem: () => { throw new Error("full"); } };
    expect(storedLanguage(closed)).toBeNull();
    expect(() => keepLanguage(closed, "es")).not.toThrow();
  });
});

describe("how a message is filled in", () => {
  it("puts each value where its name is, and leaves a name nothing was given for as written", () => {
    expect(say("{n} of {whole} in {repo}", { n: 3, whole: 9, repo: "acme/api" }, "en")).toBe("3 of 9 in acme/api");
    expect(say("{n} of {whole}", { n: 3 }, "en")).toBe("3 of {whole}");
    // a value named like something every object has is still only what was given
    expect(say("{constructor} {toString}", {}, "en")).toBe("{constructor} {toString}");
  });

  it("picks the form the language uses for the number", () => {
    const reviews = "{n} {n|review|reviews}";
    expect([0, 1, 2, 21].map((n) => say(reviews, { n }, "en"))).toEqual(["0 reviews", "1 review", "2 reviews", "21 reviews"]);
    // French says none as it says one
    const constats = "{n} {n|constat|constats}";
    expect([0, 1, 2].map((n) => say(constats, { n }, "fr"))).toEqual(["0 constat", "1 constat", "2 constats"]);
    expect([0, 1, 2].map((n) => say("{n} {n|Befund|Befunde}", { n }, "de"))).toEqual(["0 Befunde", "1 Befund", "2 Befunde"]);
  });

  it("reads a number that arrived as text, and leaves a choice by something that is no number as written", () => {
    expect(say("{part} {part|was|were} fixed", { part: "1" }, "en")).toBe("1 was fixed");
    expect(say("{part} {part|was|were} fixed", { part: "13" }, "en")).toBe("13 were fixed");
    expect(say("{who} {who|is|are} here", { who: "mona" }, "en")).toBe("mona {who|is|are} here");
    expect(say("{n|one|other}", {}, "en")).toBe("{n|one|other}");
    // nor by a name every object has, which was never given
    expect(say("{constructor|one|other} {valueOf|one|other} {__proto__|one|other}", {}, "en"))
      .toBe("{constructor|one|other} {valueOf|one|other} {__proto__|one|other}");
  });

  it("chooses by one name and fills another in the same message", () => {
    expect(say("{n} {n|change|changes} by {people} {people|person|people}", { n: 1, people: 4 }, "en")).toBe("1 change by 4 people");
  });
});

describe("the console's numbers in the other languages", () => {
  it("leaves the 'of them' to the sentence, where Turkish puts it on the number", () => {
    setLanguage("tr");
    expect([ofThem(13), toThem(14)]).toEqual(["13’ü", "14’üne"]);
    for (const code of LANGUAGES.filter((one) => one !== "tr")) {
      setLanguage(code);
      expect([ofThem(13), toThem(14), ofThem(0)], code).toEqual(["13", "14", "0"]);
    }
  });

  it("writes a whole percent as each language does", () => {
    const written = Object.fromEntries(LANGUAGES.map((code) => {
      setLanguage(code);
      return [code, percent(57).replace(new RegExp("[\\u00a0\\u202f]", "g"), " ")];
    }));
    expect(written).toEqual({ en: "57%", tr: "%57", de: "57 %", fr: "57 %", es: "57 %", it: "57%" });
    setLanguage("en");
    expect([percent(0), percent(100)]).toEqual(["0%", "100%"]);
  });

  it("writes a day in the language's own order and month, off the date's own digits", () => {
    const written = Object.fromEntries(LANGUAGES.map((code) => {
      setLanguage(code);
      return [code, [dayOf("2026-11-10"), dayWithYear("2026-11-10")]];
    }));
    expect(written).toEqual({
      en: ["Nov 10", "Nov 10, 2026"], tr: ["10 Kas", "10 Kas 2026"], de: ["10. Nov.", "10. Nov. 2026"],
      fr: ["10 nov.", "10 nov. 2026"], es: ["10 nov", "10 nov 2026"], it: ["10 nov", "10 nov 2026"],
    });
    setLanguage("en");
    // a day no month has is still written with the digits it came with, never rolled into the next month
    expect(dayOf("2026-02-31")).toBe("Feb 31");
    expect([dayOf(""), dayOf("2026-13-01"), dayOf("today"), dayOf("2026-11-1x")]).toEqual(["", "2026-13-01", "today", "2026-11-1x"]);
    // a year that is no year is left out, and the day still said
    expect(dayWithYear("x-11-10")).toBe("Nov 10");
  });
});
