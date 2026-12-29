import { createHash } from "node:crypto";

type Recipient = { webhookId: string; threadId: string; name: string };

/** Identifies the named recipient shown to the owner before a manual resend. */
export function deliveryRecipientConfirmation(recipient: Recipient): string {
  return createHash("sha256")
    .update(
      JSON.stringify([recipient.webhookId, recipient.threadId, recipient.name]),
    )
    .digest("hex");
}
