// Copies every Webflow-hosted file the site uses into R2 (mu-images-eu), served at
// https://images.mattressunboxed.co.uk/webflow/<Webflow path>. The path is kept as it is,
// so a Webflow address maps to its copy by swapping the host (src/lib/assets.ts).
//
// Sources: Supabase (site_webflow_assets_v: content, article HTML, the Webflow archive),
// Webflow's asset library for the site, and Webflow addresses written in the repo's src/.
// Files already in R2 are skipped. Only adds files under webflow/; never deletes or overwrites.
//
// Env: SUPABASE_URL, SUPABASE_SECRET_KEY, WEBFLOW_TOKEN, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY,
// R2_ENDPOINT. CHECK_ONLY=true tests R2 access with one small file and stops.
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { S3Client, PutObjectCommand, HeadObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';

const env = process.env;
const SITE_ID = '5db6a804da948231bbeee2c6';
const PUBLIC = 'https://images.mattressunboxed.co.uk';
const WEBFLOW_HOSTS = /^https:\/\/(cdn\.prod\.website-files\.com|uploads-ssl\.webflow\.com|assets\.website-files\.com|global-uploads\.webflow\.com|assets-global\.website-files\.com)\//;
const say = (s = '') => { console.log(s); if (env.GITHUB_STEP_SUMMARY) return writeFile(env.GITHUB_STEP_SUMMARY, s + '\n', { flag: 'a' }); };

// R2 endpoint may be given with or without the bucket on the end.
const endpoint = new URL(env.R2_ENDPOINT);
const BUCKET = endpoint.pathname.replace(/^\/+|\/+$/g, '') || 'mu-images-eu';
const s3 = new S3Client({
  region: 'auto',
  endpoint: endpoint.origin,
  credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
});
const keyFor = (url) => 'webflow' + decodeURIComponent(new URL(url).pathname);

async function exists(key) {
  try { await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key })); return true; }
  catch (e) { if (e?.$metadata?.httpStatusCode === 404 || e?.name === 'NotFound') return false; throw e; }
}

// 1. Can we write to the bucket?
const probe = 'webflow/_access-check.txt';
await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: probe, Body: 'ok', ContentType: 'text/plain' }));
await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: probe }));
await say(`R2 access to \`${BUCKET}\`: ok`);
if (env.CHECK_ONLY === 'true') process.exit(0);

// 2. Collect addresses
const urls = new Set();
const supa = { apikey: env.SUPABASE_SECRET_KEY, authorization: `Bearer ${env.SUPABASE_SECRET_KEY}` };
for (let offset = 0; ; offset += 1000) {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/site_webflow_assets_v?select=url&limit=1000&offset=${offset}`, { headers: supa });
  if (!res.ok) throw new Error(`Supabase: ${res.status} ${await res.text()}`);
  const rows = await res.json();
  rows.forEach((r) => urls.add(r.url));
  if (rows.length < 1000) break;
}
const fromSupabase = urls.size;

let fromLibrary = 0;
if (env.WEBFLOW_TOKEN) {
  for (let offset = 0; ; offset += 100) {
    const res = await fetch(`https://api.webflow.com/v2/sites/${SITE_ID}/assets?limit=100&offset=${offset}`, { headers: { authorization: `Bearer ${env.WEBFLOW_TOKEN}` } });
    if (!res.ok) { await say(`Webflow asset library not read (${res.status}); continuing with the rest`); break; }
    const body = await res.json();
    for (const a of body.assets || []) {
      for (const u of [a.hostedUrl, a.url, ...(a.variants || []).map((v) => v.hostedUrl)]) {
        if (u && WEBFLOW_HOSTS.test(u) && !urls.has(u)) { urls.add(u); fromLibrary++; }
      }
    }
    if (!body.assets?.length || (body.pagination && offset + 100 >= body.pagination.total)) break;
  }
}

let fromRepo = 0;
async function walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) await walk(p);
    else for (const m of (await readFile(p, 'utf8')).matchAll(/https:\/\/(?:cdn\.prod\.website-files\.com|uploads-ssl\.webflow\.com|assets\.website-files\.com|global-uploads\.webflow\.com|assets-global\.website-files\.com)\/[^"'`\s)<>]+/g)) {
      if (!urls.has(m[0])) { urls.add(m[0]); fromRepo++; }
    }
  }
}
await walk('src');
await say(`Files to copy: ${urls.size} (${fromSupabase} from Supabase, ${fromLibrary} more from Webflow's asset library, ${fromRepo} more from the repo)`);

// 3. Copy
const manifest = [];
const failed = [];
let copied = 0, skipped = 0;
const list = [...urls].sort();
let i = 0;
async function worker() {
  while (i < list.length) {
    const url = list[i++];
    const key = keyFor(url);
    try {
      if (await exists(key)) { skipped++; manifest.push([url, key, '', 'already in R2']); continue; }
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Webflow answered ${res.status}`);
      const body = Buffer.from(await res.arrayBuffer());
      const type = res.headers.get('content-type') || 'application/octet-stream';
      await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: body, ContentType: type, CacheControl: 'public, max-age=31536000, immutable' }));
      copied++;
      manifest.push([url, key, String(body.length), createHash('sha256').update(body).digest('hex').slice(0, 16)]);
    } catch (e) {
      failed.push([url, String(e.message || e)]);
    }
  }
}
await Promise.all(Array.from({ length: 6 }, worker));

// 4. Check every copy is served publicly
let served = 0;
const notServed = [];
for (const [url, key] of manifest) {
  const res = await fetch(`${PUBLIC}/${key.split('/').map(encodeURIComponent).join('/')}`, { method: 'HEAD' });
  if (res.ok) served++; else notServed.push([url, res.status]);
}

manifest.sort((a, b) => a[0].localeCompare(b[0]));
await mkdir('data/images', { recursive: true });
await writeFile('data/images/webflow-assets.csv', 'webflow_url,r2_key,bytes,sha256\n' + manifest.map((r) => r.map((v) => (/[",]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(',')).join('\n') + '\n');

await say(`Copied ${copied}, already there ${skipped}, failed ${failed.length}. Served publicly: ${served} of ${manifest.length}.`);
for (const [u, why] of failed) await say(`- failed: ${u} (${why})`);
for (const [u, st] of notServed) await say(`- not served: ${u} (${st})`);
if (failed.length || notServed.length) process.exitCode = 1;
