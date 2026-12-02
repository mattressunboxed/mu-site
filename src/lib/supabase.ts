// Reads the site's Supabase views with the publishable (read-only) key. Each answer is kept at
// the edge for a few minutes, so a busy page costs one Supabase read per cache period.
import { env } from 'cloudflare:workers';

const cfg = env as unknown as { SUPABASE_URL?: string; SUPABASE_READ_KEY?: string };

export class SupabaseError extends Error {}

/** GET /rest/v1/<view>?<query>, cached at the edge for `ttl` seconds. Throws SupabaseError if Supabase can't answer. */
export async function readView<T>(view: string, query: string, ttl = 300): Promise<T[]> {
  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_READ_KEY) throw new SupabaseError('Supabase is not configured');
  const url = `${cfg.SUPABASE_URL}/rest/v1/${view}?${query}`;
  const cache = typeof caches !== 'undefined' ? (caches as unknown as { default: Cache }).default : null;
  const key = `https://mu-site.internal/supabase/${view}?${query}`;
  if (cache) {
    const hit = await cache.match(key).catch(() => undefined);
    if (hit) return (await hit.json()) as T[];
  }
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { apikey: cfg.SUPABASE_READ_KEY, Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });
  } catch (e) {
    throw new SupabaseError(`Supabase unreachable: ${(e as Error).message}`);
  }
  if (!res.ok) throw new SupabaseError(`Supabase ${res.status} for ${view}`);
  const body = await res.text();
  if (cache) {
    await cache
      .put(key, new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${ttl}` } }))
      .catch(() => {});
  }
  return JSON.parse(body) as T[];
}
