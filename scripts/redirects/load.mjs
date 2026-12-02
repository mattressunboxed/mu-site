// Loads the redirect table into Supabase (public.redirects), which the new site reads.
// Sources: data/redirects/webflow-v3-11.csv (Webflow's live table, Old Path -> New Path)
// and data/redirects/new-site.csv (rules the new site adds). Upserts by source; rules
// no longer in either file are set inactive, never deleted, so hit counts are kept.
// Env: SUPABASE_URL, SUPABASE_SECRET_KEY. DRY_RUN=true only reports.
import { readFile } from 'node:fs/promises';

const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
const DRY = process.env.DRY_RUN === 'true';
const WEBFLOW_FILE = process.env.WEBFLOW_FILE || 'data/redirects/webflow-v3-11.csv';
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) throw new Error('SUPABASE_URL and SUPABASE_SECRET_KEY are required');

const parse = async (file) => (await readFile(file, 'utf8')).trim().split(/\r?\n/).slice(1).map((l) => {
  const [source, target, ...rest] = l.split(',');
  return { source: source.trim(), target: target.trim(), note: rest.join(',').trim() || null };
});
const webflow = (await parse(WEBFLOW_FILE)).map((r) => ({ ...r, note: `Webflow ${WEBFLOW_FILE.match(/v[\d-]+/)?.[0] || 'export'}` }));
const extra = await parse('data/redirects/new-site.csv');
const rows = [...webflow, ...extra].map((r) => ({ ...r, status: 301, is_pattern: r.source.includes('(.*)'), active: true }));

// Checks: unique sources, paths only, no chains (a target that is itself a source)
const sources = new Set();
for (const r of rows) {
  if (!r.source.startsWith('/') || !r.target.startsWith('/')) throw new Error(`Not a path: ${r.source} -> ${r.target}`);
  if (sources.has(r.source)) throw new Error(`Duplicate source: ${r.source}`);
  sources.add(r.source);
}
const chains = rows.filter((r) => sources.has(r.target));
if (chains.length) throw new Error(`Chains: ${chains.map((r) => r.source).join(', ')}`);
console.log(`${rows.length} rules (${webflow.length} from Webflow, ${extra.length} new-site), ${rows.filter((r) => r.is_pattern).length} patterns`);

const headers = { apikey: SUPABASE_SECRET_KEY, authorization: `Bearer ${SUPABASE_SECRET_KEY}`, 'content-type': 'application/json' };
const existing = await (await fetch(`${SUPABASE_URL}/rest/v1/redirects?select=source,active`, { headers })).json();
const gone = existing.filter((e) => e.active && !sources.has(e.source)).map((e) => e.source);
console.log(`In Supabase now: ${existing.length}; to set inactive: ${gone.length}`);
if (DRY) process.exit(0);

for (let i = 0; i < rows.length; i += 500) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/redirects?on_conflict=source`, {
    method: 'POST', headers: { ...headers, prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows.slice(i, i + 500)),
  });
  if (!res.ok) throw new Error(`Upsert failed: ${res.status} ${await res.text()}`);
}
for (const source of gone) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/redirects?source=eq.${encodeURIComponent(source)}`, {
    method: 'PATCH', headers: { ...headers, prefer: 'return=minimal' }, body: JSON.stringify({ active: false }),
  });
  if (!res.ok) throw new Error(`Deactivate failed: ${res.status}`);
}
console.log('Loaded.');
