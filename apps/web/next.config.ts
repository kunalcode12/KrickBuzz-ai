import path from 'node:path';
import type { NextConfig } from 'next';

if (process.env.VERCEL && !process.env.NEXT_PUBLIC_API_URL) {
  throw new Error('Set NEXT_PUBLIC_API_URL to the address of the API before building.');
}

const api = new URL(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').origin;
const socket = api.replace(/^http/, 'ws');
const dev = process.env.NODE_ENV === 'development';
/** Different for every deployment. The service worker keeps one set of files per build. */
const build = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ?? Date.now().toString(36);

/* Makes it hard to get a foreign script in or a login token out. */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  // Photos of fans come from the API, and GIFs from the library where the fan searches for them.
  `img-src 'self' data: blob: ${api} https://*.klipy.com`,
  "font-src 'self'",
  `connect-src 'self' ${api} ${socket} https://api.klipy.com`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const nextConfig: NextConfig = {
  typedRoutes: true,
  env: { NEXT_PUBLIC_BUILD: build },
  poweredByHeader: false,
  // In development the badge would sit on top of the phone navigation. Errors still show up.
  devIndicators: false,
  // Otherwise every start writes a page of notes for AI tools into this folder.
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: { root: path.join(import.meta.dirname, '../..') },
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: contentSecurityPolicy },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), geolocation=(), microphone=(self)' },
      ],
    },
    {
      // Pictures seldom change. A browser that has one asks again after a day, in the background.
      source: '/:folder(teams|players|avatars)/:file',
      headers: [
        { key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=2592000' },
      ],
    },
    {
      // Browsers must always see the newest service worker, or an old one could live forever.
      source: '/sw.js',
      headers: [{ key: 'Cache-Control', value: 'no-cache' }],
    },
  ],
};

export default nextConfig;
