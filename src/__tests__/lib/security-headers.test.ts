import { buildSecurityHeaders } from '@/lib/security-headers';

function setup(isDev = false) {
  const headers = buildSecurityHeaders(isDev);
  const get = (key: string) => headers.find((h) => h.key === key)?.value;
  const directives = (get('Content-Security-Policy') ?? '').split('; ');
  const directive = (name: string) => directives.find((d) => d.startsWith(`${name} `));
  return { get, directive };
}

describe('buildSecurityHeaders', () => {
  describe('Content-Security-Policy', () => {
    it('should not allow unsafe-eval in production', () => {
      const { get, directive } = setup(false);
      expect(get('Content-Security-Policy')).not.toContain("'unsafe-eval'");
      expect(directive('script-src')).toBe("script-src 'self' 'unsafe-inline'");
    });

    it('should allow unsafe-eval in development', () => {
      const { directive } = setup(true);
      expect(directive('script-src')).toBe("script-src 'self' 'unsafe-inline' 'unsafe-eval'");
    });

    it('should restrict connect-src to self only', () => {
      expect(setup().directive('connect-src')).toBe("connect-src 'self'");
    });

    it('should block framing, base, form, and object sources', () => {
      const { directive } = setup();
      expect(directive('frame-ancestors')).toBe("frame-ancestors 'none'");
      expect(directive('base-uri')).toBe("base-uri 'self'");
      expect(directive('form-action')).toBe("form-action 'self' https://api.login.yahoo.com");
      expect(directive('object-src')).toBe("object-src 'none'");
      expect(directive('frame-src')).toBeUndefined();
    });
  });

  it.each([true, false])('should send the extra security headers (isDev=%s)', (isDev) => {
    const { get } = setup(isDev);
    expect(get('X-Content-Type-Options')).toBe('nosniff');
    expect(get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(get('Permissions-Policy')).toBe('camera=(), microphone=(), geolocation=(), payment=()');
    expect(get('X-Frame-Options')).toBe('DENY');
  });
});
