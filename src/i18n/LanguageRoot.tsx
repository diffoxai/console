import { createContext, Fragment, useContext, useState, type ReactNode } from "react";
import { useServices } from "../app/services";
import { keepLanguage, language, setLanguage, type Language } from "./language";

const Context = createContext<{ now: Language; choose: (next: Language) => void } | null>(null);

/**
 * The console in one language, and the way to another. EVERYTHING UNDER IT IS DRAWN AGAIN WHEN THE LANGUAGE CHANGES
 * (the `key`): each word is read from the table as its screen is drawn, so a screen left standing would keep the
 * words it was drawn with. What the reader was looking at stays: the address, and what was already read from the
 * server.
 */
export function LanguageRoot({ children }: { children: ReactNode }) {
  const { choices } = useServices();
  const [now, setNow] = useState<Language>(() => language());
  const choose = (next: Language) => {
    keepLanguage(choices, next);
    setLanguage(next);
    setNow(next);
  };
  return <Context.Provider value={{ now, choose }}><Fragment key={now}>{children}</Fragment></Context.Provider>;
}

/** The page's language and the way to choose another. */
export function useLanguageChoice() {
  const found = useContext(Context);
  if (found === null) throw new Error("useLanguageChoice is called outside LanguageRoot");
  return found;
}
