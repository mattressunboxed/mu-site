// Serves the mu-search index from this site's own origin, through a service binding
// to the existing mu-search Worker (which builds it from Supabase and caches it).
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

export const GET: APIRoute = async () => {
  const search = (env as unknown as { MU_SEARCH?: Fetcher }).MU_SEARCH;
  if (!search) return new Response('{"error":"unavailable"}', { status: 503, headers: { 'Content-Type': 'application/json' } });
  try {
    const res = await search.fetch('https://mu-search/api/search-index', { headers: { Accept: 'application/json' } });
    return new Response(res.body, {
      status: res.status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': res.ok ? 'public, max-age=300' : 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response('{"error":"unavailable"}', { status: 503, headers: { 'Content-Type': 'application/json' } });
  }
};
