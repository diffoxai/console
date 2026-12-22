/**
 * How a message's words are filled in: `{name}` is replaced by its value, and `{name|one|other}` by the form the
 * language uses for that number ("{n} {n|review|reviews}"). WHICH NUMBERS ARE "ONE" IS THE LANGUAGE'S OWN RULE
 * (`Intl.PluralRules`): one alone in English, none and one in French. A language with a single form, as Turkish
 * after a number, writes no choice at all.
 *
 * A name no value was given for is left as written, so a missing value shows on the screen as what it is.
 */
const CHOICE = /\{(\w+)\|([^{}|]*)\|([^{}|]*)\}/g;
const NAME = /\{(\w+)\}/g;

export function say(words: string, values: Record<string, string | number>, language: string): string {
  const rules = new Intl.PluralRules(language);
  return words
    .replace(CHOICE, (whole: string, name: string, one: string, other: string) => {
      // A NAME NOTHING WAS GIVEN FOR IS NO NUMBER (`Number(undefined)`), and neither is one every object has: what an
      // object inherits is a function or an object, and those are no number either. So it is left as written below.
      const count = Number(values[name]);
      return Number.isFinite(count) ? (rules.select(count) === "one" ? one : other) : whole;
    })
    .replace(NAME, (whole: string, name: string) => (Object.hasOwn(values, name) ? String(values[name]) : whole));
}
