export interface SecurityHeader {
  key: string;
  value: string;
}

export interface SecurityHeaderOptions {
  /** Next dev server: allows eval and the HMR WebSocket. */
  isDev?: boolean;
  /** Vercel preview deployment: allows the Vercel Toolbar and Comments. */
  isPreview?: boolean;
}

// Sources Vercel documents for the toolbar: https://vercel.com/docs/vercel-toolbar/managing-toolbar
const VERCEL_TOOLBAR = 'https://vercel.live';

/**
 * Response headers applied to every route. Static (no nonces) so pages keep
 * static rendering; `'unsafe-eval'` is only allowed for the dev server.
 *
 * `script-src` still needs `'unsafe-inline'` for Next's inline scripts, so this
 * CSP does not block injected inline scripts; a nonce-based CSP is future work.
 * `form-action` allows Yahoo's OAuth host because NextAuth's built-in sign-in
 * page (`/api/auth/signin`) posts a form that redirects there.
 */
export function buildSecurityHeaders({ isDev = false, isPreview = false }: SecurityHeaderOptions = {}): SecurityHeader[] {
  const directive = (name: string, sources: (string | false)[]) =>
    [name, ...sources.filter(Boolean)].join(' ');

  const csp = [
    "default-src 'self'",
    directive('script-src', ["'self'", "'unsafe-inline'", isDev && "'unsafe-eval'", isPreview && VERCEL_TOOLBAR]),
    directive('style-src', ["'self'", "'unsafe-inline'", 'https://s.yimg.com', 'https://s1.yimg.com', isPreview && VERCEL_TOOLBAR]),
    directive('img-src', ["'self'", 'data:', 'https:', 'https://s.yimg.com', isPreview && 'blob:']),
    directive('font-src', ["'self'", 'data:', 'https://s.yimg.com', 'https://s1.yimg.com', isPreview && VERCEL_TOOLBAR, isPreview && 'https://assets.vercel.com']),
    // Safari before 15.4 doesn't match ws/wss against 'self', so allow the HMR socket explicitly
    directive('connect-src', ["'self'", isDev && 'ws:', isDev && 'wss:', isPreview && VERCEL_TOOLBAR, isPreview && 'wss://ws-us3.pusher.com']),
    isPreview && directive('frame-src', ["'self'", VERCEL_TOOLBAR]),
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self' https://api.login.yahoo.com",
    "object-src 'none'",
  ].filter(Boolean).join('; ');

  return [
    { key: 'Content-Security-Policy', value: csp },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    { key: 'X-Frame-Options', value: 'DENY' },
  ];
}
