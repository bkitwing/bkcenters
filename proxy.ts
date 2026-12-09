import { type NextRequest, NextResponse } from "next/server";

/**
 * A quick 404 for addresses no page can have, before anything renders.
 *
 * Crawlers re-encode links on every hop (`gevra-%252525…`: `%25` is a percent
 * sign encoded again) or request CSS they found in a style sheet
 * (`linear-gradient(…`). Each such address went through the region, state,
 * district and center pages: several Strapi queries, "invalid tags" warnings,
 * and — past 255 bytes — a failed write to the page cache (ENAMETOOLONG),
 * hundreds of times a day. They still ended as 404; now they end here.
 *
 * Real addresses (7,089 in the sitemap, 9 Dec 2026): no part longer than 46
 * characters, none containing `%25`.
 */
const MAX_SEGMENT_BYTES = 200;

/** CSS functions crawlers copy out of style sheets. No real address starts so. */
const CSS_JUNK =
  /^(?:(?:repeating-)?(?:linear|radial|conic)-gradient|url|var|calc)\(/i;

const encoder = new TextEncoder();

function isJunkPath(pathname: string): boolean {
  if (pathname.includes("%25")) return true;
  for (const raw of pathname.split("/")) {
    if (!raw) continue;
    let segment: string;
    try {
      segment = decodeURIComponent(raw);
    } catch {
      return true; // malformed percent-encoding
    }
    if (encoder.encode(segment).length > MAX_SEGMENT_BYTES) return true;
    if (CSS_JUNK.test(segment)) return true;
  }
  return false;
}

export function proxy(request: NextRequest) {
  if (!isJunkPath(request.nextUrl.pathname)) return NextResponse.next();
  // Matches no route: Next.js serves its prebuilt 404 page, status 404.
  const url = request.nextUrl.clone();
  url.pathname = "/_not-found";
  const response = NextResponse.rewrite(url);
  response.headers.set("X-Robots-Tag", "noindex");
  return response;
}

export const config = {
  // Pages only: not build files or API routes.
  matcher: ["/((?!_next/|api/).*)"],
};
