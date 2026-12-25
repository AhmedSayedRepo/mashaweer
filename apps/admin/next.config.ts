import type { NextConfig } from 'next';

// Basic hardening headers for the admin dashboard: never framed (clickjacking), no MIME sniffing,
// no full URLs leaked to other sites, no camera/microphone, HTTPS only.
const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
];

// Vercel builds this dashboard from every change to main.
const nextConfig: NextConfig = {
  transpilePackages: ['@mashaweer/shared'],
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
