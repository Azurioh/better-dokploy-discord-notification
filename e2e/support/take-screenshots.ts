import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Browser, Page } from "@playwright/test";
import { TEST_PASSWORD } from "./seed";

const SCREENSHOT_DIR = "docs/screenshots";
const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };
const MAX_SCREENSHOT_BYTES = 300_000;

/** Opens the owner session and waits for the protected settings page. */
export async function signIn(params: { page: Page; origin: string }) {
  const { page, origin } = params;
  await page.goto(`${origin}/connexion`);
  await page.getByLabel("Mot de passe").fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL(`${origin}/reglages`);
}

async function saveScreenshot(params: {
  page: Page;
  origin: string;
  route: string;
  heading: string;
  filename: string;
}) {
  const { page, origin, route, heading, filename } = params;
  await page.goto(`${origin}${route}`);
  await page.getByRole("heading", { name: heading, exact: true }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  const png = await page.screenshot({ animations: "disabled", scale: "css" });
  if (png.length >= MAX_SCREENSHOT_BYTES) {
    throw new RangeError(`${filename} must be smaller than 300 KB`);
  }
  await writeFile(join(SCREENSHOT_DIR, filename), png);
}

/** Captures the documented desktop and phone views from an isolated browser. */
export async function takeScreenshots(params: {
  browser: Browser;
  origin: string;
}) {
  const { browser, origin } = params;
  await mkdir(SCREENSHOT_DIR, { recursive: true });

  const desktop = await browser.newContext({
    viewport: DESKTOP,
    colorScheme: "dark",
    reducedMotion: "reduce",
  });
  try {
    const page = await desktop.newPage();
    await signIn({ page, origin });
    await saveScreenshot({
      page,
      origin,
      route: "/",
      heading: "Activité",
      filename: "activity.png",
    });
    await saveScreenshot({
      page,
      origin,
      route: "/regles/1",
      heading: "Échecs en production",
      filename: "rule-editor.png",
    });
  } finally {
    await desktop.close();
  }

  const phone = await browser.newContext({
    viewport: PHONE,
    colorScheme: "light",
    reducedMotion: "reduce",
    isMobile: true,
    hasTouch: true,
  });
  try {
    const page = await phone.newPage();
    await signIn({ page, origin });
    await saveScreenshot({
      page,
      origin,
      route: "/",
      heading: "Activité",
      filename: "phone.png",
    });
  } finally {
    await phone.close();
  }
}
