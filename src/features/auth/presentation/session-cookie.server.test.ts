import { expect, it } from "vitest";
import { sessionCookie } from "@/features/auth/presentation/session-cookie.server";

it.each([
  ["http://localhost:3000", "relais_session", false],
  ["https://relay.example.test", "__Host-relais_session", true],
])("uses a host-only session cookie for %s", (origin, name, secure) => {
  expect(sessionCookie(origin)).toEqual({
    name,
    options: { secure, httpOnly: true, sameSite: "lax", path: "/" },
  });
});
