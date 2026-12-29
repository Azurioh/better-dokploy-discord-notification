import { describe, expect, it } from "vitest";
import { parseDokployMessage } from "@/features/relay/domain/parse-dokploy-message";
import type { RelayEvent } from "@/shared/domain/dokploy-event";
import {
  DOKPLOY_PAYLOADS,
  withoutDecoration,
} from "@/shared/testing/dokploy-payloads";
import { eventFixture } from "@/shared/testing/event-builder";

const { receivedAt } = eventFixture();
const BUILD_URL =
  "https://dokploy.example.com/project/pRoJ123?environmentId=eNv456&service=aPp789&tab=deployments";
const BUILD = {
  project: "my-project",
  application: "api",
  serviceType: "application",
  environmentId: "eNv456",
  serviceId: "aPp789",
  buildLink: BUILD_URL,
};
const DATABASE = {
  project: "my-project",
  application: "my-postgres",
  databaseType: "postgres",
  databaseName: "appdb",
};
const VOLUME = {
  project: "my-project",
  application: "nightly-uploads",
  serviceType: "application",
  volume: "uploads_data",
};
const BACKUP_ERROR = "Command execution failed: exit code 1";
const EXPECTED = {
  test: {},
  deployment_success: {
    ...BUILD,
    outcome: "success",
    environmentName: "production",
  },
  deployment_failure: {
    ...BUILD,
    outcome: "failure",
    errorText: "npm ERR! code ELIFECYCLE\nnpm ERR! errno 1",
  },
  database_backup_success: { ...DATABASE, outcome: "success" },
  database_backup_failure: {
    ...DATABASE,
    outcome: "failure",
    errorText: BACKUP_ERROR,
  },
  volume_backup_success: { ...VOLUME, outcome: "success" },
  volume_backup_failure: {
    ...VOLUME,
    outcome: "failure",
    errorText: BACKUP_ERROR,
  },
  dokploy_backup_success: { outcome: "success", backupSizeBytes: 13002342 },
  dokploy_backup_failure: { outcome: "failure", errorText: "upload failed" },
  docker_cleanup: {
    outcome: "success",
    server: "dokploy",
    detailMessage: "Docker cleanup for dokploy",
  },
  dokploy_restart: { outcome: "success" },
  server_threshold: {
    server: "Dokploy",
    detailMessage: "CPU usage (93.41%) exceeded threshold (90.00%)",
  },
} satisfies Record<keyof typeof DOKPLOY_PAYLOADS, Partial<RelayEvent>>;

function parse(payload: unknown): RelayEvent {
  return parseDokployMessage({ rawBody: JSON.stringify(payload), receivedAt });
}

describe("parseDokployMessage", () => {
  for (const [kind, payload] of Object.entries(DOKPLOY_PAYLOADS)) {
    it(`parses ${kind} with and without decoration`, () => {
      const expected = Object.entries(EXPECTED).find(
        ([key]) => key === kind,
      )?.[1];
      const event = parse(payload);
      expect(event).toEqual(eventFixture({ kind: event.kind, ...expected }));
      expect(event.kind).toBe(kind);
      expect(parse(withoutDecoration(payload))).toEqual(event);
    });
  }

  it.each([
    "{",
    "null",
    "[]",
    "{}",
    '{"embeds":[]}',
    '{"embeds":[123]}',
    '{"embeds":[{"color":5763719,"title":"Other"}]}',
  ])("returns unknown for malformed body %s", (rawBody) => {
    expect(parseDokployMessage({ rawBody, receivedAt })).toEqual(
      eventFixture(),
    );
  });

  it("uses the title before the colour and uses the colour as fallback", () => {
    const [embed] = DOKPLOY_PAYLOADS.deployment_success.embeds;
    expect(parse({ embeds: [{ ...embed, color: 0xed4245 }] }).kind).toBe(
      "deployment_success",
    );
    expect(
      parse({ embeds: [{ ...embed, title: "Unknown", color: 0xed4245 }] }).kind,
    ).toBe("deployment_failure");
    expect(
      parse({ embeds: [{ ...embed, title: "Unknown", color: 0 }] }).kind,
    ).toBe("unknown");
  });

  it("reads either Type order and ignores malformed field names and values", () => {
    const [embed] = DOKPLOY_PAYLOADS.deployment_success.embeds;
    const fields = [
      { name: "Type", value: "Successful" },
      { name: 7, value: "bad" },
      { name: "Project", value: 42 },
      { name: "Type", value: "compose" },
    ];
    expect(parse({ embeds: [{ ...embed, fields }] })).toMatchObject({
      kind: "deployment_success",
      project: null,
      serviceType: "compose",
    });
  });

  it.each([
    "javascript:alert(1)",
    "https://",
    "ftp://example.com",
    "//example.com",
    "https://example.com/\nmalformed",
  ])("ignores an unsafe link (%s) and keeps the event", (url) => {
    const [embed] = DOKPLOY_PAYLOADS.deployment_success.embeds;
    const fields = [
      ...embed.fields.slice(0, -1),
      { name: "Build Link", value: `[Build](${url})` },
    ];
    expect(parse({ embeds: [{ ...embed, fields }] })).toMatchObject({
      kind: "deployment_success",
      project: "my-project",
      environmentId: null,
      serviceId: null,
      buildLink: null,
    });
  });

  it("supports angle-wrapped local HTTP links", () => {
    const [embed] = DOKPLOY_PAYLOADS.deployment_success.embeds;
    const fields = [
      {
        name: "Build Link",
        value:
          "[Build](<http://127.0.0.1:3000/project/x?service=abc&environmentId=def>)",
      },
    ];
    expect(parse({ embeds: [{ ...embed, fields }] })).toMatchObject({
      buildLink:
        "http://127.0.0.1:3000/project/x?service=abc&environmentId=def",
      environmentId: "def",
      serviceId: "abc",
    });
  });

  it("only removes the outer code fence from a one-megabyte error", () => {
    const [embed] = DOKPLOY_PAYLOADS.volume_backup_failure.embeds;
    const fence = "\x60\x60\x60";
    const error = ` \n${fence}${"x".repeat(1024 * 1024)}${fence}\n `;
    const fields = [{ name: "Error Message", value: fence + error + fence }];
    expect(parse({ embeds: [{ ...embed, fields }] }).errorText).toBe(error);
  });

  it("reads a backup size in each backup family", () => {
    for (const key of [
      "database_backup_success",
      "volume_backup_success",
      "dokploy_backup_success",
    ] as const) {
      const [embed] = DOKPLOY_PAYLOADS[key].embeds;
      const fields = [{ name: "Backup Size", value: "12 MB (13002342 bytes)" }];
      expect(parse({ embeds: [{ ...embed, fields }] }).backupSizeBytes).toBe(
        13002342,
      );
    }
  });

  it("extracts a remote cleanup server name containing parentheses", () => {
    const [embed] = DOKPLOY_PAYLOADS.docker_cleanup.embeds;
    const fields = [
      {
        name: "Message",
        value: "Docker cleanup for Server primary (EU) (server-id)",
      },
    ];
    expect(parse({ embeds: [{ ...embed, fields }] }).server).toBe(
      "primary (EU)",
    );
  });
});
