import { expect, it } from "vitest";
import { securityHeaders } from "@/shared/security/security-headers";

it("allows only nonce-authorized scripts and adds the expected document policies", () => {
  const { "Content-Security-Policy": policy, ...headers } =
    securityHeaders("test-nonce");
  expect(policy.split("; ")).toEqual([
    "default-src 'self'",
    "script-src 'self' 'nonce-test-nonce' 'strict-dynamic'",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ]);
  expect(headers).toEqual({
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
  });
});
