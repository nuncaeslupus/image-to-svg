import { defineConfig } from "playwright/test";

const url = "http://localhost:4173/image-to-svg/";

/** The browser smoke test runs against the production build: `npm run e2e`. */
export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: true,
  use: { baseURL: url },
  webServer: { command: "npm run preview -- --strictPort --port 4173", url },
});
