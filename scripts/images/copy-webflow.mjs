// Copies every Webflow-hosted file the site uses into R2 (mu-images-eu) under a tidy name,
// served at https://images.mattressunboxed.co.uk/assets/<name>. Webflow's ID prefixes are
// dropped from the name ("…/60492f9a…_mattress-unboxed.jpg" -> "mattress-unboxed.jpg"); when two
// different files would share a name, the later one gets -2, -3 and so on.
//
// The matching table (original Webflow address -> tidy address) is written to
// data/images/asset-map.csv, src/generated/asset-map.json (what the site uses to swap addresses)
// and Supabase public.site_assets. Names already given are kept on every re-run.
//
// Sources: Supabase (site_webflow_assets_v: content, article HTML, the Webflow archive),
// Webflow's asset library (data/images/webflow-library.txt), and Webflow addresses in src/.
// Only adds files; with DELETE_OLD=true it then removes the earlier copies under webflow/.
//
// Env: SUPABASE_URL, SUPABASE_SECRET_KEY, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_ENDPOINT.
// CHECK_ONLY=true tests R2 access and stops.
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import {
  S3Client, PutObjectCommand, HeadObjectCommand, DeleteObjectCommand, CopyObjectCommand,
  ListObjectsV2Command, DeleteObjectsCommand,
} from '@aws-sdk/client-s3';

const env = process.env;
const PUBLIC = 'https://images.mattressunboxed.co.uk';
const FOLDER = 'assets';
const HOSTS = 'cdn\\.prod\\.website-files\\.com|uploads-ssl\\.webflow\\.com|assets\\.website-files\\.com|global-uploads\\.webflow\\.com|assets-global\\.website-files\\.com';
const WEBFLOW_URL = new RegExp(`https://(?:${HOSTS})/[^"'\`\\s)<>]+`, 'g');
const say = async (s = '') => { console.log(s); if (env.GITHUB_STEP_SUMMARY) await writeFile(env.GITHUB_STEP_SUMMARY, s + '\n', { flag: 'a' }); };

const endpoint = new URL(env.R2_ENDPOINT);
const BUCKET = endpoint.pathname.replace(/^\/+|\/+$/g, '') || 'mu-images-eu';
const s3 = new S3Client({ region: 'auto', endpoint: endpoint.origin, credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY } });

async function exists(key) {
  try { await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key })); return true; }
  catch (e) { if (e?.$metadata?.httpStatusCode === 404 || e?.name === 'NotFound') return false; throw e; }
}
const publicUrl = (key) => `${PUBLIC}/${key.split('/').map(encodeURIComponent).join('/')}`;

// The path after the host identifies a Webflow file (both Webflow hosts serve the same paths).
const pathOf = (url) => decodeURIComponent(new URL(url).pathname);
function tidyName(url) {
  let name = pathOf(url).split('/').pop();
  while (/^[0-9a-f]{24}_/i.test(name)) name = name.slice(25);
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
  let base = (dot > 0 ? name.slice(0, dot) : name).toLowerCase()
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'file';
  return { base, ext: ext === 'jpeg' ? 'jpg' : ext };
}

// 1. R2 access
await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: `${FOLDER}/_access-check.txt`, Body: 'ok', ContentType: 'text/plain' }));
await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: `${FOLDER}/_access-check.txt` }));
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
const counts = { supabase: urls.size, library: 0, repo: 0 };
for (const line of (await readFile('data/images/webflow-library.txt', 'utf8')).split('\n')) {
  const u = line.trim();
  if (u && !u.startsWith('#') && !urls.has(u)) { urls.add(u); counts.library++; }
}
async function walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) { if (e.name !== 'generated') await walk(p); }
    else for (const m of (await readFile(p, 'utf8')).matchAll(WEBFLOW_URL)) if (!urls.has(m[0])) { urls.add(m[0]); counts.repo++; }
  }
}
await walk('src');

// 3. Names: keep every name already given, then name the new files
const MAP_CSV = 'data/images/asset-map.csv';
const byPath = new Map(); // Webflow path -> { name, urls:Set, bytes }
const taken = new Map(); // name -> Webflow path
if (existsSync(MAP_CSV)) {
  for (const line of (await readFile(MAP_CSV, 'utf8')).trim().split('\n').slice(1)) {
    const [webflowUrl, url, bytes] = line.split(',');
    const path = pathOf(webflowUrl);
    const name = url.slice(`${PUBLIC}/${FOLDER}/`.length);
    if (!byPath.has(path)) byPath.set(path, { name, urls: new Set(), bytes: bytes || '' });
    byPath.get(path).urls.add(webflowUrl);
    taken.set(name, path);
  }
}
for (const url of [...urls].sort()) {
  const path = pathOf(url);
  if (byPath.has(path)) { byPath.get(path).urls.add(url); continue; }
  const { base, ext } = tidyName(url);
  let name = ext ? `${base}.${ext}` : base;
  for (let n = 2; taken.has(name); n++) name = ext ? `${base}-${n}.${ext}` : `${base}-${n}`;
  taken.set(name, path);
  byPath.set(path, { name, urls: new Set([url]), bytes: '' });
}
await say(`Files: ${byPath.size} (addresses: ${counts.supabase} from Supabase, ${counts.library} more from Webflow's asset library, ${counts.repo} more from the repo)`);

