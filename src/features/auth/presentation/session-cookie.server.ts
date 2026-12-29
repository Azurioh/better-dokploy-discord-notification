import {
  deleteCookie,
  getCookie,
  setCookie,
} from "@tanstack/react-start/server";
import { SESSION_SECONDS } from "@/features/auth/application/log-in.use-case";

const COOKIE_NAME = "relais_session";
const SECURE_COOKIE_PREFIX = "__Host-";
const SESSION_FORMAT = /^[A-Za-z0-9_-]{43}$/;

/** Builds host-only cookie settings for the configured public origin. */
export function sessionCookie(origin: string) {
  const secure = origin.startsWith("https:");
  return {
    name: secure ? SECURE_COOKIE_PREFIX + COOKIE_NAME : COOKIE_NAME,
    options: { httpOnly: true, secure, sameSite: "lax", path: "/" } as const,
  };
}

/** Reads the session cookie for the current transport. */
export function readSessionCookie(origin: string): string | undefined {
  const token = getCookie(sessionCookie(origin).name);
  if (token && SESSION_FORMAT.test(token)) {
    return token;
  }
  return undefined;
}

/** Saves a fresh session cookie. */
export function writeSessionCookie(params: {
  origin: string;
  token: string;
}): void {
  const { name, options } = sessionCookie(params.origin);
  setCookie(name, params.token, { ...options, maxAge: SESSION_SECONDS });
}

/** Expires the session cookie with the same scope as when it was written. */
export function clearSessionCookie(origin: string): void {
  const { name, options } = sessionCookie(origin);
  deleteCookie(name, options);
}
