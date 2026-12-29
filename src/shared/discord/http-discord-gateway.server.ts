import { z } from "zod";
import type {
  DiscordGateway,
  FailureCode,
  InspectResult,
  SendResult,
} from "@/shared/discord/discord-gateway";
import type { DiscordMessage } from "@/shared/discord/discord-message";
import { scrubWebhookAddresses } from "@/shared/discord/scrub-webhook-addresses";
import {
  buildWebhookUrl,
  type WebhookAddress,
} from "@/shared/discord/webhook-address";

const TIMEOUT_MS = 10_000;
const LIMIT_BYTES = 64 * 1024;
const SECOND_MS = 1_000;
const HOUR_MS = 3_600_000;
const CONNECTION_ERRORS = new Set([
  "ENOTFOUND",
  "EAI_AGAIN",
  "ECONNREFUSED",
  "UND_ERR_CONNECT_TIMEOUT",
  "ENETUNREACH",
  "EHOSTUNREACH",
]);
const CONNECTION_ERROR = z.object({ cause: z.object({ code: z.string() }) });
const ERROR_BODY = z.object({ code: z.number() });
const RATE_BODY = z.object({
  retry_after: z.number().optional(),
  global: z.boolean().optional(),
});
const INSPECT_BODY = z.object({ name: z.string().trim().min(1).max(80) });
const MESSAGE_BODY = z.object({ id: z.string().regex(/^[0-9]{17,20}$/) });
const UNCERTAIN = { status: "uncertain", code: "delivery_uncertain" } as const;

async function readJson(response: Response): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) {
    return undefined;
  }
  try {
    const buffer = new Uint8Array(LIMIT_BYTES);
    let bytes = 0;
    for (
      let chunk = await reader.read();
      !chunk.done;
      chunk = await reader.read()
    ) {
      if (bytes + chunk.value.byteLength > LIMIT_BYTES) {
        void reader.cancel().catch(() => undefined);
        return undefined;
      }
      buffer.set(chunk.value, bytes);
      bytes += chunk.value.byteLength;
    }
    const value: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        buffer.subarray(0, bytes),
      ),
    );
    return value;
  } catch {
    return undefined;
  } finally {
    reader.releaseLock();
  }
}

function seconds(value: string | null): number {
  if (!value || !/^[0-9]+(?:\.[0-9]+)?$/.test(value.trim())) {
    return 0;
  }
  return Number(value) * SECOND_MS;
}

function rateLimitHold(headers: Headers): number | null {
  const delay = seconds(headers.get("X-RateLimit-Reset-After"));
  return headers.get("X-RateLimit-Remaining") === "0" && delay > 0
    ? Math.ceil(Math.min(delay, HOUR_MS))
    : null;
}

function rejectedCode(params: { status: number; body: unknown }): FailureCode {
  const { status, body } = params;
  const payload = ERROR_BODY.safeParse(body);
  switch (payload.data?.code) {
    case 50035:
      return "invalid_message";
    case 220001:
      return "thread_required";
    case 220003:
      return "thread_invalid";
    default:
      return status === 403 ? "access_denied" : "request_rejected";
  }
}

function classify(params: {
  response: Response;
  body: unknown;
}): Exclude<SendResult, { status: "sent" }> {
  const { response, body } = params;
  const { status, headers } = response;
  if (status === 429) {
    const rate = RATE_BODY.safeParse(body).data;
    const retry = Math.max(
      seconds(headers.get("Retry-After")),
      (rate?.retry_after ?? 0) * SECOND_MS,
    );
    return {
      status: "rate_limited",
      retryAfterMs: Math.ceil(Math.min(HOUR_MS, Math.max(SECOND_MS, retry))),
      global:
        rate?.global === true || headers.get("X-RateLimit-Global") === "true",
    };
  }
  if (status >= 500) {
    return { status: "unavailable", code: "discord_unavailable" };
  }
  const code = ERROR_BODY.safeParse(body).data?.code;
  if (
    status === 401 ||
    status === 404 ||
    (status >= 400 && (code === 10015 || code === 50027))
  ) {
    return { status: "refused", code: "webhook_refused" };
  }
  if (status >= 400) {
    return { status: "rejected", code: rejectedCode({ status, body }) };
  }
  return UNCERTAIN;
}

function safeWebhookName(params: {
  name: string;
  address: WebhookAddress;
}): string {
  const { name, address } = params;
  if (
    name.includes(address.token) ||
    name.includes(address.webhookId) ||
    /https?:\/\/|\/webhooks\//i.test(name)
  ) {
    return "Discord";
  }
  return scrubWebhookAddresses(name);
}

function publicMessage(message: DiscordMessage): DiscordMessage {
  return {
    ...message,
    username: scrubWebhookAddresses(message.username),
    content: scrubWebhookAddresses(message.content),
    embeds: message.embeds.map(({ title, description, fields, ...embed }) => ({
      ...embed,
      title: scrubWebhookAddresses(title),
      ...(description === undefined
        ? {}
        : { description: scrubWebhookAddresses(description) }),
      ...(fields === undefined
        ? {}
        : {
            fields: fields.map(({ name, value, inline }) => ({
              name: scrubWebhookAddresses(name),
              value: scrubWebhookAddresses(value),
              inline,
            })),
          }),
    })),
  };
}

/** Calls Discord's canonical webhook endpoint using an injectable transport. */
export class HttpDiscordGateway implements DiscordGateway {
  constructor(private readonly request: typeof fetch = globalThis.fetch) {}

  private async exchange(params: {
    address: WebhookAddress;
    message?: DiscordMessage;
  }) {
    const { address, message } = params;
    const url = buildWebhookUrl({ address, send: message !== undefined });
    if (!url) {
      return { status: "rejected", code: "invalid_webhook_address" } as const;
    }
    try {
      const response = await this.request(url, {
        method: message ? "POST" : "GET",
        headers: message ? { "Content-Type": "application/json" } : undefined,
        body: message ? JSON.stringify(publicMessage(message)) : undefined,
        redirect: "error",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      return {
        status: "response",
        response,
        body: await readJson(response),
      } as const;
    } catch (error) {
      const connection = CONNECTION_ERROR.safeParse(error);
      if (
        connection.success &&
        CONNECTION_ERRORS.has(connection.data.cause.code)
      ) {
        return { status: "unavailable", code: "discord_unavailable" } as const;
      }
      return UNCERTAIN;
    }
  }

  /** Fetches the webhook name without exposing raw metadata. */
  async inspect(address: WebhookAddress): Promise<InspectResult> {
    const result = await this.exchange({ address });
    if (result.status !== "response") {
      return result;
    }
    const payload = INSPECT_BODY.safeParse(result.body);
    if (result.response.ok && payload.success) {
      const resumeAfterMs = rateLimitHold(result.response.headers);
      return {
        status: "inspected",
        ...(resumeAfterMs === null ? {} : { resumeAfterMs }),
        name: safeWebhookName({ name: payload.data.name, address }),
      };
    }
    return classify(result);
  }

  /** Executes the webhook and requires a Discord message ID as confirmation. */
  async send(params: {
    address: WebhookAddress;
    message: DiscordMessage;
  }): Promise<SendResult> {
    const result = await this.exchange(params);
    if (result.status !== "response") {
      return result;
    }
    const payload = MESSAGE_BODY.safeParse(result.body);
    if (result.response.ok && payload.success) {
      return {
        status: "sent",
        discordMessageId: payload.data.id,
        resumeAfterMs: rateLimitHold(result.response.headers),
      };
    }
    return classify(result);
  }
}
