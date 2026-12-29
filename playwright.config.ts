import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  use: { browserName: "chromium", headless: true },
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
    {
      name: "phone",
      use: {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
