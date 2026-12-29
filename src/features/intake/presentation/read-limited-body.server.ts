import { BodyTooLargeError } from "@/features/intake/domain/errors";

const MAX_BODY_BYTES = 1024 * 1024;

/**
 * Reads at most one MiB of UTF-8 request text without trusting Content-Length.
 * @param stream Request byte stream, or null when there is no body.
 * @returns The decoded text, preserving an initial byte order mark.
 * @throws If the byte limit is exceeded or the stream fails.
 */
export async function readLimitedBody(
  stream: ReadableStream<Uint8Array> | null,
): Promise<string> {
  if (!stream) {
    return "";
  }
  const reader = stream.getReader();
  try {
    let chunk = await reader.read();
    if (chunk.done) {
      return "";
    }
    const buffer = new Uint8Array(MAX_BODY_BYTES);
    let bytes = 0;
    for (; !chunk.done; chunk = await reader.read()) {
      if (bytes + chunk.value.byteLength > MAX_BODY_BYTES) {
        // Cancellation must never delay the response to an oversized upload.
        void reader.cancel().catch(() => undefined);
        throw new BodyTooLargeError();
      }
      buffer.set(chunk.value, bytes);
      bytes += chunk.value.byteLength;
    }
    return new TextDecoder("utf-8", { ignoreBOM: true }).decode(
      buffer.subarray(0, bytes),
    );
  } finally {
    reader.releaseLock();
  }
}
