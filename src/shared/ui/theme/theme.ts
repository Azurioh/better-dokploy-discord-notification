import { z } from "zod";

const DEFAULT_THEME = "auto";

/** Validates the supported theme preferences. */
export const themeSchema = z.enum([DEFAULT_THEME, "light", "dark"]);

/** A theme preference stored in the theme cookie. */
export type Theme = z.infer<typeof themeSchema>;

/**
 * Parses the theme cookie, defaulting to automatic if it is missing or invalid.
 * @param value Cookie value.
 * @returns The theme preference to render.
 */
export function parseTheme(value: string | undefined): Theme {
  const result = themeSchema.safeParse(value);
  return result.success ? result.data : DEFAULT_THEME;
}
