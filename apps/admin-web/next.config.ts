import type { NextConfig } from "next";

// Use the configured backend URL, or localhost for local development.
const backendUrl = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000").replace(/\/+$/, "");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,

  /**
   * The NestJS backend does not enable CORS.
   * Proxying /api/* through Next.js keeps browser requests same-origin
   * while forwarding them to NEXT_PUBLIC_API_URL.
   */
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${backendUrl}/:path*`,
      },
    ];
  },

  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;