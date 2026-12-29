import { join } from "node:path";
import Sqlite from "better-sqlite3";
import { seedScreens, TEST_PASSWORD } from "./support/seed";
import { expect, test } from "./support/server";

const ADDRESS =
  "https://discord.com/api/webhooks/100000000000000001/fake-token-for-tests";
const RULE_NAME = "Échecs du site";
const TEMPLATE = "Rule browser test {projet}";
const PROJECT = "<img onerror=alert(1)> **boutique**";

function seedHistory(directory: string) {
  const database = new Sqlite(join(directory, "relais.db"));
  try {
    const add = database.prepare(
      "INSERT INTO messages (origin, kind, outcome, received_at, processed_at, project, application, error_text, build_link) VALUES ('dokploy', ?, ?, ?, ?, ?, 'site', ?, 'https://dokploy.example.test/project')",
    );
    for (let index = 0; index < 10; index++) {
      const failure = index >= 8;
      add.run(
        failure ? "deployment_failure" : "deployment_success",
        failure ? "failure" : "success",
        index,
        index,
        failure ? PROJECT : "blog",
        failure ? "port already allocated" : null,
      );
    }
  } finally {
    database.close();
  }
}

test("edits a live draft, sends a safe test, and saves, disables and deletes the rule", async ({
  page,
  relay,
  isMobile,
}) => {
  page.setDefaultTimeout(7500);
  seedHistory(relay.dataDir);
  await page.goto(`${relay.origin}/connexion`);
  await page.getByLabel("Mot de passe").fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page
    .getByRole("link", { name: "Destinations" })
    .filter({ visible: true })
    .click();
  const add = page.getByRole("region", { name: "Ajouter un salon" });
  await add.getByLabel("Nom affiché").fill("#alertes");
  await add.getByLabel("Adresse du webhook Discord").fill(ADDRESS);
  await add.getByRole("button", { name: "Tester et ajouter" }).click();
  await expect(
    page.getByRole("listitem").filter({ hasText: "#alertes" }),
  ).toBeVisible();

  await page
    .getByRole("link", { name: "Règles", exact: true })
    .filter({ visible: true })
    .click();
  await page
    .getByRole("button", { name: "Choisir un salon par défaut" })
    .click();
  await page.getByLabel("Salon par défaut").selectOption({ label: "#alertes" });
  await expect(
    page.getByText(
      "Le message est gardé dans Activité et envoyé vers #alertes.",
    ),
  ).toBeVisible();
  await page.getByLabel("Salon par défaut").selectOption({ label: "Aucun" });
  await expect(
    page.getByText(
      "Le message est gardé dans Activité et n’est envoyé nulle part.",
    ),
  ).toBeVisible();

  const width = isMobile ? 390 : 1280;
  const height = isMobile ? 844 : 800;
  await page.emulateMedia({ colorScheme: "light" });
  await expect(
    page.getByRole("heading", { name: "Règles", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Créer une règle" }).click();
  await expect(page.getByRole("button", { name: "#alertes" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(
    page.getByText("2 des 10 derniers messages correspondent."),
  ).toBeVisible();
  const save = page
    .getByRole("button", { name: "Enregistrer la règle" })
    .filter({ visible: true });
  await save.click();
  await expect(page.getByLabel("Nom de la règle")).toBeFocused();
  await expect(
    page.getByText("Saisis un nom de 1 à 80 caractères."),
  ).toBeVisible();

  await page.getByLabel("Nom de la règle").fill(RULE_NAME);
  const content = page.getByLabel("Texte", { exact: true });
  await content.fill("Rule browser test ");
  await content.press("End");
  await page.getByRole("button", { name: "{projet}", exact: true }).click();
  await expect(content).toHaveValue(TEMPLATE);
  await expect(
    page.getByText(`Rule browser test ${PROJECT}`, { exact: true }),
  ).toBeVisible();
  await expect(page.locator("main img")).toHaveCount(0);

  await page.getByRole("button", { name: "Ajouter une condition" }).click();
  const criterion = page.getByLabel("Critère");
  const comparison = page.getByLabel("Comparaison");
  const value = page.getByLabel("Valeur");
  const remove = page.getByRole("button", { name: "Retirer la condition 1" });
  await criterion.selectOption("application");
  await value.fill("autre");
  const positions = await Promise.all(
    [criterion, comparison, value, remove].map((control) =>
      control.boundingBox(),
    ),
  );
  expect(positions.map((position) => position?.height)).toEqual([
    44, 44, 44, 44,
  ]);
  const [criterionY, comparisonY, valueY, removeY] = positions.map(
    (position) => position?.y,
  );
  expect(criterionY).toBe(comparisonY);
  expect(valueY).toBe(removeY);
  expect(valueY).toBe(
    isMobile && criterionY !== undefined ? criterionY + 44 + 8 : criterionY,
  );
  await expect(
    page.getByText("Aucun des 10 derniers messages ne correspond."),
  ).toBeVisible();
  await page.getByLabel("Valeur").fill("site");
  await expect(
    page.getByText("2 des 10 derniers messages correspondent."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Ajouter une condition" }).click();
  await page.getByLabel("Critère").last().selectOption("backupSize");
  await page
    .getByRole("button", {
      name: "Sauvegarde de volume échouée – Échouée",
      exact: true,
    })
    .click();
  await expect(
    page.getByText(
      "Dokploy n’indique la taille que pour ses propres sauvegardes. Avec cette condition, les autres événements choisis ne partiront pas.",
    ),
  ).toBeVisible();
  await page.getByRole("button", { name: "Retirer la condition 2" }).click();
  await page
    .getByRole("button", {
      name: "Sauvegarde de volume échouée – Échouée",
      exact: true,
    })
    .click();

  const back = page
    .getByRole("main")
    .getByRole("link", { name: "Règles", exact: true });
  await back.click();
  await expect(
    page.getByText(
      "Les modifications ne sont pas enregistrées. Quitter la règle ?",
    ),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Annuler", exact: true })
    .press("Enter");
  await expect(content).toHaveValue(TEMPLATE);

  await page.getByRole("button", { name: "@everyone" }).click();
  await page.getByRole("button", { name: "Envoyer un test" }).click();
  await expect(
    page.getByText("#alertes : Message de test envoyé."),
  ).toBeVisible();
  await expect(
    page.getByText("2 des 10 derniers messages correspondent."),
  ).toBeVisible();
  await page.emulateMedia({ colorScheme: "dark" });
  if (isMobile) {
    await page.setViewportSize({ width: 360, height });
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    width === 390 ? 360 : width,
  );
  await page.setViewportSize({ width, height });

  const saveRequest = page.waitForRequest(
    (request) =>
      request.method() === "POST" &&
      Boolean(request.postData()?.includes(RULE_NAME)),
  );
  await save.click();
  const request = await saveRequest;
  await expect(page).toHaveURL(/\/regles\/\d+$/);
  await expect(
    page
      .getByRole("button", { name: "Règle enregistrée" })
      .filter({ visible: true }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Nom de la règle")).toHaveValue(RULE_NAME);
  await expect(content).toHaveValue(TEMPLATE);
  await expect(page.getByLabel("Valeur")).toHaveValue("site");
  await expect(page.getByRole("button", { name: "@everyone" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await back.click();

  const original = request.postData() ?? "";
  const invalidFields = [
    {
      field: "name",
      value: `"s":${JSON.stringify(RULE_NAME)}`,
      empty: '"s":""',
    },
    {
      field: "events",
      value: '"a":[{"t":1,"s":"deployment_failure"}]',
      empty: '"a":[]',
    },
    {
      field: "destinationIds",
      value: '"a":[{"t":1,"s":"1"}]',
      empty: '"a":[]',
    },
  ];
  for (const { field, value, empty } of invalidFields) {
    expect(original).toContain(value);
    const response = await page.request.post(request.url(), {
      headers: {
        "content-type": "application/json",
        "x-tsr-serverfn": "true",
        origin: relay.origin,
      },
      data: original.replace(value, empty),
    });
    expect(response.status(), field).toBe(400);
    expect(await response.text(), field).toContain('"rule_invalid"');
  }
  await page.reload();
  await expect(
    page.getByRole("listitem").filter({ hasText: RULE_NAME }),
  ).toHaveCount(1);

  const card = page.getByRole("listitem").filter({ hasText: RULE_NAME });
  await card.getByRole("checkbox", { name: "Active" }).uncheck();
  await expect(
    card.getByRole("checkbox", { name: "Active" }),
  ).not.toBeChecked();
  await expect(page).toHaveURL(/\/regles\/?$/);
  await page.reload();
  await expect(
    card.getByRole("checkbox", { name: "Active" }),
  ).not.toBeChecked();
  await card.getByRole("link", { name: RULE_NAME }).click();
  await page.getByRole("button", { name: "Supprimer la règle" }).click();
  await expect(
    page.getByText(`Supprimer la règle « ${RULE_NAME} » ?`),
  ).toBeVisible();
  await page.getByRole("button", { name: "Supprimer la règle" }).click();
  await expect(page.getByText("Tu n’as pas encore de règle.")).toBeVisible();
});

for (const mode of ["create", "update"] as const) {
  test(`keeps the editor unchanged while a rule ${mode} is pending`, async ({
    page,
    relay,
  }) => {
    seedScreens(relay.dataDir);
    await page.goto(`${relay.origin}/connexion`);
    await page.getByLabel("Mot de passe").fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page).toHaveURL(`${relay.origin}/reglages`);
    await page.goto(
      `${relay.origin}/regles/${mode === "create" ? "nouvelle" : "1"}`,
    );
    const field = page.getByLabel("Nom de la règle");
    if (mode === "create") {
      await page.getByRole("button", { name: "mises-en-production" }).click();
    }
    const submittedName = "Envoi en cours";
    await field.fill(submittedName);
    let releaseRequest: (() => void) | undefined;
    const release = new Promise<void>((resolve) => {
      releaseRequest = resolve;
    });
    const intercepted = page.waitForRequest((request) =>
      Boolean(request.postData()?.includes(submittedName)),
    );
    await page.route("**/_serverFn/**", async (route) => {
      if (route.request().postData()?.includes(submittedName)) {
        await release;
      }
      await route.continue();
    });
    try {
      await page
        .getByRole("button", { name: "Enregistrer la règle" })
        .filter({ visible: true })
        .click();
      await intercepted;
      await expect(field).toBeDisabled({ timeout: 1_000 });
      await expect(
        page.getByRole("button", { name: "@everyone" }),
      ).toBeDisabled();
    } finally {
      releaseRequest?.();
    }
    await expect(page).toHaveURL(/\/regles\/\d+$/);
    await expect(field).toBeEnabled();
    await expect(field).toHaveValue(submittedName);
  });
}

test("explains an oversized mention selection before saving", async ({
  page,
  relay,
}) => {
  seedScreens(relay.dataDir);
  const database = new Sqlite(join(relay.dataDir, "relais.db"));
  try {
    database.transaction(() => {
      database.exec("DELETE FROM rule_people");
      const addPerson = database.prepare(
        "INSERT INTO people VALUES (?, 'user', ?, ?, 0)",
      );
      const selectPerson = database.prepare(
        "INSERT INTO rule_people VALUES (1, ?)",
      );
      for (let index = 0; index < 88; index++) {
        const id = index + 3;
        addPerson.run(
          id,
          `Personne ${id}`,
          String(1000000000000000000n + BigInt(index)),
        );
        if (index < 87) {
          selectPerson.run(id);
        }
      }
      database.exec("UPDATE rules SET content_template = '' WHERE id = 1");
    })();
  } finally {
    database.close();
  }
  await page.goto(`${relay.origin}/connexion`);
  await page.getByLabel("Mot de passe").fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(`${relay.origin}/reglages`);
  await page.goto(`${relay.origin}/regles/1`);
  const last = page.getByRole("button", { name: "@Personne 90", exact: true });
  await last.click();
  const explanation = page.getByText("Toutes les mentions ne tiennent pas", {
    exact: false,
  });
  await expect(explanation).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Envoyer un test" }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Enregistrer la règle" })
    .filter({ visible: true })
    .click();
  await expect(
    page.getByRole("button", { name: "@here", exact: true }),
  ).toBeFocused();
  await last.click();
  await expect(explanation).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Envoyer un test" }),
  ).toBeEnabled();
});

test("keeps test results attached to the submitted draft revision", async ({
  page,
  relay,
}) => {
  seedScreens(relay.dataDir);
  await page.goto(`${relay.origin}/connexion`);
  await page.getByLabel("Mot de passe").fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(`${relay.origin}/reglages`);
  await page.goto(`${relay.origin}/regles/1`);

  const field = page.getByLabel("Nom de la règle");
  const button = page.getByRole("button", { name: "Envoyer un test" });
  const result = page.getByText("Message de test envoyé.", { exact: false });
  await button.click();
  await expect(result).toBeVisible();

  const submittedName = "Test d’un ancien brouillon";
  await field.fill(submittedName);
  await expect(result).toHaveCount(0, { timeout: 1_000 });

  let releaseRequest: (() => void) | undefined;
  const release = new Promise<void>((resolve) => {
    releaseRequest = resolve;
  });
  const intercepted = page.waitForRequest((request) =>
    Boolean(request.postData()?.includes(submittedName)),
  );
  await page.route("**/_serverFn/**", async (route) => {
    if (route.request().postData()?.includes(submittedName)) {
      await release;
    }
    await route.continue();
  });
  try {
    await button.click();
    await intercepted;
    await field.fill("Nouveau brouillon");
    await field.fill(submittedName);
  } finally {
    releaseRequest?.();
  }
  await expect(button).toBeEnabled();
  await expect(result).toHaveCount(0);
});
