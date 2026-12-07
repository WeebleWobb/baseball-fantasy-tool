/**
 * Turns NextAuth's `callbackUrl` query value into a path on this origin, or
 * `/` when it is missing, unparseable, or points anywhere else. NextAuth's
 * redirect callback also rejects foreign URLs, but this value feeds
 * `router.replace` directly, so it is checked here first.
 */
export function toSameOriginPath(callbackUrl: string | null, origin: string): string {
  if (!callbackUrl) return '/';

  try {
    const url = new URL(callbackUrl, origin);
    if (url.origin !== origin) return '/';
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return '/';
  }
}
