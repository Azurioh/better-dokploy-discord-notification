import { join } from "node:path";
import Sqlite from "better-sqlite3";
import { destinationPurpose } from "@/shared/discord/destination-purpose";
import { createSecretBox } from "@/shared/security/secret-box.server";

/** A fake configuration used only by the browser tests. */
export const TEST_PASSWORD = "browser-test-password";
const TEST_SECRET = "fake-browser-test-secret-at-least-32-characters";

const DISCORD_TRANSPORT = `
const fetchNetwork = globalThis.fetch;
globalThis.fetch = async (input, options) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname !== "discord.com") {
    return fetchNetwork(input, options);
  }
  if (options?.redirect !== "error" || url.protocol !== "https:" || !url.pathname.startsWith("/api/v10/webhooks/")) {
    throw new TypeError("Unexpected Discord request");
  }
  const token = url.pathname.split("/").at(-1);
  if (options.method === "GET") {
    return Response.json({ name: "Studio" });
  }
  const payload = JSON.parse(options.body);
  if (payload.content?.includes("Rule browser test")) {
    const { users, roles, parse } = payload.allowed_mentions;
    if (!payload.content.includes("@everyone") || users.length || roles.length || parse.length) {
      return Response.json({ code: 50035 }, { status: 400 });
    }
  }
  if (token === "fake-token-for-failed-test") {
    return Response.json({ code: 10015 }, { status: 404 });
  }
  return Response.json({ id: "100000000000000009" });
};
`;

/** Builds the isolated server environment for a test process. */
export function testEnvironment(params: {
  port: number;
  dataDir: string;
  password: string;
  appUrl: string;
}) {
  const { port, dataDir, password, appUrl } = params;
  return {
    NODE_ENV: "production",
    NODE_OPTIONS: `--import=data:text/javascript;base64,${Buffer.from(DISCORD_TRANSPORT).toString("base64")}`,
    HOST: "127.0.0.1",
    PORT: String(port),
    APP_URL: appUrl,
    APP_PASSWORD: password,
    APP_SECRET: TEST_SECRET,
    DATA_DIR: dataDir,
    TZ: "Europe/Paris",
  };
}

const DISPATCH_DELAY_MS = 60_000;
const DAY_MS = 86_400_000;
const RAW_LINE_LENGTH = 24_000;
const RETRY_DESTINATION_ID = 2;

function activityPayload(content: string) {
  return JSON.stringify({
    username: "Relais",
    content,
    embeds: [],
    allowed_mentions: { users: [], roles: [], parse: [] },
  });
}

