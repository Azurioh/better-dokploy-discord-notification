import { createServerFn } from "@tanstack/react-start";
import { getCookie, setCookie } from "@tanstack/react-start/server";
import { getConfig } from "@/app/config.server";
import { requireSession } from "@/app/require-session";
import { parseTheme, themeSchema } from "@/shared/ui/theme/theme";

const THEME_COOKIE = "theme";
const ONE_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

/**
 * Reads the current request's theme preference.
 * @returns The saved preference or automatic theme.
 */
export const readTheme = createServerFn({ method: "GET" }).handler(() =>
  parseTheme(getCookie(THEME_COOKIE)),
);

/**
 * Saves a validated theme preference for one year.
 * @param options Server-function options containing the desired theme in `data`.
 * @throws If the theme preference is unsupported.
 */
export const writeTheme = createServerFn({ method: "POST" })
  .middleware([requireSession])
  .validator(themeSchema)
  .handler(({ data }) => {
    setCookie(THEME_COOKIE, data, {
      httpOnly: true,
      maxAge: ONE_YEAR_IN_SECONDS,
      path: "/",
      sameSite: "lax",
      secure: getConfig().APP_URL.startsWith("https:"),
    });
  });
