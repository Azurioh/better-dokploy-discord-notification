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
