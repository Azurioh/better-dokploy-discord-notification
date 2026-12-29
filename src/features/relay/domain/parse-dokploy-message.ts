import { z } from "zod";
import { parseDokployBackupSize } from "@/shared/domain/backup-size";
import {
  type EventKind,
  type EventOutcome,
  eventOutcome,
  type RelayEvent,
} from "@/shared/domain/dokploy-event";
import {
  findDokployEmbed,
  isDokployTest,
} from "@/shared/domain/is-dokploy-test";

const SUCCESS_COLOR = 0x57f287;
const FAILURE_COLOR = 0xed4245;
const FENCE = "\x60\x60\x60";
const CLEANUP_PREFIX = "Docker cleanup for ";
const REMOTE_PREFIX = "Server ";
const EMBED_FIELD = z.object({ name: z.string(), value: z.string() });
const LINK_MARKER = "](";
const HTTP_URL_PREFIX = /^https?:\/\//i;
const UNSAFE_URL_CHARACTERS = /[\s\p{Cc}\\<>]/u;

const OUTCOME_FAMILIES = {
  "Dokploy Build Notification": {
    successTitle: "build successes",
    failureTitle: "build failed",
    success: "deployment_success",
    failure: "deployment_failure",
  },
  "Dokploy Database Backup Notification": {
    successTitle: "database backup successful",
    failureTitle: "database backup failed",
    success: "database_backup_success",
    failure: "database_backup_failure",
  },
  "Dokploy Volume Backup Notification": {
    successTitle: "volume backup successful",
    failureTitle: "volume backup failed",
    success: "volume_backup_success",
    failure: "volume_backup_failure",
  },
  "Dokploy Instance Backup Notification": {
    successTitle: "dokploy backup successful",
    failureTitle: "dokploy backup failed",
    success: "dokploy_backup_success",
    failure: "dokploy_backup_failure",
  },
} satisfies Record<
  string,
  { successTitle: string; failureTitle: string } & Record<
    EventOutcome,
    EventKind
  >
>;

const SIMPLE_FAMILIES = new Map<string, EventKind>([
  ["Dokploy Docker Cleanup Notification", "docker_cleanup"],
  ["Dokploy Restart Notification", "dokploy_restart"],
  ["Dokploy Server Monitoring Alert", "server_threshold"],
]);

const BACKUP_KINDS = new Set<EventKind>([
  "database_backup_success",
  "database_backup_failure",
  "volume_backup_success",
  "volume_backup_failure",
  "dokploy_backup_success",
  "dokploy_backup_failure",
]);
const DEPLOYMENT_KINDS = new Set<EventKind>([
  "deployment_success",
  "deployment_failure",
]);
const OUTCOME_TYPES = new Set(["successful", "failed"]);

function emptyEvent(receivedAt: Date): RelayEvent {
  return {
    kind: "unknown",
    outcome: null,
    situations: [],
    project: null,
    application: null,
    environmentId: null,
    environmentName: null,
    server: null,
    serviceId: null,
    serviceType: null,
    databaseType: null,
    databaseName: null,
    volume: null,
    backupSizeBytes: null,
    errorText: null,
    buildLink: null,
    detailMessage: null,
    receivedAt,
  };
}

function classify(params: {
  footer: string;
  title: string;
  color: number | undefined;
}): EventKind {
  const { footer, title, color } = params;
  for (const [family, definition] of Object.entries(OUTCOME_FAMILIES)) {
    if (family !== footer) {
      continue;
    }
    const normalized = title.toLowerCase();
    if (normalized.includes(definition.successTitle)) {
      return definition.success;
    }
    if (normalized.includes(definition.failureTitle)) {
      return definition.failure;
    }
    if (color === SUCCESS_COLOR) {
      return definition.success;
    }
    if (color === FAILURE_COLOR) {
      return definition.failure;
    }
    break;
  }
  return SIMPLE_FAMILIES.get(footer) ?? "unknown";
}

