import { buildSecurityHeaders, type SecurityHeaderOptions } from '@/lib/security-headers';

function setup(options: SecurityHeaderOptions = {}) {
  const headers = buildSecurityHeaders(options);
  const get = (key: string) => headers.find((h) => h.key === key)?.value;
  const directives = (get('Content-Security-Policy') ?? '').split('; ');
  const directive = (name: string) => directives.find((d) => d.startsWith(`${name} `));
  return { get, directive };
}

describe('buildSecurityHeaders', () => {
  describe('Content-Security-Policy', () => {
    it('should not allow unsafe-eval in production', () => {
      const { get, directive } = setup();
      expect(get('Content-Security-Policy')).not.toContain("'unsafe-eval'");
      expect(directive('script-src')).toBe("script-src 'self' 'unsafe-inline'");
    });

    it('should allow unsafe-eval in development', () => {
      const { directive } = setup({ isDev: true });
      expect(directive('script-src')).toBe("script-src 'self' 'unsafe-inline' 'unsafe-eval'");
    });

    it('should restrict connect-src to self only in production', () => {
      expect(setup().directive('connect-src')).toBe("connect-src 'self'");
    });

    it('should allow images from self, data URIs, and any HTTPS host in production', () => {
      expect(setup().directive('img-src')).toBe("img-src 'self' data: https:");
    });

    it('should allow the HMR WebSocket in development', () => {
      expect(setup({ isDev: true }).directive('connect-src')).toBe("connect-src 'self' ws: wss:");
    });

    it('should allow the Vercel Toolbar sources on previews only', () => {
      const { get, directive } = setup({ isPreview: true });
      expect(directive('script-src')).toBe("script-src 'self' 'unsafe-inline' https://vercel.live");
      expect(directive('connect-src')).toBe("connect-src 'self' https://vercel.live wss://ws-us3.pusher.com");
      expect(directive('frame-src')).toBe("frame-src 'self' https://vercel.live");
      expect(directive('style-src')).toContain('https://vercel.live');
      expect(directive('font-src')).toContain('https://assets.vercel.com');
      expect(directive('img-src')).toContain('blob:');
      expect(get('Content-Security-Policy')).not.toContain("'unsafe-eval'");
      expect(setup().get('Content-Security-Policy')).not.toContain('vercel');
    });

    it('should block framing, base, form, and object sources', () => {
      const { directive } = setup();
      expect(directive('frame-ancestors')).toBe("frame-ancestors 'none'");
      expect(directive('base-uri')).toBe("base-uri 'self'");
      expect(directive('form-action')).toBe("form-action 'self'");
      expect(directive('object-src')).toBe("object-src 'none'");
      expect(directive('frame-src')).toBeUndefined();
    });
  });

  it.each([{}, { isDev: true }, { isPreview: true }])('should send the extra security headers (%o)', (options) => {
    const { get } = setup(options);
    expect(get('X-Content-Type-Options')).toBe('nosniff');
    expect(get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(get('Permissions-Policy')).toBe('camera=(), microphone=(), geolocation=(), payment=()');
    expect(get('X-Frame-Options')).toBe('DENY');
  });
});
