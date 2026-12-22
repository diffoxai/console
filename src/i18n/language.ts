/**
 * Which language the console speaks. The six the server speaks (`/api/v1/meta` lists them), English where nothing
 * says otherwise, as everywhere else in the product.
 *
 * ONE LANGUAGE FOR THE WHOLE PAGE, SET ONCE BEFORE ANYTHING IS DRAWN (`main.tsx`). A reader who picks another one
 * stores the choice and the page is loaded again: every word on the screen is read from the table as it is drawn, and
 * a table swapped under a drawn screen would leave the two halves in two languages.
 */
export const LANGUAGES = ["en", "tr", "de", "fr", "es", "it"] as const;
export type Language = (typeof LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = "en";
/** Where a reader's own choice is kept, among the browser's choices (`Services.choices`). */
export const LANGUAGE_KEY = "diffox.console.lang";
/** Each language by its own name, as a reader looking for theirs reads it. */
export const LANGUAGE_NAMES: Record<Language, string> = {
  en: "English", tr: "Türkçe", de: "Deutsch", fr: "Français", es: "Español", it: "Italiano",
};

const isLanguage = (value: unknown): value is Language => (LANGUAGES as readonly unknown[]).includes(value);

/**
 * The language for a reader: the one they chose here, else the first of their browser's preferences the console
 * speaks, else English. A preference is matched by its language alone (`de-AT` is German), and one the console does
 * not speak is passed over, never guessed at.
 */
export function chosen(stored: string | null, preferred: readonly string[]): Language {
  if (isLanguage(stored)) return stored;
  for (const tag of preferred) {
    const language = tag.toLowerCase().split("-")[0];
    if (isLanguage(language)) return language;
  }
  return DEFAULT_LANGUAGE;
}

let current: Language = DEFAULT_LANGUAGE;

/** The language the page speaks. */
export function language(): Language {
  return current;
}

/** Sets the language the page speaks, and says so on the document for a screen reader and the browser's own tools. */
export function setLanguage(next: Language): void {
  current = next;
  if (typeof document !== "undefined") document.documentElement.lang = next;
}

/** A store of the reader's own choices: the browser's, shared by its tabs. */
interface Kept {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** The language a reader chose here, as stored; `null` where none is, or where the store cannot be read. */
export function storedLanguage(choices: Kept): string | null {
  try {
    return choices.getItem(LANGUAGE_KEY);
  } catch {
    return null;
  }
}

/** Keeps the choice for the next visit. A store that is full or closed keeps nothing: the choice lasts this page. */
export function keepLanguage(choices: Kept, next: Language): void {
  try {
    choices.setItem(LANGUAGE_KEY, next);
  } catch {
    // nothing to do: see above
  }
}
