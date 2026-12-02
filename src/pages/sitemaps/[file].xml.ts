import type { APIRoute } from 'astro';
import { SITE } from '../../config/site';
import { SITEMAP_FILES, type SitemapFile } from '../../config/sitemap';
import { cached, getSitemaps, unavailable, urlset, xml } from '../../lib/sitemap';

export const GET: APIRoute = ({ params, request, locals }) => {
  const file = params.file as SitemapFile;
  if (!SITEMAP_FILES.some((f) => f.file === file)) return new Response('Not found', { status: 404 });
  const waitUntil = (p: Promise<unknown>) => (locals as { cfContext?: { waitUntil(p: Promise<unknown>): void } }).cfContext?.waitUntil(p);
  return cached(request, async () => {
    const maps = await getSitemaps(waitUntil);
    return maps ? xml(urlset(SITE.origin, maps[file])) : unavailable();
  }, waitUntil);
};
