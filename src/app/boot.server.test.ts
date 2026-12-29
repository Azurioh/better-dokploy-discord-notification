import { expect, it } from "vitest";
import { boot, INTAKE_SECRET_PURPOSE } from "@/app/boot.server";
import { parseConfig } from "@/app/config.server";
import { openDatabase } from "@/shared/db/database.server";
import { relayState, sessions } from "@/shared/db/schema.server";
import { hashToken } from "@/shared/providers/random.server";
import { createSecretBox } from "@/shared/security/secret-box.server";
import { withDataDirectory } from "@/shared/testing/test-database.server";

it("persists one encrypted intake secret and revokes sessions only when the password changes", async () => {
  await withDataDirectory(async (directory) => {
    const config = parseConfig({
      APP_URL: "http://localhost:3000",
      APP_PASSWORD: "fake-boot-owner-password",
      APP_SECRET: "fake-boot-encryption-key-for-tests",
      DATA_DIR: directory,
    });
    await boot(config);
    const { db, sqlite } = openDatabase(directory);
    try {
      const first = db.select().from(relayState).get();
      expect(first).toBeDefined();
      if (!first) {
        throw new TypeError("Relay state missing");
      }
      const intake = createSecretBox(config.APP_SECRET).decrypt({
        value: first.intakeSecretEncrypted,
        purpose: INTAKE_SECRET_PURPOSE,
      });
      expect(Buffer.from(intake, "base64url")).toHaveLength(32);
      expect(first.intakeSecretHash).toBe(hashToken(intake));
      expect(JSON.stringify(first)).not.toContain(intake);
      expect(JSON.stringify(first)).not.toContain(config.APP_PASSWORD);
      db.insert(sessions)
        .values({
          tokenHash: hashToken("fake-boot-token"),
          createdAt: 1,
          expiresAt: 2,
        })
        .run();
      await boot({
        ...config,
        APP_SECRET: "different-fake-boot-encryption-key-for-tests",
      });
      expect(db.select().from(relayState).all()).toEqual([first]);
      expect(db.select().from(sessions).all()).toHaveLength(1);
      await boot({ ...config, APP_PASSWORD: "new-fake-boot-owner-password" });
      expect(db.select().from(sessions).all()).toEqual([]);
      const updated = db.select().from(relayState).get();
      expect(updated?.passwordHash).not.toBe(first.passwordHash);
      expect(updated?.intakeSecretEncrypted).toBe(first.intakeSecretEncrypted);
    } finally {
      sqlite.close();
    }
  });
});
