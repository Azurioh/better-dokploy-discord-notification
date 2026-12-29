/** Names the authenticated encryption purpose of a particular webhook and thread. */
export function destinationPurpose(parts: {
  webhookId: string;
  threadId: string;
}): string {
  return `destination:${parts.webhookId}:${parts.threadId}`;
}
