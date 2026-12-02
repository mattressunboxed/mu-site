// Stand-in for Supabase's REST API in local previews (this workspace can't reach Supabase):
// serves tests/fixtures/<view>/<slug>.json for ?slug=eq.<slug>, and an empty list otherwise.
// Usage: node tests/mock-supabase.mjs [port]   then SUPABASE_URL=http://127.0.0.1:<port> in .dev.vars
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const port = Number(process.argv[2] || 54399);
createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const m = url.pathname.match(/^\/rest\/v1\/([a-z_]+)$/);
  let body = '[]';
  if (m) {
    const slug = (url.searchParams.get('slug') || '').replace(/^eq\./, '');
    if (m[1] === 'site_stats_v') body = JSON.stringify([{ price_count_text: '5,000+', prices_updated_at: new Date().toISOString() }]);
    else if (slug) body = await readFile(new URL(`./fixtures/${m[1]}/${slug}.json`, import.meta.url), 'utf8').catch(() => '[]');
  }
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(body);
}).listen(port, '127.0.0.1', () => console.log(`mock supabase on ${port}`));
