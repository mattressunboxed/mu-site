// "5,000+ live prices, updated 34 min ago" in the nav, mobile menu and footer.
// Counted from Supabase (mu_model_prices_v, available sizes), floored to the thousand like the live
// Site Stats item that mu-prices writes after each run. Cached at the edge for 10 minutes.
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
  const headers = { apikey: key, Accept: 'application/json' };
  const base = `${url}/rest/v1/mu_model_prices_v`;
  const signal = AbortSignal.timeout(4000);
  const [countRes, latestRes] = await Promise.all([
    fetch(`${base}?select=price_id&variant_available=is.true&limit=1`, {
      headers: { ...headers, Prefer: 'count=exact' },
      signal,
    }),
    fetch(`${base}?select=price_updated_at&variant_available=is.true&order=price_updated_at.desc.nullslast&limit=1`, {
      headers,
      signal,
    }),
  ]);
  if (!countRes.ok || !latestRes.ok) return null;
  const total = Number((countRes.headers.get('content-range') || '').split('/')[1]);
  const latest = (await latestRes.json()) as { price_updated_at: string | null }[];
  if (!Number.isFinite(total) || total < 1000 || !latest[0]?.price_updated_at) return null;
  const floored = Math.floor(total / 1000) * 1000;
  return { count: `${floored.toLocaleString('en-GB')}+`, updated: new Date(latest[0].price_updated_at).toISOString() };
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
