import { createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { ErrorPage } from "@/shared/ui/error-page";
import { NotFoundPage } from "@/shared/ui/not-found-page";
import { parseTheme } from "@/shared/ui/theme/theme";
import { readTheme } from "@/shared/ui/theme/theme.functions";
import stylesheet from "@/styles/app.css?url";

const LOCALE = "fr";
const PRODUCT_NAME = "Relais";

/** Defines the HTML shell, page metadata, and route fallbacks. */
export const Route = createRootRoute({
  loader: () => readTheme(),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: PRODUCT_NAME },
    ],
    links: [{ rel: "stylesheet", href: stylesheet }],
  }),
  shellComponent: RootDocument,
  errorComponent: ErrorPage,
  notFoundComponent: NotFoundPage,
});

function RootDocument({ children }: { children: ReactNode }) {
  const theme = parseTheme(Route.useLoaderData());

  return (
    <html lang={LOCALE} data-theme={theme}>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
