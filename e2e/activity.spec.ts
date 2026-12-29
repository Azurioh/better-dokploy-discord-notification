import type { Page, Request } from "@playwright/test";
import {
  releaseActivityResend,
  replaceActivityResendDestination,
  seedActivity,
  seedScreens,
  TEST_PASSWORD,
} from "./support/seed";
import { expect, test } from "./support/server";

const RETRIED_MESSAGE_PATH = "/messages/58";
const ACTIVITY_NAVIGATION = "Activité";

async function openActivity({ page, origin }: { page: Page; origin: string }) {
  await page.goto(`${origin}/connexion`);
  await page.getByLabel("Mot de passe").fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(`${origin}/reglages`);
  await page
    .getByRole("navigation")
    .getByRole("link", { name: ACTIVITY_NAVIGATION })
    .click();
  await expect(page).toHaveURL(`${origin}/`);
}

async function expectLayout(page: Page) {
  const width = page.viewportSize()?.width;
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    width,
  );
}

function isMutation(request: Request) {
  return (
    request.method() === "POST" &&
    new URL(request.url()).pathname.includes("/_serverFn/")
  );
}

test("filters and pages the history, then confirms an explicitly resent delivery", async ({
  page,
  relay,
}) => {
  seedActivity({ dataDir: relay.dataDir });
  await page.emulateMedia({ colorScheme: "dark" });
  await openActivity({ page, origin: relay.origin });
  await expect(
    page.getByRole("heading", { name: ACTIVITY_NAVIGATION, exact: true }),
  ).toBeVisible();
  const table = page.getByRole("table", { name: "Messages reçus" });
  const rows = table.locator("tbody tr");
  await expect(rows).toHaveCount(50);
  await expect(table.getByRole("columnheader")).toHaveCount(
    page.viewportSize()?.width === 390 ? 0 : 5,
  );
  for (const label of [
    "1 envoi sur 2",
    "1 salon",
    "2 salons",
    "En attente",
    "Aucune règle",
    "Test",
  ]) {
    await expect(table.getByText(label, { exact: true }).first()).toBeVisible();
  }
  await expect(rows.first()).toContainText("Production");
  await expect(rows.nth(4)).toContainText("Hier,");
  const olderTime = rows.nth(5).locator("time");
  await expect(olderTime).toHaveText(/, \d{2}:\d{2}$/);
  expect(await olderTime.evaluate((time) => time.getClientRects().length)).toBe(
    1,
  );
  await expectLayout(page);

  await page.getByRole("button", { name: "Voir plus" }).click();
  await expect(rows).toHaveCount(58);
  await expect(page.getByRole("button", { name: "Voir plus" })).toHaveCount(0);

  await page.getByRole("link", { name: "Échecs", exact: true }).click();
  await expect(page).toHaveURL(`${relay.origin}/?filtre=echecs`);
  await expect(
    page.getByRole("link", { name: "Échecs", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Déploiement réussi");
  const openFailure = page.getByRole("link", { name: /Un envoi a échoué/ });
  await expect(openFailure).toContainText(
    "Le salon #alertes n’a pas reçu le message.",
  );
  await expect(openFailure).toHaveAttribute("href", RETRIED_MESSAGE_PATH);
  await page.getByRole("link", { name: "Tous", exact: true }).click();
  await expect(page).toHaveURL(`${relay.origin}/`);
  await expect(rows).toHaveCount(58);
  await expect(rows.first().getByRole("link")).toHaveCount(1);
  const result = rows.first().getByText("1 envoi sur 2");
  await result.scrollIntoViewIfNeeded();
  const bounds = await result.boundingBox();
  expect(bounds).not.toBeNull();
  if (bounds) {
    await page.mouse.click(
      bounds.x + bounds.width / 2,
      bounds.y + bounds.height / 2,
    );
  }
  await expect(page).toHaveURL(`${relay.origin}${RETRIED_MESSAGE_PATH}`);
  await expect(
    page.getByRole("heading", { name: "Déploiement réussi" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Déploiements" }),
  ).toHaveAttribute("href", "/regles/1");
  await expect(
    page.getByText("Message pour la production", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Salon", exact: true })
    .selectOption({ label: "alertes" });
  await expect(
    page.getByText("Message pour les alertes", { exact: true }),
  ).toBeVisible();

  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).toHaveCSS(
    "background-color",
    "rgb(244, 245, 248)",
  );
  await page
    .getByText("Voir le message d’origine de Dokploy", { exact: true })
    .click();
  const original = page.locator("details");
  await expect(original.locator("script, b, a")).toHaveCount(0);
  const rawText = await original.locator("pre").textContent();
  expect(rawText).toContain("<b>Journal</b><script>");
  expect(rawText).toContain("javascript:void(0)");
  expect(rawText).toContain("שלום");
  expect(rawText).toHaveLength(20_000);
  expect(await page.evaluate(() => Reflect.has(window, "activityMarker"))).toBe(
    false,
  );
  await expectLayout(page);

  const mutations: Request[] = [];
  page.on("request", (request) => {
    if (isMutation(request)) {
      mutations.push(request);
    }
  });
  const alertDelivery = page
    .getByRole("listitem")
    .filter({ hasText: "#alertes" });
  await alertDelivery
    .getByRole("button", { name: "Renvoyer" })
    .evaluate((button) => {
      if (button instanceof HTMLButtonElement) {
        button.click();
        button.click();
      }
    });
  await expect(alertDelivery.getByRole("status")).toHaveText("Renvoi en cours");
  await expect(
    alertDelivery.getByRole("button", { name: "Renvoyer" }),
  ).toHaveCount(0);
  expect(mutations).toHaveLength(1);
  await page
    .getByRole("navigation")
    .getByRole("link", { name: ACTIVITY_NAVIGATION })
    .click();
  const unresolved = page.getByRole("link", { name: /Un envoi a échoué/ });
  await expect(unresolved).toContainText("Renvoi en cours");
  await page.getByRole("link", { name: "Échecs", exact: true }).click();
  await expect(rows).toHaveCount(1);
  await unresolved.click();
  releaseActivityResend(relay.dataDir);
  await expect(alertDelivery.getByRole("status")).toHaveText(
    /Envoyé à \d{2}:\d{2}/,
    { timeout: 15_000 },
  );
  await page
    .getByRole("navigation")
    .getByRole("link", { name: ACTIVITY_NAVIGATION })
    .click();
  await expect(rows.first()).toContainText("2 salons", { timeout: 15_000 });
  await expect(
    page.getByRole("link", { name: /Un envoi a échoué/ }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "Échecs", exact: true }).click();
  await expect(page.getByText("Aucun envoi n’a échoué.")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Voir tous les messages" }),
  ).toHaveAttribute("href", "/");
});

test("names the reassigned recipient in the failure banner and keeps the original in history", async ({
  page,
  relay,
}) => {
  seedActivity({ dataDir: relay.dataDir });
  replaceActivityResendDestination(relay.dataDir);
  await openActivity({ page, origin: relay.origin });
  const banner = page.getByRole("link", { name: /Un envoi a échoué/ });
  await expect(banner).toContainText("#alertes");
  await banner.click();

  const original = page.getByRole("listitem").filter({ hasText: "#alertes" });
  await original.getByRole("button", { name: "Renvoyer vers News" }).click();
  await expect(original.getByRole("status")).toHaveText("Renvoi en cours");
  await page
    .getByRole("navigation")
    .getByRole("link", { name: ACTIVITY_NAVIGATION, exact: true })
    .click();
  await expect(banner).toContainText("Renvoi en cours vers le salon #News");
  await banner.click();
  await expect(original).toContainText("Renvoi vers News");

  releaseActivityResend(relay.dataDir);
  await expect(original.getByRole("status")).toHaveText("Échec", {
    timeout: 15_000,
  });
  await expect(original).toContainText("Discord ne reconnaît plus l’adresse");
  await page.goto(relay.origin);
  await expect(banner).toContainText("Le salon #News n’a pas reçu le message.");
  await banner.click();
  await expect(original).toBeVisible();
});

test("links multiple failures to the filter and prioritizes replacing a refused address", async ({
  page,
  relay,
}) => {
  seedActivity({ dataDir: relay.dataDir, refused: true });
  await openActivity({ page, origin: relay.origin });
  const banner = page.getByRole("link", { name: /2 envois ont échoué/ });
  await expect(banner).toHaveAttribute("href", "/?filtre=echecs");
  await banner.click();
  const failures = page.getByRole("table").locator("tbody tr");
  await expect(failures).toHaveCount(2);
  await failures.first().getByRole("link").click();
  const rejected = page.getByRole("listitem").filter({ hasText: "#alertes" });
  await expect(rejected).toContainText(
    "Discord ne reconnaît plus l’adresse de ce salon",
  );
  await expect(
    rejected.getByRole("link", { name: "Remplacer l’adresse" }),
  ).toHaveAttribute("href", "/destinations");
  await expect(
    rejected.getByRole("button", { name: "Renvoyer" }),
  ).toBeVisible();
});

test("shows empty history and the missing message page", async ({
  page,
  relay,
}) => {
  await openActivity({ page, origin: relay.origin });
  await expect(
    page.getByText("Aucun message reçu pour l’instant."),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Ouvrir les réglages" }),
  ).toHaveAttribute("href", "/reglages");
  const unknown = await page.goto(`${relay.origin}/messages/999999`);
  expect(unknown?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { name: "Page introuvable" }),
  ).toBeVisible();
});

test("shows saved mention names and labels removed people and roles", async ({
  page,
  relay,
}) => {
  seedScreens(relay.dataDir);
  await openActivity({ page, origin: relay.origin });
  await page
    .getByRole("row")
    .filter({ hasText: "Boutique / Site" })
    .getByRole("link")
    .click();
  await expect(
    page.getByText(
      "@Équipe technique @Camille @rôle inconnu @personne inconnue",
    ),
  ).toBeVisible();
  await expect(page.getByText(/<@&?10000000000000000[1-4]>/)).toHaveCount(0);
});

test("keeps the last activity row inside the rounded desktop table", async ({
  page,
  relay,
}, testInfo) => {
  test.skip(
    testInfo.project.name === "phone",
    "Phone rows are separate cards.",
  );
  seedScreens(relay.dataDir);
  await openActivity({ page, origin: relay.origin });
  const table = page.getByRole("table", { name: "Messages reçus" });
  await table.locator("tbody tr").last().scrollIntoViewIfNeeded();
  const cornersCoveredByRows = await table.evaluate((element) => {
    const { left, right, bottom } = element.getBoundingClientRect();
    const inset = 1;
    return [left + inset, right - inset].map((x) =>
      Boolean(document.elementFromPoint(x, bottom - inset)?.closest("tr")),
    );
  });
  expect(cornersCoveredByRows).toEqual([false, false]);
});
