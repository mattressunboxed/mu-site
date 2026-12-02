// Saves the live HTML of chosen pages to data/baseline/pages/, for building templates to match.
// Usage: PAGES="/mattresses/a,/mattress/b" node scripts/baseline/pages.mjs
import { mkdir, writeFile } from 'node:fs/promises';

const ORIGIN = 'https://www.mattressunboxed.co.uk';
const pages = (process.env.PAGES || '').split(',').map((p) => p.trim()).filter(Boolean);
await mkdir('data/baseline/pages', { recursive: true });
for (const p of pages) {
  const res = await fetch(ORIGIN + p, { headers: { 'user-agent': 'mu-baseline (Mattress Unboxed rebuild check)' } });
  const html = await res.text();
  const file = p.replace(/^\//, '').replace(/\//g, '__') || 'home';
  await writeFile(`data/baseline/pages/${file}.html`, html);
  console.log(res.status, p, html.length);
}
