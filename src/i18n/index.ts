import { de } from "./de";
import { en } from "./en";
import { es } from "./es";
import { fr } from "./fr";
import { it } from "./it";
import { language, type Language } from "./language";
import type { MessageKey, Messages } from "./messages";
import { say } from "./say";
import { tr } from "./tr";

export type { MessageKey } from "./messages";

/** Every language carries every key: a table that misses one does not compile (`Messages`). */
const tables: Record<Language, Messages> = { en, tr, de, fr, es, it };

const unknown = new Set<string>();

/**
 * The words for `key` in the page's language, with each `{name}` replaced by its value and each `{name|one|other}`
 * by the form that number takes (`say`). A name no value was given for is left as written.
 *
 * A KEY NO TABLE HOLDS IS THE LAST WORD OF ITS NAME, never an error. Many names are built from what the server said
 * (`pulls.end.${ending}`), and a value the console has no words for yet took the whole screen down with it: the
 * screen now shows the server's own word in its place, and says once which name it was.
 */
export function t(key: MessageKey, values: Record<string, string | number> = {}): string {
  const words = Object.hasOwn(tables[language()], key) ? tables[language()][key] : Object.hasOwn(tables.tr, key) ? tables.tr[key] : undefined;
  if (words === undefined) {
    if (!unknown.has(key)) {
      unknown.add(key);
      console.warn(`diffox console: no words for ${key}`);
    }
    // `String`, for a name looked up in a map of the console's own by a value it did not know (`SEVERITY[x]`)
    const name = String(key);
    return name.slice(name.lastIndexOf(".") + 1);
  }
  return say(words, values, language());
}
