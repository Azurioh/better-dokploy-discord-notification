import { request as httpRequest } from "node:http";
import { join } from "node:path";
import Sqlite from "better-sqlite3";
import { INTAKE_SECRET_PURPOSE } from "@/app/boot.server";
import { createSecretBox } from "@/shared/security/secret-box.server";
import { DOKPLOY_PAYLOADS } from "@/shared/testing/dokploy-payloads";
import { TEST_PASSWORD, testEnvironment } from "./support/seed";
import { expect, test } from "./support/server";

const INTAKE_PATH = "/api/webhooks/dokploy";
const CHUNK_SIZE = 64 * 1024;
const MAX_BODY_BYTES = 1024 * 1024;

function openIntakeDatabase(directory: string) {
  const db = new Sqlite(join(directory, "relais.db"));
  return { db, [Symbol.dispose]: () => db.close() };
}

function intakeSecret(params: { origin: string; dataDir: string }) {
  const { origin, dataDir } = params;
  using database = openIntakeDatabase(dataDir);
  const { db } = database;
  const credentials = db
    .prepare<[], { encrypted: string }>(
      "SELECT intake_secret_encrypted AS encrypted FROM relay_state",
    )
    .get();
  const { APP_SECRET } = testEnvironment({
    port: Number(new URL(origin).port),
    dataDir,
    password: TEST_PASSWORD,
    appUrl: origin,
  });
  return createSecretBox(APP_SECRET).decrypt({
    value: credentials?.encrypted ?? "",
    purpose: INTAKE_SECRET_PURPOSE,
  });
}

function postChunks(params: {
  origin: string;
  path: string;
  bodyBytes: number;
}) {
  const { origin, path, bodyBytes } = params;
  return new Promise<number | undefined>((resolve, reject) => {
    const request = httpRequest(
      {
        hostname: new URL(origin).hostname,
        port: new URL(origin).port,
        path,
        method: "POST",
      },
      (response) => {
        response.resume();
        resolve(response.statusCode);
      },
    );
    request.once("error", reject);
    const chunk = Buffer.alloc(CHUNK_SIZE, 97);
    for (let remaining = bodyBytes; remaining > 0; remaining -= CHUNK_SIZE) {
      request.write(chunk.subarray(0, Math.min(remaining, CHUNK_SIZE)));
    }
    request.end();
  });
}

test("stores raw Dokploy traffic at its exact URL without an owner session", async ({
  request,
  relay,
}) => {
  const secret = intakeSecret(relay);
  const address = `${relay.origin}${INTAKE_PATH}/${secret}`;
  const bodies = [
    ...Object.values(DOKPLOY_PAYLOADS).map((value) =>
      JSON.stringify(value, null, 2),
    ),
    " \uFEFFplain text 🙂\n",
    "{invalid",
    "",
  ];
  for (const body of bodies) {
    const response = await request.post(address, {
      data: body,
      maxRedirects: 0,
    });
    expect(response.status()).toBe(204);
    expect(await response.text()).toBe("");
    expect(response.headers()["referrer-policy"]).toBe("no-referrer");
  }
  for (const wrong of ["fake-wrong-secret", secret.slice(0, -1)]) {
    const response = await request.post(
      `${relay.origin}${INTAKE_PATH}/${wrong}`,
      { maxRedirects: 0 },
    );
    expect(response.status()).toBe(404);
    expect(await response.text()).toBe("");
  }
  for (const method of ["GET", "HEAD", "OPTIONS", "PUT", "DELETE", "PATCH"]) {
    const response = await request.fetch(address, { method, maxRedirects: 0 });
    expect(response.status()).toBe(405);
    expect(response.headers().allow).toBe("POST");
  }
  expect(
    await postChunks({
      origin: relay.origin,
      path: `${INTAKE_PATH}/${secret}`,
      bodyBytes: MAX_BODY_BYTES + 1,
    }),
  ).toBe(413);
  using database = openIntakeDatabase(relay.dataDir);
  const { db } = database;
  expect(
    db
      .prepare(
        "SELECT raw_body, origin, processed_at FROM messages ORDER BY id",
      )
      .all(),
  ).toEqual(
    bodies.map((body) => ({
      raw_body: body,
      origin: "dokploy",
      processed_at: null,
    })),
  );
  expect(
    db.prepare("SELECT last_test_at FROM relay_state").get(),
  ).toHaveProperty("last_test_at", expect.any(Number));
  db.exec("DROP TABLE messages");
  const failed = await request.post(address, {
    data: "unpersistable",
    maxRedirects: 0,
  });
  expect(failed.status()).toBe(500);
  expect(await failed.text()).toBe("");
});

test("keeps neighbouring and non-matching webhook paths behind the session gate", async ({
  relay,
}) => {
  for (const path of [
    `${INTAKE_PATH}-other/fake-segment`,
    `${INTAKE_PATH}/fake-segment/extra`,
    `${INTAKE_PATH}/fake-segment/`,
    `${INTAKE_PATH}/fake%2Fsegment`,
    `${INTAKE_PATH}/fake%5csegment`,
    `${INTAKE_PATH.toUpperCase()}/fake-segment`,
  ]) {
    expect(
      await postChunks({ origin: relay.origin, path, bodyBytes: 0 }),
      path,
    ).toBe(302);
  }
  for (const path of [`${INTAKE_PATH}/%2e`, `${INTAKE_PATH}/fake-segment/..`]) {
    // Nitro rejects raw dot segments before they reach the session middleware.
    expect(await postChunks({ origin: relay.origin, path, bodyBytes: 0 })).toBe(
      400,
    );
  }
});

