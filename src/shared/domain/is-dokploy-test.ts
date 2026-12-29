import { z } from "zod";

const TEST_TITLE = /^[^\p{L}\p{N}]*Test Notification$/iu;
const embedSchema = z.object({
  title: z.string().optional().catch(undefined),
  footer: z.object({ text: z.string() }).optional().catch(undefined),
  color: z.number().optional().catch(undefined),
  fields: z.array(z.unknown()).optional().catch(undefined),
});
const bodySchema = z.object({ embeds: z.array(z.unknown()) });

/**
 * Reads the first embed in a native notification.
 * @param rawBody Raw request body.
 * @returns The usable embed or null.
 */
export function findDokployEmbed(rawBody: string) {
  try {
    const json: unknown = JSON.parse(rawBody);
    const body = bodySchema.safeParse(json);
    if (!body.success) {
      return null;
    }
    const embed = embedSchema.safeParse(body.data.embeds[0]);
    return embed.success ? embed.data : null;
  } catch {
    return null;
  }
}

/**
 * Identifies the notification sent by Dokploy's test button.
 * @param rawBody Raw request body.
 * @returns Whether its footerless embed carries the test title.
 */
export function isDokployTest(rawBody: string): boolean {
  const embed = findDokployEmbed(rawBody);
  return !!embed?.title && !embed.footer && TEST_TITLE.test(embed.title.trim());
}