/** Seeds each activity result with deterministic IDs and a paused retry channel. */
export function seedActivity({
  dataDir,
  refused,
}: {
  dataDir: string;
  refused?: boolean;
}) {
  const database = new Sqlite(join(dataDir, "relais.db"));
  const now = Date.now();
  const rawBody =
    "<b>Journal</b><script>window.activityMarker=true</script> [Lien](javascript:void(0)) שלום " +
    "x".repeat(RAW_LINE_LENGTH);
  try {
    database.transaction(() => {
      database.exec(`
        INSERT INTO rules (id, name, active, events, conditions, mention_here, mention_everyone,
          content_template, title_template, keep_details, created_at, updated_at)
        VALUES (1, 'Déploiements', 1, '[]', '{}', 0, 0, '', '', 1, 0, 0);
      `);
      const addDestination = database.prepare(`
        INSERT INTO destinations (id, name, webhook_id, token_encrypted, webhook_name, created_at)
        VALUES (?, ?, ?, ?, 'Relais', ?)
      `);
      for (const [id, name] of [
        [1, "mises-en-production"],
        [RETRY_DESTINATION_ID, "alertes"],
      ] as const) {
        const webhookId = `10000000000000000${id}`;
        const token = createSecretBox(TEST_SECRET).encrypt({
          value: "fake-token-for-tests",
          purpose: destinationPurpose({ webhookId, threadId: "" }),
        });
        addDestination.run(id, name, webhookId, token, now);
        if (id === RETRY_DESTINATION_ID) {
          database
            .prepare(
              "INSERT INTO webhook_controls (webhook_id, blocked_until) VALUES (?, ?)",
            )
            .run(webhookId, now + DISPATCH_DELAY_MS);
        }
      }
      database
        .prepare(
          "INSERT INTO environments VALUES ('prod', 'Production', 'Studio', ?)",
        )
        .run(now);
      database
        .prepare(`
        WITH RECURSIVE seq(id) AS (VALUES(1) UNION ALL SELECT id + 1 FROM seq WHERE id < 52)
        INSERT INTO messages (id, origin, received_at, processed_at, kind, project, application)
        SELECT id, 'dokploy', ?, ?, 'docker_cleanup', 'Historique', 'Archive ' || id FROM seq
      `)
        .run(now - 3 * DAY_MS, now);
      const addMessage = database.prepare(`
        INSERT INTO messages (id, origin, received_at, processed_at, kind, project, application, environment_id, raw_body)
        VALUES (?, 'dokploy', ?, ?, ?, 'Studio', ?, 'prod', ?)
      `);
      addMessage.run(
        53,
        now - 3 * DAY_MS,
        now,
        "deployment_failure",
        "Aucune livraison",
        "{}",
      );
      addMessage.run(
        54,
        now - DAY_MS,
        now,
        "test",
        "Connexion",
        '{"embeds":[{"title":"Test Dokploy"}]}',
      );
      addMessage.run(55, now, now, "deployment_success", "En file", "{}");
      addMessage.run(56, now, now, "deployment_success", "Deux salons", "{}");
      addMessage.run(57, now, now, "deployment_success", "Un salon", "{}");
      addMessage.run(58, now, now, "deployment_success", "API", rawBody);
      const addDelivery = database.prepare(`
        INSERT INTO deliveries (message_id, rule_id, rule_key, rule_name, destination_id, destination_name,
          destination_webhook_id, destination_thread_id, payload, status, attempts, next_attempt_at,
          failure_code, sent_at, failed_at, created_at)
        VALUES (@message, 1, 'rule:1', 'Déploiements', @destination, @name,
          (SELECT webhook_id FROM destinations WHERE id = @destination), '', @payload, @status,
          @attempts, @nextAttempt, @failure, @sentAt, @failedAt, @createdAt)
      `);
      const releaseAfterTest = now + DISPATCH_DELAY_MS;
      addDelivery.run({
        message: 55,
        destination: 2,
        name: "alertes",
        payload: activityPayload("En file"),
        status: "pending",
        attempts: 1,
        nextAttempt: releaseAfterTest,
        failure: null,
        sentAt: null,
        failedAt: null,
        createdAt: now,
      });
      for (const message of [56, 57, 58]) {
        addDelivery.run({
          message,
          destination: 1,
          name: "mises-en-production",
          payload: activityPayload("Message pour la production"),
          status: "sent",
          attempts: 1,
          nextAttempt: null,
          failure: null,
          sentAt: now,
          failedAt: null,
          createdAt: now,
        });
      }
      addDelivery.run({
        message: 56,
        destination: 2,
        name: "alertes",
        payload: activityPayload("Message pour les alertes"),
        status: "sent",
        attempts: 1,
        nextAttempt: null,
        failure: null,
        sentAt: now,
        failedAt: null,
        createdAt: now,
      });
      addDelivery.run({
        message: 58,
        destination: 2,
        name: "alertes",
        payload: activityPayload("Message pour les alertes"),
        status: "failed",
        attempts: 6,
        nextAttempt: null,
        failure: "discord_unavailable",
        sentAt: null,
        failedAt: now,
        createdAt: now,
      });
      if (refused) {
        database
          .prepare("UPDATE destinations SET status = 'refused' WHERE id = ?")
          .run(RETRY_DESTINATION_ID);
        database
          .prepare(`
          UPDATE deliveries SET status = 'failed', failed_at = ?, failure_code = 'webhook_refused', next_attempt_at = NULL
          WHERE message_id IN (55, 58) AND destination_id = ?
        `)
          .run(now, RETRY_DESTINATION_ID);
      }
    })();
  } finally {
    database.close();
  }
}

