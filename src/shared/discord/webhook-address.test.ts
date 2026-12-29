import { describe, expect, it } from "vitest";
import {
  buildWebhookUrl,
  parseWebhookAddress,
} from "@/shared/discord/webhook-address";

const ID = "100000000000000001";
const THREAD = "100000000000000002";
const TOKEN = "fake-token-for-tests";
const PATH = `/api/webhooks/${ID}/${TOKEN}`;

describe("Discord webhook address", () => {
  it.each([
    "discord.com",
    "ptb.discord.com",
    "canary.discord.com",
    "discordapp.com",
  ])("rebuilds %s at the canonical endpoint", (host) => {
    const address = parseWebhookAddress(
      `https://${host}/api/v9/webhooks/${ID}/${TOKEN}?thread_id=${THREAD}`,
    );
    expect(address).toEqual({ webhookId: ID, token: TOKEN, threadId: THREAD });
    if (address) {
      expect(buildWebhookUrl({ address, send: true })?.href).toBe(
        `https://discord.com/api/v10/webhooks/${ID}/${TOKEN}?wait=true&thread_id=${THREAD}`,
      );
      expect(buildWebhookUrl({ address, send: false })?.search).toBe("");
    }
  });

  it.each([
    `http://discord.com${PATH}`,
    `https://example.com${PATH}`,
    `https://discord.com.evil.example${PATH}`,
    `https://discord.com@evil.example${PATH}`,
    `https://fake@discord.com${PATH}`,
    `https://discord.com:443${PATH}`,
    `https://127.0.0.1${PATH}`,
    `https://discord.com%2e${PATH}`,
    `https://discord.com/extra/..${PATH}`,
    `https://discord.com${PATH}?wait=true`,
    `https://discord.com${PATH}?THREAD_ID=1`,
    `https://discord.com${PATH}?thread_id=1&thread_id=2`,
    `https://discord.com${PATH}#fragment`,
    `https://discord.com${PATH}\n`,
    `https://discord.com/api/webhooks/${ID}/%66ake`,
    `https://discord.com/api/webhooks/1/${TOKEN}`,
  ])("rejects a noncompliant address", (address) => {
    expect(parseWebhookAddress(address)).toBeNull();
  });
});
