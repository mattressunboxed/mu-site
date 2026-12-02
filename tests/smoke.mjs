// Smoke test against a running build (astro preview). Usage: node tests/smoke.mjs http://localhost:4329
const base = process.argv[2] || 'http://localhost:4329';
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); };
const get = (path) => fetch(base + path, { redirect: 'manual' });

const home = await get('/');
const html = await home.text();
check(home.status === 200, 'home returns 200');
check(/<html lang="en-GB"/.test(html), 'html lang is en-GB');
check(/<title>[^<]+<\/title>/.test(html), 'home has a title');
check(/<meta name="description" content="[^"]+"/.test(html), 'home has a meta description');
check(/<link rel="canonical" href="https:\/\/www\.mattressunboxed\.co\.uk"/.test(html), 'home canonical has no trailing slash');
check(/property="og:image" content="https:\/\//.test(html), 'home has og:image');
check(/application\/ld\+json/.test(html), 'home has JSON-LD');
const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
check(ld.length > 0 && ld.every((m) => { try { JSON.parse(m[1]); return true; } catch { return false; } }), 'JSON-LD parses');
check(!/FAQPage/.test(html), 'no FAQPage schema');
check(/id="mu-consent-tpl"/.test(html), 'cookie banner template present');

const robots = await get('/robots.txt');
check(robots.status === 200, 'robots.txt returns 200');
check(/Disallow: \//.test(await robots.text()), 'staging robots.txt disallows all');

const missing = await get('/this-page-does-not-exist');
check(missing.status === 404, 'missing page returns 404');

const slash = await get('/style-guide/?a=1');
check(slash.status === 301 && /\/style-guide\?a=1$/.test(slash.headers.get('location') || ''), 'trailing slash 301s to no slash, keeping the query');

if (failures.length) { console.error(`\n${failures.length} failed`); process.exit(1); }
console.log('\nAll passed');
