import {
  createCsrfMiddleware,
  createMiddleware,
  createServerOnlyFn,
  createStart,
} from "@tanstack/react-start";
import { setResponseHeaders } from "@tanstack/react-start/server";
import { getConfig } from "@/app/config.server";
import { getContainer } from "@/app/container.server";
import { readSessionCookie } from "@/features/auth/presentation/session-cookie.server";
import { errorMiddleware } from "@/shared/errors/error-middleware";
import { randomNonce } from "@/shared/providers/random.server";
import { securityHeaders } from "@/shared/security/security-headers";

const LOGIN_PATH = "/connexion";
const HEALTH_PATH = "/api/health";
const INTAKE_PATH =
  /^\/api\/webhooks\/dokploy\/(?![^/]*%(?:2[fF]|5[cC]))[^/]+$/;

const publicOrigin = createServerOnlyFn(() => getConfig().APP_URL);

const requestSecurity = createMiddleware().server(
  ({ next, request, handlerType }) => {
    const nonce = randomNonce();
    setResponseHeaders(new Headers(securityHeaders(nonce)));
    const isRpc = handlerType === "serverFn";
    const { pathname } = new URL(request.url);
    if (
      !isRpc &&
      pathname !== LOGIN_PATH &&
      pathname !== HEALTH_PATH &&
      !INTAKE_PATH.test(pathname)
    ) {
      const token = readSessionCookie(getConfig().APP_URL);
      if (!getContainer().checkSession.execute(token)) {
        return new Response(null, {
          status: 302,
          headers: { Location: LOGIN_PATH },
        });
      }
    }
    return next({ context: { nonce, isRpc } });
  },
);

/** Installs request and RPC security for the application. */
export const startInstance = createStart(() => ({
  requestMiddleware: [
    requestSecurity,
    createCsrfMiddleware({
      filter: ({ handlerType }) => handlerType === "serverFn",
      origin: (origin) => origin === publicOrigin(),
      secFetchSite: (site, { request }) => {
        const origin = request.headers.get("Origin");
        return (
          site === "same-origin" &&
          (origin === null || origin === publicOrigin())
        );
      },
    }),
  ],
  functionMiddleware: [errorMiddleware],
}));
