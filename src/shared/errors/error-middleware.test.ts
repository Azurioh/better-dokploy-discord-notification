import { expect, it, vi } from "vitest";
import { z } from "zod";
import { describeError } from "@/shared/errors/error-middleware";
import { RelayError } from "@/shared/errors/relay-error";

class TestError extends RelayError {
  readonly code = "test_error";
  readonly status = 409;
  override readonly context = { minutes: 3 };
}

class TestContextError extends RelayError {
  readonly code = "test_error";
  readonly status = 409;
  override readonly context = {
    name: "Salon /api/v10/webhooks/100000000000000001/fake-token-for-tests",
    count: 2,
  };
}

it("masks addresses embedded in public error context", () => {
  expect(describeError(new TestContextError()).body.context).toEqual({
    name: "Salon ••••••••",
    count: 2,
  });
});

it("returns only safe values for typed and input failures", () => {
  expect(describeError(new TestError("fake-secret-details"))).toEqual({
    status: 409,
    body: { code: "test_error", context: { minutes: 3 } },
  });
  const result = z.number().safeParse("fake-invalid-input");
  expect(describeError(result.error)).toEqual({
    status: 400,
    body: { code: "invalid_input", context: {} },
  });
});

it("hides unexpected error messages and causes from the response and log", () => {
  const logger = vi.spyOn(console, "error").mockImplementation(() => undefined);
  try {
    expect(describeError(new TypeError("fake-sensitive-message"))).toEqual({
      status: 500,
      body: { code: "internal_error", context: {} },
    });
    expect(logger.mock.calls).toEqual([
      ["Unexpected server function failure."],
    ]);
  } finally {
    logger.mockRestore();
  }
});
