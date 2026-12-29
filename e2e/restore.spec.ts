import { join } from "node:path";
import Sqlite from "better-sqlite3";
import {
  releaseActivityResend,
  seedActivity,
  TEST_PASSWORD,
} from "./support/seed";
import { expect, test } from "./support/server";

test("discards restored receipts and sends before resuming the worker", async ({
  page,
  relay,
}) => {
  await relay.restart(TEST_PASSWORD, true);
  seedActivity({ dataDir: relay.dataDir });
  releaseActivityResend(relay.dataDir);
  const database = new Sqlite(join(relay.dataDir, "relais.db"));
  try {
    database.exec(`
      UPDATE deliveries SET next_attempt_at = 0, destination_webhook_id = (SELECT webhook_id FROM destinations WHERE id = 2),
        destination_thread_id = '' WHERE message_id = 55;
      UPDATE relay_state SET default_destination_id = 2;
      INSERT INTO messages (id, origin, received_at, raw_body) VALUES (59, 'dokploy', 1, '{}');
    `);
    await relay.restart(TEST_PASSWORD, true);
    expect(
      database
        .prepare("SELECT status FROM deliveries WHERE message_id = 55")
        .get(),
    ).toEqual({ status: "pending" });
    expect(
      database.prepare("SELECT processed_at FROM messages WHERE id = 59").get(),
    ).toEqual({ processed_at: null });

    await page.goto(`${relay.origin}/connexion`);
    await page.getByLabel("Mot de passe").fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await page
      .getByRole("navigation")
      .getByRole("link", { name: "Activité" })
      .click();
    await expect(
      page.getByText("Envois en pause", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Abandonner les envois en attente" })
      .click();
    await page.getByRole("button", { name: "Confirmer l’abandon" }).click();
    await expect(
      page.getByText("Les envois en attente ont été abandonnés."),
    ).toBeVisible();

    await relay.restart(TEST_PASSWORD);
    await page.reload();
    await expect(
      page.getByText("Envois en pause", { exact: true }),
    ).toHaveCount(0);
    expect(
      database
        .prepare(
          "SELECT status, failure_code, sent_at FROM deliveries WHERE message_id = 55",
        )
        .get(),
    ).toEqual({
      status: "failed",
      failure_code: "restore_abandoned",
      sent_at: null,
    });
    expect(
      database.prepare("SELECT processed_at FROM messages WHERE id = 59").get(),
    ).toEqual({ processed_at: expect.any(Number) });
    expect(
      database.prepare("SELECT id FROM deliveries WHERE message_id = 59").all(),
    ).toEqual([]);
  } finally {
    database.close();
  }
});
