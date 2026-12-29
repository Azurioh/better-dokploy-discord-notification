import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { getConfig } from "@/app/config.server";
import { getContainer } from "@/app/container.server";
import { requireSession } from "@/app/require-session";
import {
  clearSessionCookie,
  readSessionCookie,
  writeSessionCookie,
} from "@/features/auth/presentation/session-cookie.server";

const UNFORWARDED_CLIENT = "unforwarded";
const FORWARDED_CLIENT_PREFIX = "forwarded:";
const credentials = z.object({ password: z.string() });

/** Selects only the final proxy-added address, or the shared direct client. */
export function loginClient(header: string | null): string {
  const address = header?.split(",").at(-1)?.trim();
  return address ? FORWARDED_CLIENT_PREFIX + address : UNFORWARDED_CLIENT;
}

/** Authenticates the owner and writes their session cookie. */
export const logIn = createServerFn({ method: "POST" })
  .validator(credentials)
  .handler(async ({ data }) => {
    const origin = getConfig().APP_URL;
    const client = loginClient(getRequest().headers.get("x-forwarded-for"));
    const token = await getContainer().logIn.execute({
      password: data.password,
      client,
      previousToken: readSessionCookie(origin),
    });
    writeSessionCookie({ origin, token });
  });

/** Confirms that the current request has an active session. */
export const checkOwnerSession = createServerFn({ method: "GET" })
  .middleware([requireSession])
  .handler(() => true);

/** Revokes the current session and clears its browser cookie. */
export const logOut = createServerFn({ method: "POST" })
  .middleware([requireSession])
  .handler(({ context }) => {
    getContainer().logOut.execute(context.sessionToken);
    clearSessionCookie(getConfig().APP_URL);
  });
