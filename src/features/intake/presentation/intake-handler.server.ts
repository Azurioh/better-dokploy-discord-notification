import type { ReceiveMessage } from "@/features/intake/application/receive-message.use-case";
import { BodyTooLargeError } from "@/features/intake/domain/errors";
import { readLimitedBody } from "@/features/intake/presentation/read-limited-body.server";

const POST = "POST";

/**
 * Receives Dokploy traffic without exposing request details in errors.
 * @param params HTTP request, presented credential and lazy use case resolver.
 * @returns An empty response after storage or rejection.
 */
export async function handleIntake(params: {
  request: Request;
  secret: string;
  receiver: () => ReceiveMessage;
}): Promise<Response> {
  const { request, secret, receiver } = params;
  if (request.method !== POST) {
    return new Response(null, { status: 405, headers: { Allow: POST } });
  }
  try {
    const stored = await receiver().execute({
      secret,
      readBody: () => readLimitedBody(request.body),
    });
    return new Response(null, { status: stored ? 204 : 404 });
  } catch (error) {
    return new Response(null, {
      status: error instanceof BodyTooLargeError ? error.status : 500,
    });
  }
}
