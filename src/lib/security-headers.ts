export interface SecurityHeader {
  key: string;
  value: string;
}

/**
 * Response headers applied to every route. Static (no nonces) so pages keep
 * static rendering; `'unsafe-eval'` is only allowed for the dev server.
 *
 * `script-src` still needs `'unsafe-inline'` for Next's inline scripts, so this
 * CSP does not block injected inline scripts; a nonce-based CSP is future work.
 * `form-action` allows Yahoo's OAuth host because NextAuth's built-in sign-in
 * page (`/api/auth/signin`) posts a form that redirects there.
 */
export function buildSecurityHeaders(isDev: boolean): SecurityHeader[] {
  const scriptSrc = isDev
    ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
    : "script-src 'self' 'unsafe-inline'";

  const csp = [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline' https://s.yimg.com https://s1.yimg.com",
    "img-src 'self' data: https: https://s.yimg.com",
    "font-src 'self' data: https://s.yimg.com https://s1.yimg.com",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self' https://api.login.yahoo.com",
    "object-src 'none'",
  ].join('; ');

  return [
    { key: 'Content-Security-Policy', value: csp },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    { key: 'X-Frame-Options', value: 'DENY' },
  ];
}
