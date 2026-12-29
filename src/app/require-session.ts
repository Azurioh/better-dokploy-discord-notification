import { createMiddleware } from "@tanstack/react-start";
import { getConfig } from "@/app/config.server";
import { getContainer } from "@/app/container.server";
import { UnauthorizedError } from "@/features/auth/domain/errors";
import { readSessionCookie } from "@/features/auth/presentation/session-cookie.server";

/** Requires an active owner session before a protected server function runs. */
export const requireSession = createMiddleware({ type: "function" }).server(
  ({ next }) => {
    const token = readSessionCookie(getConfig().APP_URL);
    if (!token || !getContainer().checkSession.execute(token)) {
      throw new UnauthorizedError();
    }
    return next({ context: { sessionToken: token } });
  },
);
