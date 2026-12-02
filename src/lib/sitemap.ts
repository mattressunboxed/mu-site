// Sitemap entries from Supabase (site_sitemap_v) plus the static pages, one list per file.
// The whole set is read in one go, kept at the edge for an hour, and a last good copy is kept
// in KV (SITE_DATA, key sitemap:v1), so the sitemap never comes back empty if Supabase fails.
import { env } from 'cloudflare:workers';
import { SITEMAP_FILES, STATIC_PAGES, type SitemapFile } from '../config/sitemap';

export interface Entry {
  path: string;
  lastmod: string | null;
}
export type Sitemaps = Record<SitemapFile, Entry[]>;

interface KV {
  get(key: string, type: 'json'): Promise<unknown>;
  put(key: string, value: string): Promise<void>;
}
const cfg = env as unknown as { SUPABASE_URL?: string; SUPABASE_READ_KEY?: string; SITE_DATA?: KV };
const KV_KEY = 'sitemap:v1';
const PAGE = 1000;

async function fromSupabase(): Promise<Sitemaps | null> {
  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_READ_KEY) return null;
  const rows: { file: string; path: string; lastmod: string | null }[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const res = await fetch(
      `${cfg.SUPABASE_URL}/rest/v1/site_sitemap_v?select=file,path,lastmod&order=file,path&limit=${PAGE}&offset=${offset}`,
      { headers: { apikey: cfg.SUPABASE_READ_KEY, Accept: 'application/json' }, signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) return null;
    const page = (await res.json()) as typeof rows;
    rows.push(...page);
    if (page.length < PAGE) break;
  }
  if (!rows.length) return null;
  const out = Object.fromEntries(SITEMAP_FILES.map(({ file }) => [file, [] as Entry[]])) as Sitemaps;
  for (const [file, paths] of Object.entries(STATIC_PAGES)) {
    for (const path of paths) out[file as SitemapFile].push({ path, lastmod: null });
  }
  for (const r of rows) out[r.file as SitemapFile]?.push({ path: r.path, lastmod: r.lastmod });
  return out;
}

export async function getSitemaps(waitUntil: (p: Promise<unknown>) => void): Promise<Sitemaps | null> {
  let fresh: Sitemaps | null = null;
  try {
    fresh = await fromSupabase();
  } catch {}
  if (fresh) {
    if (cfg.SITE_DATA) waitUntil(cfg.SITE_DATA.put(KV_KEY, JSON.stringify(fresh)).catch(() => {}));
    return fresh;
  }
  try {
    return cfg.SITE_DATA ? ((await cfg.SITE_DATA.get(KV_KEY, 'json')) as Sitemaps | null) : null;
  } catch {
    return null;
  }
}

const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function urlset(origin: string, entries: Entry[]): string {
  const urls = entries
    .map((e) => {
      const loc = escapeXml(origin + (e.path === '/' ? '/' : e.path));
      const lastmod = e.lastmod ? `<lastmod>${e.lastmod.slice(0, 10)}</lastmod>` : '';
      return `  <url><loc>${loc}</loc>${lastmod}</url>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function sitemapIndex(origin: string, files: { file: string; lastmod: string | null }[]): string {
  const items = files
    .map((f) => `  <sitemap><loc>${origin}/sitemaps/${f.file}.xml</loc>${f.lastmod ? `<lastmod>${f.lastmod.slice(0, 10)}</lastmod>` : ''}</sitemap>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}\n</sitemapindex>\n`;
}

/** Edge-cache a generated response for an hour. */
export async function cached(request: Request, build: () => Promise<Response>, waitUntil: (p: Promise<unknown>) => void) {
  const cache = typeof caches !== 'undefined' ? (caches as unknown as { default: Cache }).default : null;
  const key = new Request(new URL(request.url).toString(), { method: 'GET' });
  if (cache) {
    const hit = await cache.match(key).catch(() => undefined);
    if (hit) return hit;
  }
  const res = await build();
  if (cache && res.ok) waitUntil(cache.put(key, res.clone()).catch(() => {}));
  return res;
}

export const xml = (body: string) =>
  new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });

export const unavailable = () =>
  new Response("The sitemap can't be read right now. Please try again later.", {
    status: 503,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '3600' },
  });