function readFields(fields: readonly unknown[]): Map<string, string> {
  const values = new Map<string, string>();
  for (const input of fields) {
    const field = EMBED_FIELD.safeParse(input);
    if (!field.success) {
      continue;
    }
    const { name, value } = field.data;
    const label = name
      .replace(/[^A-Za-z ]/g, "")
      .trim()
      .toLowerCase();
    if (label === "type" && OUTCOME_TYPES.has(value.trim().toLowerCase())) {
      continue;
    }
    if (!values.has(label) && value.trim()) {
      values.set(label, value);
    }
  }
  return values;
}

function unfence(value: string | undefined): string | null {
  if (value === undefined) {
    return null;
  }
  if (
    value.length >= FENCE.length * 2 &&
    value.startsWith(FENCE) &&
    value.endsWith(FENCE)
  ) {
    return value.slice(FENCE.length, -FENCE.length);
  }
  return value;
}

function findBuildLink(field: string | undefined): URL | null {
  if (!field?.startsWith("[") || !field.endsWith(")")) {
    return null;
  }
  const marker = field.indexOf(LINK_MARKER);
  if (marker === -1) {
    return null;
  }
  const destination = field.slice(marker + LINK_MARKER.length, -1);
  const wrapped = destination.startsWith("<") && destination.endsWith(">");
  const value = wrapped ? destination.slice(1, -1) : destination;
  if (!HTTP_URL_PREFIX.test(value) || UNSAFE_URL_CHARACTERS.test(value)) {
    return null;
  }
  const link = URL.parse(value);
  return link?.protocol === "http:" || link?.protocol === "https:"
    ? link
    : null;
}

function findCleanupServer(detail: string | null): string | null {
  if (!detail?.startsWith(CLEANUP_PREFIX)) {
    return null;
  }
  const subject = detail.slice(CLEANUP_PREFIX.length).trim();
  const idStart = subject.lastIndexOf(" (");
  if (
    subject.startsWith(REMOTE_PREFIX) &&
    idStart >= REMOTE_PREFIX.length &&
    subject.endsWith(")")
  ) {
    return subject.slice(REMOTE_PREFIX.length, idStart).trim() || null;
  }
  return subject || null;
}

/**
 * Parses the first embed in a native Dokploy Discord notification.
 * @param params Raw payload and its receipt time.
 * @returns A normalized event, including unknown events for malformed payloads.
 */
export function parseDokployMessage(params: {
  rawBody: string;
  receivedAt: Date;
}): RelayEvent {
  const { rawBody, receivedAt } = params;
  const event = emptyEvent(receivedAt);
  const embed = findDokployEmbed(rawBody);
  if (!embed) {
    return event;
  }
  if (!embed.footer) {
    return isDokployTest(rawBody) ? { ...event, kind: "test" } : event;
  }
  const kind = classify({
    footer: embed.footer.text.trim(),
    title: embed.title ?? "",
    color: embed.color,
  });
  if (kind === "unknown") {
    return event;
  }

  const fields = readFields(embed.fields ?? []);
  const deployment = DEPLOYMENT_KINDS.has(kind);
  const link = deployment
    ? findBuildLink(fields.get("build link")?.trim())
    : null;
  const detailMessage = unfence(fields.get("message"));
  const server =
    kind === "docker_cleanup"
      ? findCleanupServer(detailMessage)
      : (fields.get("server name") ?? null);

  return {
    ...event,
    kind,
    outcome: eventOutcome(kind),
    project: fields.get("project") ?? null,
    application: fields.get("application") ?? null,
    environmentId: link?.searchParams.get("environmentId") || null,
    environmentName: deployment ? (fields.get("environment") ?? null) : null,
    server,
    serviceId: link?.searchParams.get("service") || null,
    serviceType:
      fields.get("service type") ??
      (deployment ? (fields.get("type") ?? null) : null),
    databaseType: fields.get("database") ?? null,
    databaseName: fields.get("database name") ?? null,
    volume: fields.get("volume name") ?? null,
    backupSizeBytes: BACKUP_KINDS.has(kind)
      ? parseDokployBackupSize(fields.get("backup size") ?? "")
      : null,
    errorText: unfence(fields.get("error message")),
    buildLink: link?.href ?? null,
    detailMessage,
  };
}
