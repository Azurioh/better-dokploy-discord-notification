import { createMiddleware, getGlobalStartContext } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";
import { ZodError } from "zod";
import { scrubWebhookAddresses } from "@/shared/discord/scrub-webhook-addresses";
import { RelayError } from "@/shared/errors/relay-error";

/** Projects a failure to values safe to transmit to a browser. */
export function describeError(error: unknown) {
  if (error instanceof RelayError) {
    const context = Object.fromEntries(
      Object.entries(error.context).map(([key, value]) => [
        key,
        typeof value === "string" ? scrubWebhookAddresses(value) : value,
      ]),
    );
    return {
      status: error.status,
      body: { code: error.code, context },
    };
  }
  if (error instanceof ZodError) {
    return { status: 400, body: { code: "invalid_input", context: {} } };
  }
  console.error("Unexpected server function failure.");
  return { status: 500, body: { code: "internal_error", context: {} } };
}

/** Converts server-function failures to public codes and HTTP statuses. */
export const errorMiddleware = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    try {
      return await next();
    } catch (error) {
      const { status, body } = describeError(error);
      if (getGlobalStartContext()?.isRpc) {
        setResponseStatus(status);
      }
      throw body;
    }
  },
);
