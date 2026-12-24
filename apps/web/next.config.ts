import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  // The drawings and the 3D files keep their names when they change, so they are kept for a day, and
  // shown from the browser's own copy for a month more while it asks for a newer one.
  headers() {
    const value = 'public, max-age=86400, stale-while-revalidate=2592000';
    return Promise.resolve(
      ['/walk/:path*', '/sketch/:path*', '/paint/:path*'].map((source) => ({
        source,
        headers: [{ key: 'Cache-Control', value }],
      })),
    );
  },
  // Forward /api/* to the NestJS API so the browser only ever talks to one origin.
  // Evaluated by `next dev`, `next build`, `next start` and `next typegen`, which all fail fast
  // if API_URL is missing.
  rewrites() {
    const apiUrl = process.env.API_URL;
    if (!apiUrl) {
      throw new Error('API_URL is not set. Copy apps/web/.env.example to apps/web/.env.');
    }
    return Promise.resolve([
      {
        source: '/api/:path*',
        destination: `${apiUrl.replace(/\/$/, '')}/:path*`,
      },
    ]);
  },
};

export default nextConfig;
