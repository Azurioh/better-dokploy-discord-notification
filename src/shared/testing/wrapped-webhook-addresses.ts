const PREFIX = "https://discord.com/api/v10/webhooks/";
const WEBHOOK_ID = "100000000000000007";
const WEBHOOK_TOKEN = "fake-wrapped-webhook-for-tests";

function splitAtEveryPosition(part: string) {
  return Array.from(
    { length: part.length - 1 },
    (_, index) => `${part.slice(0, index + 1)}\n${part.slice(index + 1)}`,
  );
}

/** Produces fictional webhook addresses with a line break at each credential position. */
export function wrappedWebhookAddresses(): string[] {
  return [
    ...splitAtEveryPosition(WEBHOOK_ID).map(
      (id) => `${PREFIX}${id}/${WEBHOOK_TOKEN}`,
    ),
    ...splitAtEveryPosition(WEBHOOK_TOKEN).map(
      (token) => `${PREFIX}${WEBHOOK_ID}/${token}`,
    ),
  ];
}
