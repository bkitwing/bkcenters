import type { MetadataRoute } from 'next';
import { fetchSitemapCenters } from '@/lib/strapiClient';

const BASE = 'https://www.brahmakumaris.com/centers';

/** Keep in sync with lib/campuses/sitemap-data.js and registry.ts. */
const CAMPUS_SITES: {
  slug: string;
  pages: { path: string; changefreq: MetadataRoute.Sitemap[number]['changeFrequency']; priority: number }[];
}[] = [
  {
    slug: 'shantisarovar',
    pages: [
      { path: '', changefreq: 'weekly', priority: 0.95 },
      { path: '/galleries', changefreq: 'weekly', priority: 0.85 },
      { path: '/news', changefreq: 'daily', priority: 0.85 },
      { path: '/events', changefreq: 'daily', priority: 0.85 },
      { path: '/contact', changefreq: 'weekly', priority: 0.85 },
      { path: '/csr', changefreq: 'monthly', priority: 0.85 },
    ],
  },
  {
    slug: 'jagdamba-bhawan',
    pages: [
      { path: '', changefreq: 'weekly', priority: 0.95 },
      { path: '/about', changefreq: 'weekly', priority: 0.9 },
      { path: '/galleries', changefreq: 'weekly', priority: 0.85 },
      { path: '/news', changefreq: 'daily', priority: 0.85 },
      { path: '/events', changefreq: 'daily', priority: 0.85 },
      { path: '/contact', changefreq: 'weekly', priority: 0.85 },
    ],
  },
  {
    slug: 'sonipat-retreat-center',
    pages: [
      { path: '', changefreq: 'weekly', priority: 0.95 },
      { path: '/about', changefreq: 'weekly', priority: 0.9 },
      { path: '/galleries', changefreq: 'weekly', priority: 0.85 },
      { path: '/news', changefreq: 'daily', priority: 0.85 },
      { path: '/contact', changefreq: 'weekly', priority: 0.85 },
    ],
  },
  {
    slug: 'shanti-shikhar',
    pages: [
      { path: '', changefreq: 'weekly', priority: 0.95 },
      { path: '/galleries', changefreq: 'weekly', priority: 0.85 },
      { path: '/news', changefreq: 'daily', priority: 0.85 },
      { path: '/contact', changefreq: 'weekly', priority: 0.85 },
    ],
  },
];

function slugify(value: string): string {
  return encodeURIComponent(value.toLowerCase().replace(/\s+/g, '-'));
}

function entry(
  path: string,
  changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'],
  priority: number,
  lastModified?: Date
): MetadataRoute.Sitemap[number] {
  return {
    url: path ? `${BASE}${path}` : BASE,
    // Left out when there is no real date: a made-up "now" on every URL
    // teaches Google to ignore lastmod for the whole sitemap.
    ...(lastModified ? { lastModified } : {}),
    changeFrequency,
    priority,
  };
}

function parseDate(value?: string): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/** Keeps the newest date seen for each key (a region, state or district page). */
function bumpNewest(map: Map<string, Date>, key: string, date?: Date) {
  if (!date) return;
  const seen = map.get(key);
  if (!seen || date > seen) map.set(key, date);
}

/**
 * Build the full sitemap from Strapi. Cached by the caller (24h).
 *
 * lastmod is each center's own Strapi updatedAt (it changes only when a sync
 * saves new data for that center); a region/state/district list page takes the
 * newest date among its centers, and the home page the newest overall. Campus
 * micro-sites and the retreat list have no such date, so they get none.
 */
export async function buildSitemapEntries(): Promise<MetadataRoute.Sitemap> {
  const centers = await fetchSitemapCenters();

  const regionPaths = new Map<string, string>(); // path → region
  const statePaths = new Map<string, string>();
  const districtPaths = new Map<string, string>();
  const newest = new Map<string, Date>(); // path → newest center update under it
  const centerUrls: MetadataRoute.Sitemap = [];
  let newestOverall: Date | undefined;

  for (const center of centers) {
    const { region, state, district, slug, name } = center;
    const updated = parseDate(center.updatedAt);
    if (updated && (!newestOverall || updated > newestOverall)) newestOverall = updated;
    if (!region) continue;

    const regionPath = `/${slugify(region)}`;
    regionPaths.set(regionPath, region);
    bumpNewest(newest, regionPath, updated);
    if (!state) continue;

    const statePath = `${regionPath}/${slugify(state)}`;
    statePaths.set(statePath, state);
    bumpNewest(newest, statePath, updated);
    if (!district) continue;

    const districtPath = `${statePath}/${slugify(district)}`;
    districtPaths.set(districtPath, district);
    bumpNewest(newest, districtPath, updated);

    const centerSlug = slug || name.toLowerCase().replace(/\s+/g, '-');
    if (!centerSlug) continue;
    centerUrls.push(entry(`${districtPath}/${encodeURIComponent(centerSlug)}`, 'monthly', 0.5, updated));
  }

  const urls: MetadataRoute.Sitemap = [
    entry('', 'daily', 1, newestOverall),
    entry('/retreat', 'weekly', 0.9),
  ];

  for (const campus of CAMPUS_SITES) {
    for (const page of campus.pages) {
      urls.push(entry(`/${campus.slug}${page.path}`, page.changefreq, page.priority));
    }
  }

  regionPaths.forEach((_, path) => urls.push(entry(path, 'weekly', 0.8, newest.get(path))));
  statePaths.forEach((_, path) => urls.push(entry(path, 'weekly', 0.7, newest.get(path))));
  districtPaths.forEach((_, path) => urls.push(entry(path, 'weekly', 0.6, newest.get(path))));

  return urls.concat(centerUrls);
}
