import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach } from "vitest";
import { setLanguage } from "../i18n/language";

// THE SCREENS ARE TESTED IN THE LANGUAGE THEY WERE WRITTEN IN: every test that reads a word reads it from the Turkish
// table. A test about another language sets it itself, and the next test starts in Turkish again.
beforeEach(() => setLanguage("tr"));

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
});
