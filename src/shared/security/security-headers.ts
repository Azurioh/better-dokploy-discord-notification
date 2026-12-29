function commonSecurityHeaders(scriptSource: string): Record<string, string> {
  return {
    "Content-Security-Policy": [
      "default-src 'self'",
      `script-src ${scriptSource}`,
      "object-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
    ].join("; "),
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
  };
}

/** Applies the document policy with the request's SSR nonce. */
export function securityHeaders(nonce: string): Record<string, string> {
  return {
    ...commonSecurityHeaders(`'self' 'nonce-${nonce}' 'strict-dynamic'`),
    "Cache-Control": "no-store",
  };
}

/** Applies the policy to static responses without replacing their cache headers. */
export function staticSecurityHeaders(): Record<string, string> {
  return commonSecurityHeaders("'none'");
}