/** Replaces the retry destination with a held webhook that will reject the resend. */
export function replaceActivityResendDestination(dataDir: string) {
  const database = new Sqlite(join(dataDir, "relais.db"));
  const webhookId = "100000000000000008";
  try {
    database.transaction(() => {
      database.exec("DELETE FROM deliveries WHERE message_id = 55");
      database
        .prepare(
          "UPDATE destinations SET name = 'News', webhook_id = ?, token_encrypted = ? WHERE id = ?",
        )
        .run(
          webhookId,
          createSecretBox(TEST_SECRET).encrypt({
            value: "fake-token-for-failed-test",
            purpose: destinationPurpose({ webhookId, threadId: "" }),
          }),
          RETRY_DESTINATION_ID,
        );
      database
        .prepare(
          "INSERT INTO webhook_controls (webhook_id, blocked_until) VALUES (?, ?)",
        )
        .run(webhookId, Date.now() + DISPATCH_DELAY_MS);
    })();
  } finally {
    database.close();
  }
}

/** Releases the paused test destination so the worker can confirm its resend. */
export function releaseActivityResend(dataDir: string) {
  const database = new Sqlite(join(dataDir, "relais.db"));
  try {
    database
      .prepare(`
        UPDATE webhook_controls SET blocked_until = NULL
        WHERE webhook_id = (SELECT webhook_id FROM destinations WHERE id = ?)
      `)
      .run(RETRY_DESTINATION_ID);
  } finally {
    database.close();
  }
}

/** Seeds a small fictional workspace for browser audits and documentation. */
export function seedScreens(dataDir: string) {
  seedActivity({ dataDir });
  const database = new Sqlite(join(dataDir, "relais.db"));
  const now = Date.now();
  try {
    database.transaction(() => {
      database.exec(`
        DELETE FROM messages WHERE id < 49;
        UPDATE rules SET
          name = 'Échecs en production',
          events = '["deployment_failure"]',
          conditions = '[{"field":"environment","operator":"is","value":"Production"}]',
          title_template = 'Échec de {projet} / {application}',
          content_template = 'Le déploiement de {application} a échoué.'
        WHERE id = 1;
        INSERT INTO rule_destinations VALUES (1, 1), (1, 2);
        INSERT INTO people (id, kind, name, discord_id, created_at)
          VALUES (1, 'role', 'Équipe technique', '100000000000000001', 0),
                 (2, 'user', 'Camille', '100000000000000002', 0);
        INSERT INTO rule_people VALUES (1, 1);
        UPDATE messages SET project = 'Boutique', application = 'Site',
          kind = 'deployment_failure', outcome = 'failure', environment_name = 'Production',
          error_text = 'Le service n’a pas démarré.'
        WHERE id = 58;
        UPDATE messages SET project = 'Boutique', application = 'API',
          outcome = 'success', environment_name = 'Production'
        WHERE id = 57;
        UPDATE messages SET project = 'Journal', application = 'Site',
          outcome = 'success', environment_name = 'Production'
        WHERE id = 56;
        UPDATE messages SET project = 'Journal', application = 'Archive',
          kind = 'database_backup_failure', outcome = 'failure'
        WHERE id = 55;
        UPDATE deliveries SET rule_name = 'Échecs en production' WHERE rule_id = 1;
        UPDATE relay_state SET default_destination_id = 1 WHERE id = 1;
      `);
      database
        .prepare(
          "UPDATE deliveries SET payload = ? WHERE message_id = 58 AND status = 'sent'",
        )
        .run(
          activityPayload(
            "<@&100000000000000001> <@100000000000000002> <@&100000000000000003> <@100000000000000004>",
          ),
        );
      database.prepare("UPDATE messages SET raw_body = ? WHERE id = 58").run(
        JSON.stringify({
          embeds: [
            {
              title: "Déploiement échoué",
              description: "Le service Boutique / Site n’a pas démarré.",
              color: 0xed4245,
            },
          ],
        }),
      );
      database
        .prepare("UPDATE messages SET received_at = ? WHERE id = 58")
        .run(now);
    })();
  } finally {
    database.close();
  }
}
