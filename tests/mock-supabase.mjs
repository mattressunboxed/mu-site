// Stand-in for Supabase's REST API in local previews (this workspace can't reach Supabase):
// serves tests/fixtures/<view>/<slug>.json for ?slug=eq.<slug> (each one for ?slug=in.(a,b)), tests/fixtures/<view>/_all.json for a
// list without a slug (filtered by kind=eq.<kind> when given), tests/fixtures/rpc/<name>__<scope>__<value>.json
// or tests/fixtures/rpc/<name>.json for /rpc/<name>, and an empty list otherwise.
// Usage: node tests/mock-supabase.mjs [port]   then SUPABASE_URL=http://127.0.0.1:<port> in .dev.vars
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const port = Number(process.argv[2] || 54399);
createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const m = url.pathname.match(/^\/rest\/v1\/([a-z_]+)$/);
  const rpc = url.pathname.match(/^\/rest\/v1\/rpc\/([a-z_]+)$/);
  let body = '[]';
  if (rpc) {
    let args = {};
    if (req.method === 'POST') {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      try { args = JSON.parse(raw || '{}'); } catch {}
    }
    const named = args.p_scope ? `./fixtures/rpc/${rpc[1]}__${args.p_scope}__${args.p_value}.json` : null;
    body = (named && (await readFile(new URL(named, import.meta.url), 'utf8').catch(() => null)))
      || (await readFile(new URL(`./fixtures/rpc/${rpc[1]}.json`, import.meta.url), 'utf8').catch(() => (args.p_scope ? '{}' : '[]')));
  } else if (m) {
    const slug = (url.searchParams.get('slug') || '').replace(/^eq\./, '');
    const kind = (url.searchParams.get('kind') || '').replace(/^eq\./, '');
    if (m[1] === 'site_stats_v') body = JSON.stringify([{ price_count_text: '5,000+', prices_updated_at: new Date().toISOString() }]);
    else if (slug.startsWith('in.(')) {
      const rows = [];
      for (const one of slug.slice(4, -1).split(',')) {
        rows.push(...JSON.parse(await readFile(new URL(`./fixtures/${m[1]}/${one}.json`, import.meta.url), 'utf8').catch(() => '[]')));
      }
      body = JSON.stringify(rows);
    } else if (slug) body = await readFile(new URL(`./fixtures/${m[1]}/${slug}.json`, import.meta.url), 'utf8').catch(() => '[]');
    else {
      const all = await readFile(new URL(`./fixtures/${m[1]}/_all.json`, import.meta.url), 'utf8').catch(() => null);
      if (all) body = kind ? JSON.stringify(JSON.parse(all).filter((r) => r.kind === kind)) : all;
    }
  }
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(body);
}).listen(port, '127.0.0.1', () => console.log(`mock supabase on ${port}`));
