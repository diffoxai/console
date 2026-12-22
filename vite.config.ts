import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

/** Where the console is served from. The server's sign-in sends a person back to an address under it. */
export const BASE = "/console/";

export default defineConfig({
  base: BASE,
  plugins: [react()],
  // every build carries the licence texts of the packages in it; `scripts/check-dist.mjs` refuses one that does not
  build: { license: { fileName: "licenses.txt" } },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["src/test/setup.ts"],
    restoreMocks: true,
    // the palette is read as text by its own test (`src/styles/tokens.test.ts`): the runner hands any other stylesheet
    // over empty, as a page's test needs nothing of its styles
    css: { include: [/\/src\/styles\/tokens\.css/] },
  },
});