test("keeps the address masked, copies it on demand and validates the Dokploy test without a reload", async ({
  page,
  request,
  relay,
  context,
}) => {
  const secret = intakeSecret(relay);
  const oldAddress = `${relay.origin}${INTAKE_PATH}/${secret}`;
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(`${relay.origin}/connexion`);
  await page.getByLabel("Mot de passe").fill(TEST_PASSWORD);
  await page.getByLabel("Mot de passe").press("Enter");
  await expect(
    page.getByRole("heading", { name: "Connecter Dokploy" }),
  ).toBeVisible();

  const [query, settings] = await Promise.all([
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname.startsWith("/_serverFn/") &&
        response.request().method() === "GET",
    ),
    page.reload(),
  ]);
  expect((await settings?.text())?.includes(secret)).toBe(false);
  expect((await query.text()).includes(secret)).toBe(false);
  await expect(page.getByText("En attente du test de Dokploy")).toBeVisible();
  expect((await page.content()).includes(secret)).toBe(false);

  const revealRequest = page.waitForRequest(
    (request) =>
      new URL(request.url()).pathname.startsWith("/_serverFn/") &&
      request.method() === "POST",
  );
  await page.getByRole("button", { name: "Copier l’adresse" }).click();
  const reveal = await revealRequest;
  await expect(
    page.getByRole("button", { name: "Adresse copiée" }),
  ).toBeVisible();
  const address = await page.evaluate(() => navigator.clipboard.readText());
  expect(address === oldAddress).toBe(true);
  expect((await page.content()).includes(secret)).toBe(false);

  const headers = { origin: relay.origin, "x-tsr-serverfn": "true" };
  const withoutSession = await request.post(reveal.url(), { headers });
  expect(withoutSession.status()).toBe(401);
  expect((await withoutSession.text()).includes(secret)).toBe(false);
  const crossOrigin = await page.request.post(reveal.url(), {
    headers: { ...headers, origin: "https://other.invalid" },
  });
  expect(crossOrigin.status()).toBe(403);
  expect((await crossOrigin.text()).includes(secret)).toBe(false);

  const delivered = await request.post(address, {
    data: DOKPLOY_PAYLOADS.test,
    maxRedirects: 0,
  });
  expect(delivered.status()).toBe(204);
  const received = page.getByText(
    /Test reçu aujourd’hui à \d{2}:\d{2}, tout fonctionne/,
  );
  await expect(received).toBeVisible({ timeout: 8_000 });
  await expect(received.locator("span")).toHaveClass(/bg-success/);

  await page
    .getByRole("button", { name: "Créer une nouvelle adresse" })
    .click();
  await expect(
    page.getByText(
      "L’ancienne adresse cessera de fonctionner aussitôt. Remplace-la dans Dokploy.",
    ),
  ).toBeVisible();
  await page.getByRole("button", { name: "Annuler" }).click();
  expect((await request.post(address, { maxRedirects: 0 })).status()).toBe(204);
  await page
    .getByRole("button", { name: "Créer une nouvelle adresse" })
    .click();
  await page
    .getByRole("button", { name: "Créer une nouvelle adresse" })
    .click();
  await expect(
    page.getByText("Nouvelle adresse créée.", { exact: false }),
  ).toBeVisible();
  await expect(page.getByText("En attente du test de Dokploy")).toBeVisible();
  expect((await request.post(address, { maxRedirects: 0 })).status()).toBe(404);

  await page.getByRole("button", { name: "Copier l’adresse" }).click();
  await expect(
    page.getByRole("button", { name: "Adresse copiée" }),
  ).toBeVisible();
  const newAddress = await page.evaluate(() => navigator.clipboard.readText());
  expect(newAddress !== oldAddress).toBe(true);
  expect((await request.post(newAddress, { maxRedirects: 0 })).status()).toBe(
    204,
  );
});

test("replaces an unreadable address and offers manual copying when clipboard access is unavailable", async ({
  page,
  request,
  relay,
}) => {
  const secret = intakeSecret(relay);
  const oldAddress = `${relay.origin}${INTAKE_PATH}/${secret}`;
  using database = openIntakeDatabase(relay.dataDir);
  const inaccessible = createSecretBox(
    "fake-rotated-encryption-key-for-browser-tests",
  ).encrypt({
    value: secret,
    purpose: INTAKE_SECRET_PURPOSE,
  });
  database.db
    .prepare("UPDATE relay_state SET intake_secret_encrypted = ?")
    .run(inaccessible);

  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  await page.goto(`${relay.origin}/connexion`);
  await page.getByLabel("Mot de passe").fill(TEST_PASSWORD);
  await page.getByLabel("Mot de passe").press("Enter");
  await expect(page.getByRole("alert")).toContainText("APP_SECRET a changé");
  await expect(
    page.getByRole("button", { name: "Copier l’adresse" }),
  ).toHaveCount(0);
  expect((await request.post(oldAddress, { maxRedirects: 0 })).status()).toBe(
    204,
  );

  await page
    .getByRole("button", { name: "Créer une nouvelle adresse" })
    .click();
  await page
    .getByRole("button", { name: "Créer une nouvelle adresse" })
    .click();
  await page.getByRole("button", { name: "Copier l’adresse" }).click();
  const field = page.getByRole("textbox", {
    name: "Adresse à copier manuellement",
  });
  await expect(field).toBeVisible();
  await field.focus();
  expect(
    await field.evaluate(
      (input) =>
        input instanceof HTMLInputElement &&
        input.selectionStart === 0 &&
        input.selectionEnd === input.value.length,
    ),
  ).toBe(true);
  const address = await field.inputValue();
  expect(address !== oldAddress).toBe(true);
  expect((await request.post(address, { maxRedirects: 0 })).status()).toBe(204);
});
