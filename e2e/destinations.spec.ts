import { TEST_PASSWORD } from "./support/seed";
import { expect, test } from "./support/server";

const ID = "100000000000000001";
const TOKEN = "fake-token-for-tests";
const ADDRESS = `https://discord.com/api/webhooks/${ID}/${TOKEN}`;
const FAILED_ADDRESS =
  "https://discord.com/api/webhooks/100000000000000002/fake-token-for-failed-test";

test("adds, directly tests, renames and deletes a destination without returning credentials", async ({
  page,
  relay,
}) => {
  await page.goto(`${relay.origin}/connexion`);
  await page.getByLabel("Mot de passe").fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page
    .getByRole("link", { name: "Destinations" })
    .filter({ visible: true })
    .click();
  await expect(page.getByText("Aucun salon pour l’instant.")).toBeVisible();

  const add = page.getByRole("region", { name: "Ajouter un salon" });
  await add.getByLabel("Nom affiché").fill("#alertes");
  await add.getByLabel("Adresse du webhook Discord").fill(FAILED_ADDRESS);
  await add.getByRole("button", { name: "Tester et ajouter" }).click();
  await expect(add.getByRole("alert")).toContainText(
    "Discord ne reconnaît plus l’adresse",
  );
  await expect(page.getByText("Aucun salon pour l’instant.")).toBeVisible();

  const responses: string[] = [];
  page.on("response", async (response) => {
    if (response.url().includes("/_serverFn/")) {
      responses.push(await response.text().catch(() => ""));
    }
  });
  await add.getByLabel("Adresse du webhook Discord").fill(ADDRESS);
  await add.getByRole("button", { name: "Tester et ajouter" }).click();
  const row = page.getByRole("listitem").filter({ hasText: "#alertes" });
  await expect(row).toContainText("Webhook Studio. Utilisé par aucune règle");
  await expect(add.getByLabel("Adresse du webhook Discord")).toHaveValue("");
  await row.getByRole("button", { name: "Envoyer un test" }).click();
  await expect(row).toContainText("Message de test envoyé.");
  await row.getByRole("button", { name: "Modifier" }).click();
  await expect(row.getByLabel("Adresse du webhook Discord")).toHaveValue("");
  await row.getByLabel("Nom affiché").fill("#déploiements");
  await row.getByRole("button", { name: "Enregistrer le salon" }).click();
  await expect(row).toHaveCount(0);

  const edited = page
    .getByRole("listitem")
    .filter({ hasText: "#déploiements" });
  await expect(edited).toBeVisible();
  expect(await page.content()).not.toContain(TOKEN);
  expect(await page.content()).not.toContain(ID);
  expect(responses.join("")).not.toContain(TOKEN);
  expect(responses.join("")).not.toContain(ID);
  await edited.getByRole("button", { name: "Modifier" }).click();
  await edited.getByRole("button", { name: "Supprimer le salon" }).click();
  await expect(edited).toContainText("Supprimer « #déploiements » ?");
  await edited.getByRole("button", { name: "Supprimer le salon" }).click();
  await expect(page.getByText("Aucun salon pour l’instant.")).toBeVisible();
});
