const fs = require("fs");
const path = require("path");

const isProd = process.env.NODE_ENV === "production";

/**
 * Build folder for the build-aside deploy (build.sh): the build runs with
 * NEXT_DIST_DIR=.next-a or .next-b, and `next start` in production serves the
 * folder named in .next-current. Without that file (local dev, a fresh
 * checkout) Next.js uses the default `.next`.
 */
function buildFolder() {
  if (process.env.NEXT_DIST_DIR) return process.env.NEXT_DIST_DIR;
  if (!isProd) return undefined;
  try {
    const name = fs.readFileSync(path.join(__dirname, ".next-current"), "utf8").trim();
    if (/^\.next(-[a-z0-9]+)?$/.test(name)) return name;
  } catch {}
  return undefined;
}
const distDir = buildFolder();

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(distDir ? { distDir } : {}),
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
