import type { APIRoute } from 'astro';
import { SITE } from '../config/site';
import { SITEMAP_FILES } from '../config/sitemap';
import { cached, getSitemaps, sitemapIndex, unavailable, xml } from '../lib/sitemap';

// Sitemap index: one file per page type, as mu-sitemaps splits Webflow's sitemap today.
export const GET: APIRoute = ({ request, locals }) => {
  const waitUntil = (p: Promise<unknown>) => (locals as { cfContext?: { waitUntil(p: Promise<unknown>): void } }).cfContext?.waitUntil(p);
  return cached(request, async () => {
    const maps = await getSitemaps(waitUntil);
    if (!maps) return unavailable();
    const files = SITEMAP_FILES.filter(({ file }) => maps[file].length).map(({ file }) => ({
      file,
      lastmod: maps[file].reduce<string | null>((max, e) => (e.lastmod && (!max || e.lastmod > max) ? e.lastmod : max), null),
    }));
    return xml(sitemapIndex(SITE.origin, files));
  }, waitUntil);
};
