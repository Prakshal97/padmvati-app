import type { NextConfig } from 'next';
import { dirname } from 'path';
import { fileURLToPath } from 'url';

const appDir = dirname(fileURLToPath(import.meta.url));
const backendUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000').replace(/\/+$/, '');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  outputFileTracingRoot: appDir,
  /**
   * The existing NestJS backend (apps/api/src/main.ts) does not enable CORS.
   * Proxying /api/* through Next.js rewrites keeps browser requests same-origin
   * while forwarding them to NEXT_PUBLIC_API_URL without modifying backend code.
   */
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${backendUrl}/:path*`,
      },
    ];
  },
};

export default nextConfig;
