/** What a person can choose: light, dark, or whatever their system shows. Light is the console's default. */
export type Theme = "light" | "dark" | "system";
export const THEMES: readonly Theme[] = ["light", "dark", "system"];

/** The key `public/theme.js` reads before first paint. The two name the same key and the same values. */
export const THEME_KEY = "diffox-theme";
export const SYSTEM_DARK = "(prefers-color-scheme: dark)";

/** Where a person's own choices are kept: the browser's storage, shared by its tabs. */
export type Choices = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** What the system shows, and a way to hear it change. */
export interface SystemTheme {
  dark(): boolean;
  /** Calls `listener` whenever the system changes; returns the way to stop listening. */
  watch(listener: () => void): () => void;
}

/** The browser's own answer. A browser that cannot say is taken as light. */
export function browserSystemTheme(): SystemTheme {
  const query = typeof window.matchMedia === "function" ? window.matchMedia(SYSTEM_DARK) : undefined;
  return {
    dark: () => query?.matches ?? false,
    watch: (listener) => {
      query?.addEventListener("change", listener);
      return () => query?.removeEventListener("change", listener);
    },
  };
}

/** The choice as stored. Nothing stored, anything else stored, or storage that cannot be read, is light. */
export function chosenTheme(choices: Choices): Theme {
  let stored: string | null = null;
  try {
    stored = choices.getItem(THEME_KEY);
  } catch {
    // no storage: light
  }
  return stored === "dark" || stored === "system" ? stored : "light";
}

/** Keeps the choice for the next visit. Light is the default, so it is kept as nothing at all. */
export function keepTheme(choices: Choices, theme: Theme): void {
  try {
    if (theme === "light") choices.removeItem(THEME_KEY);
    else choices.setItem(THEME_KEY, theme);
  } catch {
    // storage is full or closed: the choice lasts as long as this page
  }
}

/** Whether `theme` draws dark right now. */
export function drawsDark(theme: Theme, system: SystemTheme): boolean {
  return theme === "dark" || (theme === "system" && system.dark());
}

/** Stamps the page as the stylesheet reads it: `data-theme="dark"` on the root for dark, nothing for light. */
export function stamp(root: HTMLElement, dark: boolean): void {
  if (dark) root.dataset.theme = "dark";
  else delete root.dataset.theme;
}
