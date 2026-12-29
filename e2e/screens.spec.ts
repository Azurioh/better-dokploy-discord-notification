import { AxeBuilder } from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { seedScreens } from "./support/seed";
import { expect, test } from "./support/server";
import { signIn, takeScreenshots } from "./support/take-screenshots";

const SCREENS = [
  { route: "/connexion", heading: "Relais" },
  { route: "/", heading: "Activité" },
  { route: "/messages/58", heading: "Déploiement échoué" },
  { route: "/regles", heading: "Règles" },
  { route: "/regles/1", heading: "Échecs en production" },
  { route: "/destinations", heading: "Destinations" },
  { route: "/personnes", heading: "Personnes et rôles" },
  { route: "/reglages", heading: "Réglages" },
] as const;
const THEMES = ["light", "dark"] as const;
const WIDTHS = [1280, 390, 360] as const;
const DESKTOP_WIDTH = 1280;
const MIN_TARGET_SIZE = 44;
const LOGIN_ROUTE = "/connexion";

function watchBrowser(page: Page) {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      problems.push(message.text());
    }
  });
  return problems;
}

async function expectTargets(page: Page) {
  const smallTargets = await page
    .locator(
      'button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="link"]',
    )
    .evaluateAll((controls, minimumSize) => {
      const failures = [];
      for (const element of controls) {
        if (
          !(element instanceof HTMLElement) ||
          !element.checkVisibility({ visibilityProperty: true })
        ) {
          continue;
        }
        const style = getComputedStyle(element);
        if (
          style.pointerEvents === "none" ||
          element.matches(":disabled, [aria-disabled=true]")
        ) {
          continue;
        }
        if (element.matches("a[href]") && style.display === "inline") {
          continue;
        }
        const labelTarget =
          element instanceof HTMLInputElement &&
          element.matches('input[type="radio"], input[type="checkbox"]')
            ? element.labels?.item(0)
            : null;
        const { width, height } = (
          labelTarget ?? element
        ).getBoundingClientRect();
        if (width < minimumSize || height < minimumSize) {
          failures.push({
            control:
              element.getAttribute("aria-label") ??
              (labelTarget ?? element).textContent?.trim() ??
              element.tagName,
            width,
            height,
          });
        }
      }
      return failures;
    }, MIN_TARGET_SIZE);
  expect.soft(smallTargets, "visible targets at least 44 × 44 px").toEqual([]);
}

async function expectReducedMotion(page: Page) {
  const moving = await page.evaluate(() => {
    const active = [];
    for (const element of document.querySelectorAll("*")) {
      for (const pseudo of [null, "::before", "::after"]) {
        const style = getComputedStyle(element, pseudo);
        if (
          (style.animationName !== "none" &&
            style.animationDuration
              .split(",")
              .some((time) => parseFloat(time) > 0)) ||
          style.transitionDuration
            .split(",")
            .some((time) => parseFloat(time) > 0) ||
          style.scrollBehavior === "smooth"
        ) {
          active.push(pseudo ? `${element.tagName}${pseudo}` : element.tagName);
        }
      }
    }
    return [...new Set(active)];
  });
  expect
    .soft(
      moving,
      "animation, transitions and smooth scrolling under reduced motion",
    )
    .toEqual([]);
}

for (const width of WIDTHS) {
  test.describe(`at ${width}px`, () => {
    test.skip(
      ({ isMobile }) => isMobile === (width === DESKTOP_WIDTH),
      "Viewport belongs to the other browser project",
    );

    for (const theme of THEMES) {
      for (const screen of SCREENS) {
        test(`${screen.route} in ${theme} mode`, async ({ page, relay }) => {
          seedScreens(relay.dataDir);
          await page.setViewportSize({
            width,
            height: width === DESKTOP_WIDTH ? 800 : 844,
          });
          await page.emulateMedia({
            colorScheme: theme,
            reducedMotion: "reduce",
          });

          const problems = watchBrowser(page);
          await page.addInitScript(() => {
            document.addEventListener("securitypolicyviolation", (event) => {
              console.error(
                `Content Security Policy: ${event.violatedDirective} (${event.blockedURI}, ${event.sourceFile}:${event.lineNumber})`,
              );
            });
          });
          const externalRequests: string[] = [];
          await page.route(/https?:\/\//, async (route) => {
            const url = new URL(route.request().url());
            if (url.origin === relay.origin) {
              await route.continue();
              return;
            }
            externalRequests.push(url.origin);
            await route.abort();
          });

          if (screen.route !== LOGIN_ROUTE) {
            await signIn({ page, origin: relay.origin });
          }
          await page.goto(`${relay.origin}${screen.route}`);
          await expect(
            page.getByRole("heading", { name: screen.heading, exact: true }),
          ).toBeVisible();
          await page.evaluate(() => document.fonts.ready);
          expect
            .soft(
              await page.evaluate(() => document.documentElement.scrollWidth),
            )
            .toBe(width);
          await expectTargets(page);
          await expectReducedMotion(page);
          expect.soft(problems, "console, page and CSP errors").toEqual([]);
          expect
            .soft(externalRequests, "requests outside the Relais origin")
            .toEqual([]);
          const { violations } = await new AxeBuilder({ page }).analyze();
          expect
            .soft(
              violations
                .filter(
                  ({ impact }) => impact === "serious" || impact === "critical",
                )
                .map(({ id, nodes }) => ({
                  id,
                  targets: nodes.map(({ target }) => target),
                })),
              "serious and critical accessibility violations",
            )
            .toEqual([]);
        });
      }
    }
  });
}

test("captures the documentation screenshots", { tag: "@screenshots" }, async ({
  browser,
  relay,
}) => {
  seedScreens(relay.dataDir);
  await takeScreenshots({ browser, origin: relay.origin });
});
