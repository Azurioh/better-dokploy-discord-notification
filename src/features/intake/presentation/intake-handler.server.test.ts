import { expect, it, vi } from "vitest";
import { ReceiveMessage } from "@/features/intake/application/receive-message.use-case";
import { InMemoryIntakeRepository } from "@/features/intake/infrastructure/in-memory-intake.repository";
import { handleIntake } from "@/features/intake/presentation/intake-handler.server";

const SECRET = "fake-current-token";

function fixture() {
  const repository = new InMemoryIntakeRepository({
    hash: SECRET,
    encrypted: "",
    lastTestAt: null,
  });
  const receiver = new ReceiveMessage({
    repository,
    digest: (secret) => secret,
    matches: ({ expected, actual }) => expected === actual,
    clock: { now: () => 10 },
  });
  return { repository, receiver: () => receiver };
}

it("responds with empty bodies for successful, invalid and unsupported requests", async () => {
  const { repository, receiver } = fixture();
  for (const [method, secret, status] of [
    ["POST", SECRET, 204],
    ["POST", "fake-other", 404],
    ["POST", SECRET.slice(0, -1), 404],
    ["PATCH", SECRET, 405],
  ] as const) {
    const request = new Request("http://relais.example.test", {
      method,
      body: "{invalid",
    });
    const response = await handleIntake({ request, secret, receiver });
    expect(response.status).toBe(status);
    expect(await response.text()).toBe("");
    expect(request.bodyUsed).toBe(status === 204);
    if (status === 405) {
      expect(response.headers.get("Allow")).toBe("POST");
    }
  }
  expect(repository.received.map((message) => message.rawBody)).toEqual([
    "{invalid",
  ]);
});

it("returns 413 with no insert even if Content-Length claims a small body", async () => {
  const { repository, receiver } = fixture();
  const request = new Request("http://relais.example.test", {
    method: "POST",
    body: "é".repeat(512 * 1024 + 1),
    headers: { "Content-Length": "1" },
  });
  const response = await handleIntake({ request, secret: SECRET, receiver });
  expect(response.status).toBe(413);
  expect(await response.text()).toBe("");
  expect(repository.received).toEqual([]);
});

it("returns 500 with no details or logging if the database fails", async () => {
  const { receiver, repository } = fixture();
  vi.spyOn(repository, "store").mockImplementation(() => {
    throw new TypeError("fake private database failure");
  });
  const logger = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const request = new Request("http://relais.example.test", {
      method: "POST",
      body: "private input",
    });
    const response = await handleIntake({ request, secret: SECRET, receiver });
    expect(response.status).toBe(500);
    expect(await response.text()).toBe("");
    expect(logger).not.toHaveBeenCalled();
  } finally {
    logger.mockRestore();
  }
});
