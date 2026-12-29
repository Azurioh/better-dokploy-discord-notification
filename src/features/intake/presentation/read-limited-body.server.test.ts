import { expect, it } from "vitest";
import { BodyTooLargeError } from "@/features/intake/domain/errors";
import { readLimitedBody } from "@/features/intake/presentation/read-limited-body.server";

it("counts bytes across chunks and preserves a split UTF-8 character and BOM", async () => {
  const bytes = new TextEncoder().encode("\uFEFFé\n");
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes.slice(0, 4));
      controller.enqueue(bytes.slice(4));
      controller.close();
    },
  });
  expect(await readLimitedBody(stream)).toBe("\uFEFFé\n");
});

it("cancels a chunked body over one MiB without waiting for cancellation", async () => {
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(1024 * 1024));
      controller.enqueue(new Uint8Array(1));
    },
    cancel() {
      cancelled = true;
      return new Promise<void>(() => {});
    },
  });
  await expect(readLimitedBody(stream)).rejects.toBeInstanceOf(
    BodyTooLargeError,
  );
  expect(cancelled).toBe(true);
});

it("accepts exactly one MiB and an absent stream", async () => {
  const body = "é".repeat(512 * 1024);
  expect(await readLimitedBody(new Response(body).body)).toBe(body);
  expect(await readLimitedBody(null)).toBe("");
});
