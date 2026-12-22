import { language } from "./language";

/** How Turkish says "of them" after a number, by how the number is read aloud: 6’sı, 9’u, 13’ü, 20’si, 100’ü. */
const ONES: Record<number, string> = { 1: "i", 2: "si", 3: "ü", 4: "ü", 5: "i", 6: "sı", 7: "si", 8: "i", 9: "u" };
const TENS: Record<number, string> = { 1: "u", 2: "si", 3: "u", 4: "ı", 5: "si", 6: "ı", 7: "i", 8: "i", 9: "ı" };

/**
 * `n` as a sentence says "n of them". TURKISH PUTS THE "OF THEM" ON THE NUMBER ITSELF (`ofThem(13)` is `13’ü`; zero
 * is read "sıfır": `0’ı`); the other languages say it in words beside the number, so there it is the number alone
 * and the sentence carries the rest.
 */
export function ofThem(n: number): string {
  if (language() !== "tr") return String(n);
  const whole = Math.abs(Math.trunc(n));
  if (whole === 0) return `${n}’ı`;
  if (whole % 10 !== 0) return `${n}’${ONES[whole % 10]}`;
  if (whole % 100 !== 0) return `${n}’${TENS[(whole % 100) / 10]}`;
  return `${n}’${whole % 1000 !== 0 ? "ü" : "i"}`;
}

/** `n` as a sentence says "to n of them". In Turkish, as in "14’üne bakılmalı": the "of them" ending and then `ne` or
 *  `na` by its vowel; the number alone in the other languages, as `ofThem`. */
export function toThem(n: number): string {
  const of = ofThem(n);
  if (language() !== "tr") return of;
  return `${of}${"ıu".includes(of.slice(-1)) ? "na" : "ne"}`;
}

/** A whole percentage as the language writes one: `%57` in Turkish, `57%` in English, `57 %` in German. */
export function percent(n: number): string {
  return new Intl.NumberFormat(language(), { style: "percent", maximumFractionDigits: 0 }).format(n / 100);
}

/**
 * A day as the language writes one, in its own order and with its own short month: `10 Kas`, `Nov 10`, `10. Nov.`.
 * THE DAY AND THE YEAR ARE THE DATE'S OWN DIGITS, never a clock's: the server names a day in UTC, and a browser west
 * of it would write the day before. So the language is asked only how a day of that MONTH is written (its first, at
 * noon UTC), and the digits are put where it put its own. What is no date is handed back as it came.
 */
function written(iso: string, withYear: boolean): string {
  const [year, month, day] = iso.split("-");
  const at = Number(month);
  if (month === undefined || day === undefined || !Number.isInteger(at) || at < 1 || at > 12 || !/^\d+$/.test(day)) return iso;
  const dated = withYear && year !== undefined && /^\d{4}$/.test(year);
  const parts = new Intl.DateTimeFormat(language(), {
    day: "numeric", month: "short", ...(dated ? { year: "numeric" as const } : {}), timeZone: "UTC",
  }).formatToParts(new Date(Date.UTC(2001, at - 1, 1, 12)));
  return parts.map((part) => (part.type === "day" ? String(Number(day)) : part.type === "year" ? year : part.value)).join("");
}

/** An ISO date (`2026-11-10`) as the console writes a day: `10 Kas` in Turkish. */
export function dayOf(iso: string): string {
  return written(iso, false);
}

/** A day with its year (`10 Kas 2026`), for something that may be older than a year: when a key was stored. */
export function dayWithYear(iso: string): string {
  return written(iso, true);
}

/** How long, in the largest unit that says it in a whole number: minutes under an hour, hours under two days, then days. */
export function duration(seconds: number): { n: number; unit: "minutes" | "hours" | "days" } {
  if (seconds < 3600) return { n: Math.max(1, Math.round(seconds / 60)), unit: "minutes" };
  if (seconds < 48 * 3600) return { n: Math.round(seconds / 3600), unit: "hours" };
  return { n: Math.round(seconds / 86400), unit: "days" };
}
