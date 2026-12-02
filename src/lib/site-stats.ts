// "5,000+ live prices, updated 34 min ago" in the nav, mobile menu and footer.
// Read from Supabase site_stats_v (live prices floored to the thousand, as the live site shows),
// cached at the edge for 10 minutes.
import { env } from 'cloudflare:workers';

export interface SiteStats {
  /** "5,000+" */
  count: string;
  /** ISO time of the newest price, for the relative "updated" text. */
  updated: string;
}

const CACHE_KEY = 'https://mu-site.internal/site-stats/v1';
const TTL = 600;

async function fromSupabase(): Promise<SiteStats | null> {
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_READ_KEY;
  if (!url || !key) return null;
  const res = await fetch(`${url}/rest/v1/site_stats_v?select=price_count_text,prices_updated_at`, {
    headers: { apikey: key, Accept: 'application/json' },
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) return null;
  const rows = (await res.json()) as { price_count_text: string | null; prices_updated_at: string | null }[];
  const row = rows[0];
  if (!row?.price_count_text || !row.prices_updated_at) return null;
  return { count: row.price_count_text, updated: new Date(row.prices_updated_at).toISOString() };
}

export async function getSiteStats(): Promise<SiteStats | null> {
  // Local previews can't always reach Supabase: .dev.vars may set SITE_STATS_DEMO="5,000+|<ISO time>".
  const demo = (env as unknown as { SITE_STATS_DEMO?: string }).SITE_STATS_DEMO;
  if (demo) {
    const [count, updated] = demo.split('|');
    return { count, updated };
  }
  const cache = typeof caches !== 'undefined' ? (caches as unknown as { default: Cache }).default : null;
  try {
    const hit = cache && (await cache.match(CACHE_KEY));
    if (hit) return (await hit.json()) as SiteStats;
  } catch {}
  try {
    const stats = await fromSupabase();
    if (stats && cache) {
      await cache.put(
        CACHE_KEY,
        new Response(JSON.stringify(stats), {
          headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${TTL}` },
        }),
      );
    }
    return stats;
  } catch {
    return null;
  }
}
