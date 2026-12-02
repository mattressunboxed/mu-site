// Records what the live Webflow site serves, for comparing the new site against it.
// Run by the "Record live baseline" GitHub Action (the workspace can't reach the live site).
// Writes data/baseline/: sitemap-urls.txt, redirects-live.csv, robots.txt.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const ORIGIN = 'https://www.mattressunboxed.co.uk';
const OUT = 'data/baseline';
const UA = 'mu-baseline (Mattress Unboxed rebuild check)';
await mkdir(OUT, { recursive: true });

async function get(url, opts = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fetch(url, { headers: { 'user-agent': UA }, ...opts });
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

// Sitemap (follows a sitemap index if Webflow ever switches to one)
const urls = [];
const queue = [`${ORIGIN}/sitemap.xml`];
while (queue.length) {
  const body = await (await get(queue.shift())).text();
  const locs = [...body.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
  if (/<sitemapindex[\s>]/i.test(body)) queue.push(...locs);
  else urls.push(...locs);
}
const paths = [...new Set(urls.map((u) => new URL(u).pathname))].sort();
await writeFile(`${OUT}/sitemap-urls.txt`, paths.join('\n') + '\n');
console.log(`sitemap: ${paths.length} URLs`);

await writeFile(`${OUT}/robots.txt`, await (await get(`${ORIGIN}/robots.txt`)).text());

// Every exact redirect source in the table, plus a sample for each wildcard
const rules = (await readFile('data/redirects/webflow-v3-11.csv', 'utf8')).trim().split('\n').slice(1).map((l) => l.split(','));
const probes = [];
for (const [source] of rules) {
  if (source.includes('(.*)')) probes.push(source.replace('(.*)', 'baseline-wildcard-probe'));
  else probes.push(source);
}
probes.push('/mattresses/', '/brands/simba/', '/glossary/firm?ref=test');
const results = [];
let i = 0;
async function worker() {
  while (i < probes.length) {
    const p = probes[i++];
    const res = await get(ORIGIN + p, { redirect: 'manual' });
    const loc = res.headers.get('location') || '';
    results.push([p, res.status, loc.replace(ORIGIN, '')]);
  }
}
await Promise.all(Array.from({ length: 8 }, worker));
results.sort((a, b) => a[0].localeCompare(b[0]));
await writeFile(`${OUT}/redirects-live.csv`, 'source,status,location\n' + results.map((r) => r.join(',')).join('\n') + '\n');
const byStatus = results.reduce((m, r) => ((m[r[1]] = (m[r[1]] || 0) + 1), m), {});
console.log('redirect probes by status:', JSON.stringify(byStatus));
