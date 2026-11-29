export interface SecurityHeader {
  key: string;
  value: string;
}

/**
 * Response headers applied to every route. Static (no nonces) so pages keep
 * static rendering; `'unsafe-eval'` is only allowed for the dev server.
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
    "form-action 'self'",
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
