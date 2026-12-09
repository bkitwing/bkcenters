const isProd = process.env.NODE_ENV === "production";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'maps.googleapis.com' },
    ],
  },
  trailingSlash: false,
  // basePath is always /centers — same in dev and prod
  basePath: "/centers",
  // Asset prefix: production serves from CDN domain, dev uses local
  assetPrefix: isProd ? "https://www.brahmakumaris.com/centers" : "",
  // instrumentation.ts (preloads the center index at server start) is on by
  // default since Next.js 15; strictNextHead was removed. The old webpack rule
  // for .woff2 files is gone too: nothing imports a .woff2 (the site font comes
  // through next/font/local), and Next.js 16 builds with Turbopack.
};

module.exports = nextConfig;
