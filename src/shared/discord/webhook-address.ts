const HOST =
  /^https:\/\/(?:discord\.com|ptb\.discord\.com|canary\.discord\.com|discordapp\.com)(?=\/)/i;
const ADDRESS_PATH =
  /^\/api(?:\/v[0-9]+)?\/webhooks\/([0-9]{17,20})\/([A-Za-z0-9_-]+)(?:\?thread_id=([0-9]+))?$/;
const PARTS = /^[0-9]{17,20}\/[A-Za-z0-9_-]+(?:\?thread_id=[0-9]+)?$/;
const ORIGIN = "https://discord.com";
const API_PATH = "/api/v10/webhooks/";

/** Stores the components of a validated Discord webhook address. */
export type WebhookAddress = Readonly<{
  webhookId: string;
  token: string;
  threadId: string | null;
}>;

/** Parses the original address before any URL normalization can occur. */
export function parseWebhookAddress(input: string): WebhookAddress | null {
  const host = HOST.exec(input);
  if (!host) {
    return null;
  }
  const path = input.slice(host[0].length);
  const match = ADDRESS_PATH.exec(path);
  if (!match || match[0] !== path || !match[1] || !match[2]) {
    return null;
  }
  return { webhookId: match[1], token: match[2], threadId: match[3] ?? null };
}

/** Rebuilds the canonical URL, guarding stored parts before issuing a request. */
export function buildWebhookUrl(params: {
  address: WebhookAddress;
  send: boolean;
}): URL | null {
  const { address, send } = params;
  const path = `${address.webhookId}/${address.token}`;
  const raw =
    address.threadId === null ? path : `${path}?thread_id=${address.threadId}`;
  const match = PARTS.exec(raw);
  if (!match || match[0] !== raw) {
    return null;
  }
  const url = new URL(API_PATH + path, ORIGIN);
  if (send) {
    url.searchParams.set("wait", "true");
    if (address.threadId !== null) {
      url.searchParams.set("thread_id", address.threadId);
    }
  }
  return url;
}
