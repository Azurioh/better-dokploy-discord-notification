import { describe, expect, it, vi } from "vitest";
import type { DiscordMessage } from "@/shared/discord/discord-message";
import { HttpDiscordGateway } from "@/shared/discord/http-discord-gateway.server";
import { wrappedWebhookAddresses } from "@/shared/testing/wrapped-webhook-addresses";

const address = {
  webhookId: "100000000000000001",
  token: "fake-token-for-tests",
  threadId: "100000000000000002",
};
const message: DiscordMessage = {
  username: "Relais",
  content: "Bonjour",
  embeds: [],
  allowed_mentions: { users: [], roles: [], parse: [] },
};
const messageId = "100000000000000003";
const params = { address, message };
const uncertain = { status: "uncertain", code: "delivery_uncertain" };

describe("HTTP Discord gateway", () => {
  it("uses the canonical route, a deadline, and rejects redirects", async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ name: "Studio" }))
      .mockResolvedValueOnce(
        Response.json(
          { id: messageId },
          {
            headers: {
              "X-RateLimit-Remaining": "0",
              "X-RateLimit-Reset-After": "0.5",
            },
          },
        ),
      );
    const gateway = new HttpDiscordGateway(request);
    expect(await gateway.inspect(address)).toEqual({
      status: "inspected",
      name: "Studio",
    });
    expect(await gateway.send(params)).toEqual({
      status: "sent",
      discordMessageId: messageId,
      resumeAfterMs: 500,
    });
    const url = `https://discord.com/api/v10/webhooks/${address.webhookId}/${address.token}`;
    expect(request).toHaveBeenNthCalledWith(
      1,
      new URL(url),
      expect.objectContaining({
        method: "GET",
        redirect: "error",
        signal: expect.any(AbortSignal),
      }),
    );
    expect(request).toHaveBeenNthCalledWith(
      2,
      new URL(`${url}?wait=true&thread_id=${address.threadId}`),
      expect.objectContaining({
        method: "POST",
        redirect: "error",
        body: JSON.stringify(message),
      }),
    );
  });

  it("masks every ID and token wrap in frozen text before sending the request body", async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => Response.json({ id: messageId }));
    const gateway = new HttpDiscordGateway(request);
    const wrapped = wrappedWebhookAddresses();
    for (const [index, content] of wrapped.entries()) {
      const frozen = { ...message, content: encodeURIComponent(content) };
      expect(await gateway.send({ address, message: frozen })).toMatchObject({
        status: "sent",
      });
      expect(request, `Split ${index}`).toHaveBeenLastCalledWith(
        expect.any(URL),
        expect.objectContaining({
          body: JSON.stringify({ ...message, content: "••••••••" }),
        }),
      );
    }
  });

  it("masks a wrapped token before trailing whitespace and preserves the next log line", async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => Response.json({ id: messageId }));
    const gateway = new HttpDiscordGateway(request);
    for (const [index, addressText] of wrappedWebhookAddresses().entries()) {
      const content = encodeURIComponent(
        `${addressText}  \nCheck the connection.`,
      );
      await gateway.send({ address, message: { ...message, content } });
      expect(request, `Split ${index}`).toHaveBeenLastCalledWith(
        expect.any(URL),
        expect.objectContaining({
          body: JSON.stringify({
            ...message,
            content: "••••••••%20%20%0ACheck%20the%20connection.",
          }),
        }),
      );
    }
  });

  it("guards invalid stored parts before calling fetch", async () => {
    const request = vi.fn<typeof fetch>();
    const gateway = new HttpDiscordGateway(request);
    expect(await gateway.inspect({ ...address, token: "../invalid" })).toEqual({
      status: "rejected",
      code: "invalid_webhook_address",
    });
    expect(request).not.toHaveBeenCalled();
  });

  it("redacts credentials from Discord's webhook name", async () => {
    const gateway = new HttpDiscordGateway(async () =>
      Response.json({ name: address.token }),
    );
    expect(await gateway.inspect(address)).toEqual({
      status: "inspected",
      name: "Discord",
    });
  });

  it.each([
    [400, 50035, "rejected", "invalid_message"],
    [400, 220001, "rejected", "thread_required"],
    [400, 220003, "rejected", "thread_invalid"],
    [401, 50027, "refused", "webhook_refused"],
    [403, 0, "rejected", "access_denied"],
    [404, 10015, "refused", "webhook_refused"],
    [500, 0, "unavailable", "discord_unavailable"],
    [502, 0, "unavailable", "discord_unavailable"],
  ])(
    "maps status %s and Discord code %s to a stable result",
    async (status, code, outcome, failure) => {
      const gateway = new HttpDiscordGateway(async () =>
        Response.json({ code, message: address.token }, { status }),
      );
      expect(await gateway.send(params)).toEqual({
        status: outcome,
        code: failure,
      });
    },
  );

  it.each([
    [new Response(null, { status: 204 })],
    [new Response("not JSON")],
    [new Response("x".repeat(65_537))],
    [
      new Response(null, {
        status: 302,
        headers: { Location: "https://example.com" },
      }),
    ],
  ])("treats an unusable answer as uncertain", async (response) => {
    const gateway = new HttpDiscordGateway(async () => response);
    expect(await gateway.send(params)).toEqual(uncertain);
  });

  it.each([
    [null, { "Retry-After": "2" }, 2_000, false],
    [{ retry_after: 2.5 }, {}, 2_500, false],
    [{ retry_after: 4, global: true }, { "Retry-After": "5" }, 5_000, true],
    [{ retry_after: 0.1 }, {}, 1_000, false],
    [null, { "Retry-After": "3601" }, 3_600_000, false],
  ])(
    "honors bounded rate-limit hints",
    async (body, headers, retryAfterMs, global) => {
      const gateway = new HttpDiscordGateway(async () =>
        Response.json(body, {
          status: 429,
          headers: new Headers(
            Object.entries(headers).filter(
              (entry): entry is [string, string] =>
                typeof entry[1] === "string",
            ),
          ),
        }),
      );
      expect(await gateway.send(params)).toEqual({
        status: "rate_limited",
        retryAfterMs,
        global,
      });
    },
  );

  it.each([
    "ENOTFOUND",
    "ECONNREFUSED",
    "UND_ERR_CONNECT_TIMEOUT",
    "ECONNRESET",
    "UND_ERR_SOCKET",
  ])("classifies transport error %s", async (code) => {
    const gateway = new HttpDiscordGateway(async () => {
      throw new TypeError("fetch failed", { cause: { code } });
    });
    const unknownDelivery = code === "ECONNRESET" || code === "UND_ERR_SOCKET";
    expect(await gateway.send(params)).toEqual(
      unknownDelivery
        ? uncertain
        : { status: "unavailable", code: "discord_unavailable" },
    );
  });

  it.each(["TimeoutError", "RedirectError"])(
    "treats %s as uncertain",
    async (name) => {
      const gateway = new HttpDiscordGateway(async () => {
        throw new DOMException("request failed", name);
      });
      expect(await gateway.send(params)).toEqual(uncertain);
    },
  );
});
