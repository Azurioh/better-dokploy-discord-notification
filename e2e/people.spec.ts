import { TEST_PASSWORD } from "./support/seed";
import { expect, test } from "./support/server";

const DISCORD_ID = "00000000000000000001";

test("adds a role, edits it inline, and confirms removal", async ({
  page,
  relay,
}) => {
  await page.goto(`${relay.origin}/connexion`);
  await page.getByLabel("Mot de passe").fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page
    .getByRole("link", { name: "Personnes" })
    .filter({ visible: true })
    .click();
  await expect(page.getByText("Ton carnet est vide.")).toBeVisible();
  await page.getByRole("button", { name: "Ajouter quelqu’un" }).click();
  await expect(
    page.getByRole("heading", { name: "Ajouter quelqu’un" }),
  ).toBeFocused();

  const add = page.getByRole("region", { name: "Ajouter quelqu’un" });
  await add.getByRole("radio", { name: "Rôle" }).check();
  await add.getByLabel("Nom", { exact: true }).fill("@everyone");
  await add.getByLabel("Identifiant Discord").fill(DISCORD_ID);
  await add.getByRole("button", { name: "Ajouter au carnet" }).click();
  await expect(add.getByRole("alert")).toContainText(
    "Les noms everyone et here sont réservés.",
  );
  await add.getByLabel("Nom", { exact: true }).fill("@Équipe technique");
  await add.getByRole("button", { name: "Ajouter au carnet" }).click();

  const row = page
    .getByRole("listitem")
    .filter({ hasText: "@Équipe technique" });
  await expect(row).toContainText("Rôle. Dans aucune règle");
  await row.getByRole("button", { name: "Modifier" }).click();
  await expect(row.getByLabel("Identifiant Discord")).toHaveValue(DISCORD_ID);
  await row.getByRole("radio", { name: "Personne" }).check();
  await row.getByLabel("Nom", { exact: true }).fill("Camille");
  await row.getByRole("button", { name: "Enregistrer dans le carnet" }).click();
  const edited = page.getByRole("listitem").filter({ hasText: "@Camille" });
  await expect(edited).toContainText("Personne. Dans aucune règle");
  await edited.getByRole("button", { name: "Modifier" }).click();
  await edited.getByRole("button", { name: "Supprimer du carnet" }).click();
  await expect(edited).toContainText("Supprimer « @Camille » ?");
  await edited.getByRole("button", { name: "Supprimer du carnet" }).click();
  await expect(page.getByText("Ton carnet est vide.")).toBeVisible();
});
