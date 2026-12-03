// The compare tool's picker: every live mattress with its brand, image and from price (mu_compare_list_v),
// cached at the edge for 15 minutes. Read by the page script only when someone opens the picker.
import type { APIRoute } from 'astro';
import { getComparePicks } from '../../lib/data/compare';
import { asset } from '../../lib/assets';

export const GET: APIRoute = async () => {
  try {
    const rows = await getComparePicks();
    const models = rows.map((r) => [r.slug, r.name, r.brand ?? '', asset(r.image_url) ?? '', r.from_price == null ? null : Number(r.from_price)]);
    return new Response(JSON.stringify({ models }), {
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' },
    });
  } catch {
    return new Response('{"error":"unavailable"}', { status: 503, headers: { 'Content-Type': 'application/json' } });
  }
};