// 4. Copy: from the earlier R2 copy under webflow/ when there is one, else from Webflow
let copied = 0, kept = 0;
const failed = [];
const entries = [...byPath.entries()];
let i = 0;
async function worker() {
  while (i < entries.length) {
    const [path, rec] = entries[i++];
    const key = `${FOLDER}/${rec.name}`;
    try {
      if (await exists(key)) { kept++; continue; }
      const old = `webflow${path}`;
      if (await exists(old)) {
        await s3.send(new CopyObjectCommand({ Bucket: BUCKET, Key: key, CopySource: `${BUCKET}/${old.split('/').map(encodeURIComponent).join('/')}`, MetadataDirective: 'COPY' }));
      } else {
        const src = [...rec.urls][0];
        let res = await fetch(src);
        if (!res.ok) res = await fetch(src.replace(/^https:\/\/[^/]+\//, 'https://s3.amazonaws.com/webflow-prod-assets/'));
        if (!res.ok) throw new Error(`Webflow answered ${res.status}`);
        const body = Buffer.from(await res.arrayBuffer());
        await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: body, ContentType: res.headers.get('content-type') || 'application/octet-stream', CacheControl: 'public, max-age=31536000, immutable' }));
      }
      copied++;
    } catch (e) { failed.push([path, String(e.message || e)]); }
  }
}
await Promise.all(Array.from({ length: 6 }, worker));

// 5. Every copy must be served
const notServed = [];
for (const [path, rec] of byPath) {
  const res = await fetch(publicUrl(`${FOLDER}/${rec.name}`), { method: 'HEAD' });
  if (!res.ok) { notServed.push([path, res.status]); continue; }
  const head = await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: `${FOLDER}/${rec.name}` }));
  rec.bytes = String(head.ContentLength ?? rec.bytes);
}
await say(`Copied ${copied}, already there ${kept}, failed ${failed.length}. Served: ${byPath.size - notServed.length} of ${byPath.size}.`);
for (const [p, why] of failed) await say(`- failed: ${p} (${why})`);
for (const [p, st] of notServed) await say(`- not served: ${p} (${st})`);
if (failed.length || notServed.length) { process.exitCode = 1; process.exit(); }

// 6. The matching table
const rows = [];
for (const rec of byPath.values()) for (const u of rec.urls) rows.push({ webflow_url: u, url: `${PUBLIC}/${FOLDER}/${rec.name}`, bytes: rec.bytes ? Number(rec.bytes) : null });
rows.sort((a, b) => a.webflow_url.localeCompare(b.webflow_url));
await mkdir('data/images', { recursive: true });
await writeFile(MAP_CSV, 'webflow_url,url,bytes\n' + rows.map((r) => `${r.webflow_url},${r.url},${r.bytes ?? ''}`).join('\n') + '\n');
await mkdir('src/generated', { recursive: true });
const byWebflowPath = Object.fromEntries([...byPath.entries()].map(([p, rec]) => [p, rec.name]).sort());
await writeFile('src/generated/asset-map.json', JSON.stringify(byWebflowPath, null, 0) + '\n');
for (let j = 0; j < rows.length; j += 500) {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/site_assets?on_conflict=webflow_url`, {
    method: 'POST', headers: { ...supa, 'content-type': 'application/json', prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(rows.slice(j, j + 500)),
  });
  if (!res.ok) throw new Error(`Supabase site_assets: ${res.status} ${await res.text()}`);
}
await say(`Matching table: ${rows.length} Webflow addresses -> ${byPath.size} files (data/images/asset-map.csv, Supabase site_assets)`);

// 7. Remove the earlier copies under webflow/
if (env.DELETE_OLD === 'true') {
  let removed = 0, token;
  do {
    const list = await s3.send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: 'webflow/', ContinuationToken: token }));
    const keys = (list.Contents || []).map((o) => ({ Key: o.Key }));
    if (keys.length) { await s3.send(new DeleteObjectsCommand({ Bucket: BUCKET, Delete: { Objects: keys } })); removed += keys.length; }
    token = list.IsTruncated ? list.NextContinuationToken : undefined;
  } while (token);
  await say(`Removed ${removed} earlier copies under webflow/`);
}
