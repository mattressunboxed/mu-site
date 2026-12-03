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

// Images: nothing in the page still loads from Webflow, and the copies are served
const webflowRefs = html.match(/https:\/\/(cdn\.prod\.website-files\.com|uploads-ssl\.webflow\.com)\//g) || [];
check(webflowRefs.length === 0, `home loads nothing from Webflow (${webflowRefs.length})`);
const og = (html.match(/property="og:image" content="([^"]+)"/) || [])[1];
const ogRes = og ? await fetch(og, { method: 'HEAD' }) : null;
check(!!ogRes && ogRes.ok && og.startsWith('https://images.mattressunboxed.co.uk/assets/'), 'share image is served from R2 under /assets/');

// Size page (real Supabase data)
const sp = await get('/mattresses/simba-hybrid-mattress-uk-king');
const spHtml = await sp.text();
check(sp.status === 200, `size page returns 200 (${sp.status}${sp.status !== 200 ? ': ' + spHtml.slice(0, 200) : ''})`);
check((spHtml.match(/<h1[\s>]/g) || []).length === 1 && /<h1[^>]*>[^<]*Simba Hybrid[^<]*<\/h1>/.test(spHtml), 'size page has one H1, the mattress name');
check(/<title>[^<]*Simba Hybrid[^<]*<\/title>/.test(spHtml), 'size page title is the mattress name');
check(/name="description" content="Shop the Simba Hybrid Mattress in UK King\./.test(spHtml), 'size page description follows the Webflow pattern');
check(/"@type":"Product"/.test(spHtml) && /"@type":"AggregateOffer"/.test(spHtml) && /"@type":"BreadcrumbList"/.test(spHtml), 'size page has Product, AggregateOffer and BreadcrumbList schema');
check(/href="https:\/\/go\.mattressunboxed\.co\.uk\/r\/[^"]+"[^>]*rel="sponsored noopener"/.test(spHtml), 'buy links are go links with rel=sponsored');
check(!/(cdn\.prod\.website-files\.com|uploads-ssl\.webflow\.com)\//.test(spHtml), 'size page loads nothing from Webflow');
check(!/FAQPage/.test(spHtml), 'size page has no FAQPage schema');
const nope = await get('/mattresses/this-mattress-does-not-exist');
check(nope.status === 404, 'unknown size page returns 404');
const old = await get('/mattresses/leesa-premium-foam-mattress-uk-single');
check(old.status === 301 && old.headers.get('location') === '/mattresses', 'retired size page redirects by its rule');

// Model page (real Supabase data)
const mp = await get('/mattress/simba-hybrid-mattress');
const mpHtml = await mp.text();
check(mp.status === 200, `model page returns 200 (${mp.status}${mp.status !== 200 ? ': ' + mpHtml.slice(0, 200) : ''})`);
check((mpHtml.match(/<h1[\s>]/g) || []).length === 1 && /<h1[^>]*>Simba Hybrid Mattress<\/h1>/.test(mpHtml), 'model page has one H1, the mattress name');
check(/<title>Simba Hybrid Mattress: Prices &amp; Features<\/title>/.test(mpHtml), 'model page title follows the Webflow pattern');
check(/name="description" content="See Simba Hybrid Mattress latest prices, key features, best retailers and available sizes\."/.test(mpHtml), 'model page description follows the Webflow pattern');
check(/"@type":"Product"/.test(mpHtml) && /"@type":"AggregateOffer"/.test(mpHtml) && /"@type":"BreadcrumbList"/.test(mpHtml), 'model page has Product, AggregateOffer and BreadcrumbList schema');
check(/href="https:\/\/go\.mattressunboxed\.co\.uk\/r\/[^"]+"[^>]*rel="sponsored noopener"/.test(mpHtml), 'model page buy links are go links with rel=sponsored');
check((mpHtml.match(/role="tabpanel"/g) || []).length >= 2, 'model page has a price panel for each size');
check(/How firm does it feel\?/.test(mpHtml) && /typically feels/.test(mpHtml) && /really cost\?/.test(mpHtml), 'model page has the firmness, feel and cost-per-night widgets');
check(/Other mattresses from Simba/.test(mpHtml) && /Similar mattresses to the Simba Hybrid Mattress/.test(mpHtml), 'model page has brand and similar mattress cards');
check(!/(cdn\.prod\.website-files\.com|uploads-ssl\.webflow\.com)\//.test(mpHtml), 'model page loads nothing from Webflow');
check(!/FAQPage/.test(mpHtml), 'model page has no FAQPage schema');
// Task 189: the "last updated" date is the content date, not the price run, and matches dateModified.
const mpUpdated = mpHtml.match(/This page was last updated on <time datetime="([^"]+)"[^>]*>(\d{1,2} [A-Z][a-z]+ \d{4})<\/time>/);
check(Boolean(mpUpdated), 'model page shows "This page was last updated on" in the site date style');
check(Boolean(mpUpdated) && mpHtml.includes(`"dateModified":"${mpUpdated[1]}"`), 'model page dateModified is the same content date');
const mnope = await get('/mattress/this-mattress-does-not-exist');
check(mnope.status === 404, 'unknown model page returns 404');

// Automatic internal links (link_map), as the nightly mu-autolink job adds them to the live pages:
// at most 5 on a mattress page and 3 in a size page's own copy, one per target, never on Tier B size pages.
const MAP_LINK = /<a href="(\/(?:mattress-type|firmness|sleeping-positions|mattress-sizes|glossary|how-we-test)[^"]*)">/g;
const blocks = (h, re) => [...h.matchAll(re)].map((m) => m[1]).join(' ');
const mapLinks = (h) => [...h.matchAll(MAP_LINK)].map((m) => m[1]);
const alModel = blocks(await (await get('/mattress/rem-fit-natural-lux-hybrid-mattress')).text(), /<div class="rich p-sm"[^>]*>([\s\S]*?)<\/div>/g);
const alM = mapLinks(alModel);
check(alM.length >= 1 && alM.length <= 5 && new Set(alM).size === alM.length, `mattress page copy has 1 to 5 automatic links, one per target (${alM.join(', ')})`);
const ownCopy = (h) => blocks(h, /<div class="(?:rich p-sm|panel__body p-sm)"[^>]*>([\s\S]*?)<\/div>/g);
const alS = mapLinks(ownCopy(await (await get('/mattresses/silentnight-ultragel-cooltouch-3000-soft-mattress-uk-single')).text()));
check(alS.length >= 1 && alS.length <= 3 && new Set(alS).size === alS.length, `size page copy has 1 to 3 automatic links, one per target (${alS.join(', ')})`);
const alB = mapLinks(ownCopy(await (await get('/mattresses/hypnos-denhome-luxury-comfort-mattress-uk-emperor')).text()));
check(alB.length === 0, `Tier B size page copy gets no automatic links (${alB.join(', ')})`);

// Listings (real Supabase data)
const ls = await get('/mattresses');
const lsHtml = await ls.text();
check(ls.status === 200, `/mattresses returns 200 (${ls.status}${ls.status !== 200 ? ': ' + lsHtml.slice(0, 200) : ''})`);
check(/<title>Browse 1000\+ Mattresses \| Live Prices &amp; Key Details<\/title>/.test(lsHtml), '/mattresses title as live');
check(/<h1[^>]*>Top brand mattresses\.<\/h1>/.test(lsHtml), '/mattresses H1 as live');
const lsCount = Number(((lsHtml.match(/data-count[^>]*>([\d,]+) mattresses/) || [])[1] || '0').replace(/,/g, ''));
check(lsCount >= 1000, `/mattresses lists every mattress (${lsCount})`);
check((lsHtml.match(/class="card"/g) || []).length === 30, '/mattresses shows 30 cards');
check(/"@type":"CollectionPage"/.test(lsHtml), '/mattresses has CollectionPage schema');
check(!/<meta name="robots" content="noindex"/.test(lsHtml), '/mattresses is indexable');
const lf = await get('/mattresses?size=uk-king&sale=1&sort=price-asc');
const lfHtml = await lf.text();
const lfCount = Number(((lfHtml.match(/data-count[^>]*>([\d,]+) mattresses/) || [])[1] || '0').replace(/,/g, ''));
check(lf.status === 200 && lfCount > 0 && lfCount < lsCount, `filtered /mattresses narrows the list (${lfCount})`);
check(/<meta name="robots" content="noindex"/.test(lfHtml) && /<link rel="canonical" href="https:\/\/www\.mattressunboxed\.co\.uk\/mattresses"/.test(lfHtml), 'filtered /mattresses is noindex with the canonical on /mattresses');
check(/href="\/mattresses\/[a-z0-9-]+-uk-king"/.test(lfHtml), 'with one size chosen, cards link to that size page');
const lp = await get('/mattresses?page=2');
check(lp.status === 200 && /<link rel="canonical" href="https:\/\/www\.mattressunboxed\.co\.uk\/mattresses\?page=2"/.test(await lp.text()), '/mattresses?page=2 keeps its own canonical');

// Brand, retailer, firmness, type, position and size pages and hubs (real Supabase data)
const scoped = [
  ['/brands/simba', /<title>Are Simba Mattresses Any Good\? Prices &amp; Deals<\/title>/, /<h1[^>]*>Simba mattresses &amp; latest prices<\/h1>/],
  ['/retailers/dreams', /<title>Dreams Mattresses[^<]*<\/title>/, /<h1[^>]*>Dreams<\/h1>/],
  ['/firmness/medium-firm', /<title>Medium Firm Mattresses UK[^<]*<\/title>/, /<h1[^>]*>Medium Firm Mattresses<\/h1>/],
  ['/mattress-type/hybrid', /<title>Hybrid Mattresses UK[^<]*<\/title>/, /<h1[^>]*>Hybrid Mattresses<\/h1>/],
  ['/sleeping-positions/side-sleeping', /<title>Best Mattress for Side Sleepers UK[^<]*<\/title>/, /<h1[^>]*>Best Mattresses for Side Sleepers<\/h1>/],
  ['/mattress-sizes/uk-king', /<title>King Size Mattresses 150 x 200cm[^<]*<\/title>/, /<h1[^>]*>UK King Size Mattresses<\/h1>/],
];
for (const [path, title, h1] of scoped) {
  const res = await get(path);
  const body = await res.text();
  const count = Number(((body.match(/data-count[^>]*>([\d,]+) mattresses/) || [])[1] || '0').replace(/,/g, ''));
  check(res.status === 200 && title.test(body) && h1.test(body), `${path} returns 200 with the live title and H1 (${res.status})`);
  check(count > 0 && /class="card"/.test(body), `${path} lists its mattresses (${count})`);
  check(/"@type":"CollectionPage"/.test(body) && /"@type":"BreadcrumbList"/.test(body), `${path} has CollectionPage and BreadcrumbList schema`);
  check(!/(cdn\.prod\.website-files\.com|uploads-ssl\.webflow\.com)\//.test(body), `${path} loads nothing from Webflow`);
}
check((await get('/brands/this-brand-does-not-exist')).status === 404, 'unknown brand returns 404');
const sz = await (await get('/mattress-sizes/uk-king')).text();
check(!/data-opts="size"/.test(sz), 'size page has no size filter (its own facet)');
const rc = await get('/retailers/dreams?cheapest=1');
check(rc.status === 200 && /Cheapest at Dreams/.test(await rc.text()), 'retailer page has the "Cheapest at" filter');
const hubs = [['/brands', 'Top UK mattress brands.', '/brands/simba'], ['/retailers', 'Top UK mattress retailers', '/retailers/dreams'], ['/firmness', 'Mattress firmness', '/firmness/medium-firm'], ['/mattress-type', 'Mattress types', '/mattress-type/hybrid'], ['/sleeping-positions', 'Sleeping Positions', '/sleeping-positions/side-sleeping'], ['/mattress-sizes', 'Mattress sizes', '/mattress-sizes/uk-king']];
for (const [path, h1, link] of hubs) {
  const res = await get(path);
  const body = await res.text();
  check(res.status === 200 && body.includes(`>${h1}</h1>`) && body.includes(`href="${link}"`) && /"@type":"ItemList"/.test(body), `${path} hub returns 200 with its H1, links and ItemList`);
}

// Articles, authors, categories, tags and glossary (real Supabase data)
const ldTypes = (h) => [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => { try { return (JSON.parse(m[1])['@graph'] || []).map((n) => n['@type']); } catch { return ['(bad json)']; } });
const noWebflow = (h) => !/(cdn\.prod\.website-files\.com|uploads-ssl\.webflow\.com)\//.test(h);
const ah = await get('/articles'); const ahHtml = await ah.text();
check(ah.status === 200 && /<h1[^>]*>Mattress articles &amp; guides<\/h1>/.test(ahHtml), '/articles has the live H1');
check((ahHtml.match(/href="\/articles\/[a-z0-9-]+"/g) || []).length >= 10, '/articles lists the published articles');
const ap = await get('/articles/best-mattress-for-back-pain-uk'); const apHtml = await ap.text();
check(ap.status === 200 && (apHtml.match(/<h1[\s>]/g) || []).length === 1 && /<h1[^>]*>Best mattress for back pain \(UK\)<\/h1>/.test(apHtml), 'article page has one H1, the article title');
check(/<title>Best mattress for back pain UK: picks and evidence<\/title>/.test(apHtml), 'article page title is its SEO title');
check(ldTypes(apHtml).includes('Article') && /"author":\{"@type":"Person"/.test(apHtml) && !/FAQPage/.test(apHtml), 'article page has Article schema with its author, and no FAQPage');
check(/Article updated on <time datetime="[^"]+"[^>]*>\d{1,2} [A-Z][a-z]+ \d{4}<\/time>/.test(apHtml), 'article page shows "Article updated on" in the site date style');
check(/<table/.test(apHtml) && /Frequently asked questions/.test(apHtml) && /id="author"/.test(apHtml) && /Related articles/.test(apHtml), 'article page has its table, FAQs, author and related articles');
check(/href="\/tags\/back-pain"/.test(apHtml) && /href="\/categories\/buying-guides"/.test(apHtml), 'article page links its tags and category');
check(noWebflow(apHtml), 'article page loads nothing from Webflow');
check((await get('/articles/this-article-does-not-exist')).status === 404, 'unknown article returns 404');
const auHtml = await (await get('/authors/richard-plumridge')).text();
check(ldTypes(auHtml).includes('ProfilePage') && /href="\/articles\/[a-z0-9-]+"/.test(auHtml), 'author page has ProfilePage schema and lists their articles');
const caHtml = await (await get('/categories/buying-guides')).text();
check((caHtml.match(/href="\/articles\/[a-z0-9-]+"/g) || []).length >= 3 && ldTypes(caHtml).includes('CollectionPage'), 'category page lists its articles');
const tgHtml = await (await get('/tags/back-pain')).text();
check(/<meta name="robots" content="noindex/.test(tgHtml) && /href="\/articles\/best-mattress-for-back-pain-uk"/.test(tgHtml), 'tag page is noindex (as live) and lists its articles');
const glHtml = await (await get('/glossary')).text();
check(ldTypes(glHtml).includes('DefinedTermSet') && (glHtml.match(/href="\/glossary\/[a-z0-9-]+"/g) || []).length >= 20, '/glossary lists every term with DefinedTermSet schema');
const gtHtml = await (await get('/glossary/pressure-relief')).text();
check(ldTypes(gtHtml).includes('DefinedTerm') && /Other glossary terms/.test(gtHtml), 'glossary term has DefinedTerm schema and related terms');
check((await get('/glossary/this-term-does-not-exist')).status === 404, 'unknown glossary term returns 404');

// Comparisons hub, comparison articles and the compare tool (real Supabase data)
const cmpHubHtml = await (await get('/comparisons')).text();
check(/<h1[^>]*>Compare and relax\.<\/h1>/.test(cmpHubHtml) && /href="\/comparisons\/compare"/.test(cmpHubHtml) && /href="\/comparisons\/mattress-comparisons"/.test(cmpHubHtml), '/comparisons has the live H1 and both ways to compare');
const cmpListHtml = await (await get('/comparisons/mattress-comparisons')).text();
check(/Brand vs Brand/.test(cmpListHtml) && /Mattress types/.test(cmpListHtml) && (cmpListHtml.match(/href="\/comparisons\/mattress-comparisons\/[a-z0-9-]+"/g) || []).length >= 20, 'comparison list shows the groups and every article');
const cmp = await get('/comparisons/mattress-comparisons/simba-vs-tempur-mattress-review'); const cmpHtml = await cmp.text();
check(cmp.status === 200 && (cmpHtml.match(/<h1[\s>]/g) || []).length === 1 && /<h1[^>]*>Simba vs Tempur Mattress: Why the Simba Hybrid Wins<\/h1>/.test(cmpHtml), 'comparison article has one H1, its title');
check(ldTypes(cmpHtml).includes('Article') && /"about":\[\{"@id":"https:\/\/www\.mattressunboxed\.co\.uk\/mattress\/simba-hybrid-mattress#product"/.test(cmpHtml) && !/FAQPage/.test(cmpHtml), 'comparison article has Article schema about both mattresses, and no FAQPage');
check(/Our winner: the Simba Hybrid/.test(cmpHtml) && /role="tabpanel"/.test(cmpHtml) && /How firm do they feel\?/.test(cmpHtml) && /How they typically feel/.test(cmpHtml) && /which is right for you\?/.test(cmpHtml), 'comparison article has the verdict, prices for both, and the firmness, feel and decision widgets');
check(/href="https:\/\/go\.mattressunboxed\.co\.uk\/r\/[^"]+"[^>]*rel="sponsored noopener"/.test(cmpHtml) && noWebflow(cmpHtml), 'comparison article buy links are go links, and nothing loads from Webflow');
check((await get('/comparisons/mattress-comparisons/this-comparison-does-not-exist')).status === 404, 'unknown comparison returns 404');
const tool = await get('/comparisons/compare?m=simba-hybrid-mattress,tempur-ease-25cm-mattress'); const toolHtml = await tool.text();
check(tool.status === 200 && /<h1[^>]*>Compare mattresses<\/h1>/.test(toolHtml) && /Tempur Ease 25cm Mattress/.test(toolHtml) && (toolHtml.match(/data-pick="/g) || []).length === 3, 'compare tool shows the mattresses in the address and three columns to change');
check(/<link rel="canonical" href="https:\/\/www\.mattressunboxed\.co\.uk\/comparisons\/compare"/.test(toolHtml) && /Prices by size/.test(toolHtml) && /Peace of mind/.test(toolHtml), 'compare tool has its sections, with the canonical on the bare page');
const pickList = await get('/api/compare-list');
check(pickList.status === 200 && ((await pickList.json()).models || []).length >= 100, 'compare picker list loads');

// The visible breadcrumb matches the BreadcrumbList schema on every template
const crumbPages = ['/mattress/simba-hybrid-mattress', '/mattresses/simba-hybrid-mattress-uk-king', '/mattresses', '/brands', '/brands/simba', '/retailers', '/retailers/dreams', '/firmness', '/firmness/medium-firm', '/mattress-type', '/mattress-type/hybrid', '/sleeping-positions', '/sleeping-positions/side-sleeping', '/mattress-sizes', '/mattress-sizes/uk-king',
  '/articles', '/articles/best-mattress-for-back-pain-uk', '/authors', '/authors/richard-plumridge', '/categories', '/categories/buying-guides', '/tags', '/tags/back-pain', '/glossary', '/glossary/pressure-relief',
  '/comparisons', '/comparisons/mattress-comparisons', '/comparisons/mattress-comparisons/simba-vs-tempur-mattress-review', '/comparisons/compare'];
const unescape = (t) => t.replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/<[^>]+>/g, '').trim();
for (const path of crumbPages) {
  const body = await (await get(path)).text();
  const nav = (body.match(/<nav class="crumbs[^"]*"[^>]*>([\s\S]*?)<\/nav>/) || [])[1] || '';
  const visible = [...nav.matchAll(/<(?:a|span)[^>]*(?:href="[^"]*"|aria-current="page")[^>]*>([\s\S]*?)<\/(?:a|span)>/g)].map((m) => unescape(m[1]));
  let schemaNames = [];
  for (const m of body.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      const j = JSON.parse(m[1]);
      const nodes = j['@graph'] || [j];
      const bc = nodes.find((n) => n['@type'] === 'BreadcrumbList');
      if (bc) schemaNames = bc.itemListElement.map((i) => i.name);
    } catch {}
  }
  check(visible.length > 0 && visible.join(' > ') === schemaNames.join(' > '), `${path} breadcrumb matches its schema (${visible.join(' > ')} | ${schemaNames.join(' > ')})`);
}

// Redirects (rules from Supabase; fire only where the page doesn't exist)
const r1 = await get('/glossary/firm?utm_source=test');
check(r1.status === 301 && r1.headers.get('location') === '/firmness/firm?utm_source=test', 'redirect rule fires, keeping the query');
const r2 = await get('/versus-articles/simba-vs-emma');
check(r2.status === 301 && r2.headers.get('location') === '/comparisons/mattress-comparisons/simba-vs-emma', 'exact rule beats the wildcard');
const r3 = await get('/author/jo');
check(r3.status === 301 && r3.headers.get('location') === '/authors/jo', 'wildcard rule fills %1');
const r4 = await get('/style-guide');
check(r4.status === 200, 'an existing page is never redirected');

// Sitemaps, compared with the live Webflow sitemap recorded in data/baseline
const idx = await get('/sitemap.xml');
const idxBody = await idx.text();
check(idx.status === 200 && /<sitemapindex/.test(idxBody), 'sitemap index returns 200');
const files = [...idxBody.matchAll(/<loc>[^<]*\/sitemaps\/([a-z-]+)\.xml<\/loc>/g)].map((m) => m[1]);
check(files.length === 9, `sitemap index lists 9 files (${files.length})`);
const { readFile } = await import('node:fs/promises');
const live = new Set((await readFile(new URL('../data/baseline/sitemap-urls.txt', import.meta.url), 'utf8')).split('\n').filter(Boolean));
const mine = new Set();
for (const f of files) {
  const body = await (await get(`/sitemaps/${f}.xml`)).text();
  for (const m of body.matchAll(/<loc>https:\/\/www\.mattressunboxed\.co\.uk([^<]*)<\/loc>/g)) mine.add(m[1] || '/');
}
const onlyLive = [...live].filter((p) => !mine.has(p));
const onlyNew = [...mine].filter((p) => !live.has(p));
console.log(`     sitemap: ${mine.size} URLs; live has ${live.size}; ${onlyLive.length} only on live, ${onlyNew.length} only new`);
if (onlyLive.length) console.log('     only on live (first 10):', onlyLive.slice(0, 10).join(' '));
if (onlyNew.length) console.log('     only new (first 10):', onlyNew.slice(0, 10).join(' '));
check(onlyLive.length < live.size * 0.02, 'sitemap within 2% of the live one');

if (failures.length) { console.error(`\n${failures.length} failed`); process.exit(1); }
console.log('\nAll passed');
