import { z } from "zod";

const searchSchema = z.object({ filtre: z.literal("echecs").optional() });

/** Parses the optional failures filter from the activity URL. */
export function parseActivitySearch(search: Record<string, unknown>) {
  const result = searchSchema.safeParse(search);
  return result.success ? result.data : {};
}
