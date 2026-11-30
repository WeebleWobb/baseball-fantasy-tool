import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { buildSecurityHeaders } from './src/lib/security-headers';

// A function config so the dev CSP follows the Next phase, not whatever NODE_ENV the shell has
export default function nextConfig(phase: string): NextConfig {
  const isDev = phase === PHASE_DEVELOPMENT_SERVER;

  return {
    images: {
      remotePatterns: [{ protocol: 'https', hostname: 's.yimg.com' }],
    },
    async headers() {
      return [
        {
          source: '/:path*',
          headers: buildSecurityHeaders({ isDev, isPreview: process.env.VERCEL_ENV === 'preview' }),
        },
      ];
    },
  };
}
