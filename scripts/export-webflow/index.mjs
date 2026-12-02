// Webflow export (task #132). Re-runnable: run it during the build and once more after the content freeze.
//
// 1. Archive: every item of every collection, raw, into webflow_archive. The published version where
//    one exists (what the live site shows), otherwise the draft.
// 2. Map: the Webflow-only fields into the tables and columns added in #131. It only ever writes those:
//    new tables, and the new columns on brands, retailers, taxonomies, size_content, mattress_models and
//    mattress_comparisons. Nothing the live site, price job or Workers read is touched.
// 3. Report: counts, items with unpublished edits, and model/size pages that differ between Webflow and
//    Supabase, written to the job summary.
//
// Env: WEBFLOW_TOKEN (CMS read), SUPABASE_URL, SUPABASE_SECRET_KEY. DRY_RUN=1 reads and reports only.

import { appendFileSync } from 'node:fs';

const SITE_ID = '5db6a804da948231bbeee2c6';
const WF = 'https://api.webflow.com/v2';
const { WEBFLOW_TOKEN, SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
const DRY = process.env.DRY_RUN === '1';
const STEP = process.env.STEP || 'all'; // all | archive | map

if (!WEBFLOW_TOKEN || !SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  console.error('Missing WEBFLOW_TOKEN, SUPABASE_URL or SUPABASE_SECRET_KEY');
  process.exit(1);
}

const summary = [];
const say = (line = '') => { console.log(line); summary.push(line); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------------------------------------
// Webflow
// ------------------------------------------------------------------------------------------------

async function wf(path) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const res = await fetch(WF + path, { headers: { Authorization: `Bearer ${WEBFLOW_TOKEN}`, accept: 'application/json' } });
    if (res.status === 429 || res.status >= 500) {
      const wait = Number(res.headers.get('retry-after')) * 1000 || 2000 * (attempt + 1);
      await sleep(wait);
      continue;
    }
    if (!res.ok) throw new Error(`Webflow ${path} ${res.status}: ${await res.text()}`);
    return res.json();
  }
  throw new Error(`Webflow ${path}: gave up after retries`);
}

async function allItems(collectionId, live) {
  const out = [];
  for (let offset = 0; ; offset += 100) {
    const page = await wf(`/collections/${collectionId}/items${live ? '/live' : ''}?limit=100&offset=${offset}`);
    out.push(...(page.items || []));
    if (!page.items || page.items.length < 100) break;
  }
  return out;
}

// ------------------------------------------------------------------------------------------------
// Supabase (service role via the secret key; RLS on the new tables lets only this through)
// ------------------------------------------------------------------------------------------------

const sbHeaders = (extra = {}) => ({
  apikey: SUPABASE_SECRET_KEY,
  Authorization: `Bearer ${SUPABASE_SECRET_KEY}`,
  'Content-Type': 'application/json',
  ...extra,
});

async function sb(method, path, body, prefer) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      method,
      headers: sbHeaders(prefer ? { Prefer: prefer } : {}),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status >= 500) { await sleep(1500 * (attempt + 1)); continue; }
    if (!res.ok) throw new Error(`Supabase ${method} ${path} ${res.status}: ${await res.text()}`);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }
  throw new Error(`Supabase ${method} ${path}: gave up after retries`);
}

async function sbAll(path) {
  const out = [];
  for (let offset = 0; ; offset += 1000) {
    const sep = path.includes('?') ? '&' : '?';
    const page = await sb('GET', `${path}${sep}limit=1000&offset=${offset}`);
    out.push(...page);
    if (page.length < 1000) break;
  }
  return out;
}

async function upsert(table, rows, onConflict) {
  if (DRY || !rows.length) return rows.map((r) => ({ ...r, id: r.id || null }));
  const out = [];
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500);
    const res = await sb('POST', `${table}?on_conflict=${onConflict}`, chunk, 'resolution=merge-duplicates,return=representation');
    out.push(...res);
  }
  return out;
}

async function replaceJoin(table, keyColumn, rows) {
  if (DRY) return;
  await sb('DELETE', `${table}?${keyColumn}=not.is.null`);
  for (let i = 0; i < rows.length; i += 500) await sb('POST', table, rows.slice(i, i + 500), 'return=minimal');
}

async function patchById(table, updates) {
  // updates: [{ id, fields }]. Only ever new #131 columns.
  if (DRY) return;
  const queue = [...updates];
  const worker = async () => {
    while (queue.length) {
      const { id, fields } = queue.shift();
      await sb('PATCH', `${table}?id=eq.${id}`, fields, 'return=minimal');
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
}

// ------------------------------------------------------------------------------------------------
// Field helpers
// ------------------------------------------------------------------------------------------------

const text = (v) => {
  if (v == null) return null;
  const s = String(v).replace(/‍/g, '').trim();
  return s === '' ? null : s;
};

// Light clean of Webflow rich text: drop zero-width joiners and paragraphs left empty by them.
// The raw HTML stays in webflow_archive.
const html = (v) => {
  if (v == null) return null;
  const s = String(v).replace(/‍/g, '').replace(/<p>(\s|&nbsp;|<br\s*\/?>)*<\/p>/gi, '').trim();
  return s === '' ? null : s;
};

const img = (v) => (v && typeof v === 'object' ? v.url || null : text(v));
const date = (v) => (v ? String(v) : null);
const bool = (v) => v === true;

function jsonArray(v) {
  const s = text(v);
  if (!s) return [];
  try {
    const a = JSON.parse(s);
    return Array.isArray(a) ? a.map(String) : [];
  } catch {
    return [];
  }
}

const stripTags = (s) => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, '’').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

// FAQs from rich text: each question an H3 (or H2/H4), the answer the paragraphs under it.
function faqsFromHtml(v) {
  const s = html(v);
  if (!s) return [];
  const parts = s.split(/<h[2-4][^>]*>/i).slice(1);
  const out = [];
  for (const part of parts) {
    const [qHtml, rest = ''] = part.split(/<\/h[2-4]>/i);
    const q = stripTags(qHtml);
    const a = stripTags(rest);
    if (q && a) out.push({ q, a });
  }
  return out;
}

function faqsFromPairs(fd, qKey, aKey) {
  const out = [];
  for (let n = 1; n <= 5; n++) {
    const q = text(fd[qKey(n)]);
    const a = text(fd[aKey(n)]);
    if (q && a) out.push({ q, a });
  }
  return out;
}

const isLive = (item) => !item.isDraft && !item.isArchived && !!item.lastPublished;

// ------------------------------------------------------------------------------------------------
// 1. Archive
// ------------------------------------------------------------------------------------------------

async function archive() {
  const { collections } = await wf(`/sites/${SITE_ID}/collections`);
  say(`## Webflow export ${new Date().toISOString()}${DRY ? ' (dry run, nothing written)' : ''}`);
  say('');
  say(`Collections: ${collections.length}`);
  say('');
  say('| Collection | Items | Published | Drafts | Unpublished edits |');
  say('|---|---|---|---|---|');

  const byCollection = {};
  let total = 0;
  for (const c of collections) {
    const staged = await allItems(c.id, false);
    let live = [];
    try { live = await allItems(c.id, true); } catch { live = []; }
    const liveById = new Map(live.map((i) => [i.id, i]));
    const merged = staged.map((s) => {
      const l = liveById.get(s.id);
      return { ...s, fieldData: l ? l.fieldData : s.fieldData, pendingEdits: !!(l && s.lastUpdated && s.lastPublished && s.lastUpdated > s.lastPublished) };
    });
    byCollection[c.slug] = { collection: c, items: merged };
    total += merged.length;
    const pending = merged.filter((i) => i.pendingEdits).length;
    say(`| ${c.displayName} | ${merged.length} | ${merged.filter(isLive).length} | ${merged.filter((i) => i.isDraft).length} | ${pending} |`);

    const rows = merged.map((i) => ({
      collection_slug: c.slug,
      collection_id: c.id,
      item_id: i.id,
      slug: i.fieldData?.slug ?? null,
      name: i.fieldData?.name ?? null,
      is_draft: !!i.isDraft,
      is_archived: !!i.isArchived,
      field_data: i.fieldData || {},
      created_on: i.createdOn || null,
      last_updated: i.lastUpdated || null,
      last_published: i.lastPublished || null,
      exported_at: new Date().toISOString(),
    }));
    if (!DRY) {
      for (let k = 0; k < rows.length; k += 500) {
        await sb('POST', 'webflow_archive?on_conflict=collection_id,item_id', rows.slice(k, k + 500), 'resolution=merge-duplicates,return=minimal');
      }
    }
  }
  say('');
  say(`Archived: ${total} items${DRY ? ' (not written: dry run)' : ''}`);
  return byCollection;
}

// ------------------------------------------------------------------------------------------------
// 2. Map into the #131 tables and columns
// ------------------------------------------------------------------------------------------------

async function map(wfData) {
  const items = (slug) => wfData[slug]?.items || [];
  const say2 = (label, n) => say(`- ${label}: ${n}`);
  say('');
  say('### Mapped into Supabase');

  // Supabase lookups by Webflow item id
  const [brands, retailers, models, firmnesses, types, positions, sizes, comparisons] = await Promise.all([
    sbAll('brands?select=id,slug,webflow_item_id,affiliate_link,logo_url'),
    sbAll('retailers?select=id,slug,webflow_item_id,logo_url'),
    sbAll('mattress_models?select=id,slug,webflow_item_id,active'),
    sbAll('firmnesses?select=id,slug,webflow_item_id'),
    sbAll('mattress_types?select=id,slug,webflow_item_id'),
    sbAll('sleeping_positions?select=id,slug,webflow_item_id'),
    sbAll('sizes?select=id,slug,webflow_item_id'),
    sbAll('mattress_comparisons?select=id,slug,webflow_item_id'),
  ]);
  const idMap = (rows) => {
    const m = new Map();
    for (const r of rows) if (r.webflow_item_id) m.set(r.webflow_item_id, r.id);
    return m;
  };
  const bySlug = (rows) => new Map(rows.map((r) => [r.slug, r.id]));
  const resolve = (wfItem, ids, slugs) => ids.get(wfItem.id) || slugs.get(wfItem.fieldData?.slug) || null;
  const rowById = (rows) => new Map(rows.map((r) => [r.id, r]));
  // Webflow dates the templates show: Updated On drives dateModified and "Article updated on".
  const state = (i) => (i.isArchived ? 'archived' : isLive(i) ? 'published' : 'draft');
  const dates = (i) => ({ webflow_created_at: i.createdOn || null, content_updated_at: i.lastUpdated || null });
  // Live affiliate links are go links (go.mattressunboxed.co.uk/r/<base64url of the real link>).
  const unGo = (u) => {
    const m = /go\.mattressunboxed\.co\.uk\/r\/([A-Za-z0-9_-]+)/.exec(u || '');
    return m ? Buffer.from(m[1], 'base64url').toString('utf8') : (u || null);
  };

  const brandIds = idMap(brands), brandSlugs = bySlug(brands);
  const retailerIds = idMap(retailers), retailerSlugs = bySlug(retailers);
  const modelIds = idMap(models);
  const positionIds = idMap(positions);

  // Authors
  const authorRows = items('authors').map((i) => {
    const f = i.fieldData;
    return {
      slug: f.slug, name: f.name, job_title: text(f['job-title']), credentials: text(f.credentials),
      bio: text(f['bio-new']), schema_bio: text(f['schema-bio']), image_url: img(f['author-image']),
      image_alt: text(f['image-alt-text']), same_as: jsonArray(f['same-as-json']), knows_about: jsonArray(f['knows-about-json']),
      also_writes_for_html: html(f['also-writes-for']), webflow_item_id: i.id, ...dates(i),
    };
  });
  const authors = await upsert('authors', authorRows, 'webflow_item_id');
  const authorIds = new Map(authors.map((a) => [a.webflow_item_id, a.id]));
  say2('Authors', authorRows.length);

  // Categories and tags
  const categories = await upsert('categories', items('categories').map((i) => ({
    slug: i.fieldData.slug, name: i.fieldData.name, intro_html: html(i.fieldData.intro),
    meta_title: text(i.fieldData['seo-title']), meta_description: text(i.fieldData['meta-description']), status: state(i), webflow_item_id: i.id, ...dates(i),
  })), 'webflow_item_id');
  const categoryIds = new Map(categories.map((c) => [c.webflow_item_id, c.id]));
  say2('Categories', categories.length);

  const tags = await upsert('tags', items('tags').map((i) => ({
    slug: i.fieldData.slug, name: i.fieldData.name, intro_html: html(i.fieldData.intro), status: state(i), webflow_item_id: i.id, ...dates(i),
  })), 'webflow_item_id');
  const tagIds = new Map(tags.map((t) => [t.webflow_item_id, t.id]));
  say2('Tags', tags.length);

  // Articles. Note Webflow's slugs are crossed: "seo-description" holds the SEO title, "seo-title" the description.
  const articleItems = items('articles');
  const articles = await upsert('articles', articleItems.map((i) => {
    const f = i.fieldData;
    const faqs = faqsFromHtml(f.faqs);
    return {
      slug: f.slug, title: f.name, thumbnail_heading: text(f['thumbnail-heading']),
      meta_title: text(f['seo-description']), meta_description: text(f['seo-title']),
      main_image_url: img(f['main-image']), main_image_alt: text(f['image-alt-text']),
      intro_html: html(f['opening-sentence-intro']), key_takeaways_html: html(f['key-takeaways']),
      body_html: html(f['article-content']), verdict_html: html(f.verdict), faq_heading_html: html(f['faq-heading-subtitle']),
      faqs: faqs.length ? faqs : faqsFromPairs(f, (n) => `q${n}`, (n) => `answer-${n}`),
      category_id: categoryIds.get(f.category) || null,
      author_id: authorIds.get(f.author) || null,
      editor_id: authorIds.get(f['edited-by']) || null,
      medical_reviewer_id: authorIds.get(f['medically-reviewed-by']) || null,
      published_at: date(f['published-date']), last_reviewed_at: date(f['last-reviewed']),
      highlighted: bool(f['highlighted-article']), health_adjacent: bool(f['health-adjacent']),
      hide_affiliate_disclosure: bool(f['hide-affiliate-disclosure']), show_top_banner: bool(f['show-top-banner']),
      widget_key: text(f['widget-embed-key']),
      status: i.isArchived ? 'archived' : isLive(i) ? 'published' : 'draft',
      webflow_item_id: i.id, ...dates(i),
    };
  }), 'webflow_item_id');
  const articleIds = new Map(articles.map((a) => [a.webflow_item_id, a.id]));
  say2('Articles', `${articles.length} (${articleItems.filter(isLive).length} published)`);

  const joinRows = (key, refKey, ids, col) => articleItems.flatMap((i) =>
    (i.fieldData[refKey] || []).map((ref, n) => ids.get(ref) ? { article_id: articleIds.get(i.id), [col]: ids.get(ref), ...(key === 'related' ? { position: n } : {}) } : null).filter(Boolean));
  if (!DRY) {
    await replaceJoin('article_tags', 'article_id', joinRows('tags', 'article-tags', tagIds, 'tag_id'));
    await replaceJoin('article_related', 'article_id', joinRows('related', 'related-articles-2', articleIds, 'related_id').filter((r) => r.article_id !== r.related_id));
    await replaceJoin('article_models', 'article_id', joinRows('models', 'related-mattresses', modelIds, 'model_id'));
    await replaceJoin('article_brands', 'article_id', joinRows('brands', 'related-brands', brandIds, 'brand_id'));
  }
  say2('Article links (tags, related, mattresses, brands)', ['article-tags', 'related-articles-2', 'related-mattresses', 'related-brands'].map((k) => articleItems.reduce((n, i) => n + (i.fieldData[k]?.length || 0), 0)).join(' / '));

  // Glossary
  const glossaryItems = items('glossary');
  const glossary = await upsert('glossary_terms', glossaryItems.map((i) => ({
    slug: i.fieldData.slug, name: i.fieldData.name, description: text(i.fieldData.description), body_html: html(i.fieldData['new-content']),
    status: i.isArchived ? 'archived' : isLive(i) ? 'published' : 'draft', webflow_item_id: i.id, ...dates(i),
  })), 'webflow_item_id');
  const termIds = new Map(glossary.map((g) => [g.webflow_item_id, g.id]));
  if (!DRY) {
    await replaceJoin('glossary_related', 'term_id', glossaryItems.flatMap((i) => (i.fieldData['related-terms'] || [])
      .map((ref, n) => termIds.get(ref) && ref !== i.id ? { term_id: termIds.get(i.id), related_id: termIds.get(ref), position: n } : null).filter(Boolean)));
  }
  say2('Glossary terms', `${glossary.length} (${glossaryItems.filter(isLive).length} published)`);

  // Policies
  const policies = await upsert('policies', items('policies').map((i) => ({
    slug: i.fieldData.slug, name: i.fieldData.name, content_html: html(i.fieldData.content), content_2_html: html(i.fieldData['content-2']), webflow_item_id: i.id, ...dates(i),
  })), 'webflow_item_id');
  say2('Policies', policies.length);

  // Mattress of the Week
  const motwRows = items('mattress-of-the-week').filter((i) => modelIds.get(i.fieldData.mattress) && i.fieldData['start-date']).map((i) => ({
    model_id: modelIds.get(i.fieldData.mattress), why_we_picked_it: text(i.fieldData['why-we-picked-it']),
    starts_on: String(i.fieldData['start-date']).slice(0, 10), webflow_item_id: i.id,
  }));
  await upsert('mattress_of_the_week', motwRows, 'webflow_item_id');
  say2('Mattress of the Week', motwRows.length);

  // Brands (new columns, plus gaps in existing ones)
  const brandRows = rowById(brands), retailerRows = rowById(retailers);
  const brandUpdates = items('brands').map((i) => {
    const id = resolve(i, brandIds, brandSlugs);
    if (!id) return null;
    const f = i.fieldData;
    return { id, fields: {
      meta_title: text(f['meta-title']), meta_description: text(f['meta-description']), logo_alt: text(f['logo-alt-text']),
      main_image_url: img(f['main-image']), main_image_alt: text(f['main-image-alt-text']),
      company_info_html: html(f['company-info']), company_info_2_html: html(f['company-info-2']),
      benefits_html: html(f['other-benefits-of-buying']), recommended_products_html: html(f['what-else']),
      discount_heading_html: html(f['discount-heading-content']), video_url: f['brand-video']?.url || null,
      trial_text: text(f['trial-period']), trial_detail: text(f['trial-period-content']),
      guarantee_text: text(f.guarantees), guarantee_detail: text(f['warranty-guarantees-content']),
      delivery_text: text(f.delivery), delivery_detail: text(f['shipping-delivery-content']),
      payment_text: text(f['payment-terms']), payment_detail: text(f['payment-terms-content']),
      environment_text: text(f['environmental-sustainability']), environment_detail: text(f['environmental-sustainability-content']),
      certifications_text: text(f.certifications), certifications_detail: text(f['certifications-content']),
      faqs: faqsFromPairs(f, (n) => `q${n}`, (n) => `a${n}`),
      similar_brand_ids: (f['similar-brands'] || []).map((r) => brandIds.get(r)).filter(Boolean),
      // Already in Supabase, but filled from Webflow where Supabase is empty and the live site shows one
      ...(!brandRows.get(id)?.affiliate_link && f['affiliate-link'] ? { affiliate_link: unGo(f['affiliate-link']) } : {}),
      ...(!brandRows.get(id)?.logo_url && img(f.logo) ? { logo_url: img(f.logo) } : {}),
    } };
  }).filter(Boolean);
  await patchById('brands', brandUpdates);
  say2('Brands updated', `${brandUpdates.length} of ${items('brands').length} (rest have no Supabase brand)`);

  // Retailers (new columns only)
  const retailerUpdates = items('retailers').map((i) => {
    const id = resolve(i, retailerIds, retailerSlugs);
    if (!id) return null;
    const f = i.fieldData;
    return { id, fields: {
      meta_title: text(f['meta-title']), meta_description: text(f['meta-description']), logo_alt: text(f['logo-alt-text']),
      logo_colour: text(f['logo-colour']), about_html: html(f['about-retailer']), direct_link_only: bool(f['direct-link']),
      associated_brand_ids: (f['associated-brands'] || []).map((r) => brandIds.get(r)).filter(Boolean),
      ...(!retailerRows.get(id)?.logo_url && img(f.logo) ? { logo_url: img(f.logo) } : {}),
    } };
  }).filter(Boolean);
  await patchById('retailers', retailerUpdates);
  say2('Retailers updated', `${retailerUpdates.length} of ${items('retailers').length}`);

  // Taxonomy pages (new columns only)
  const taxonomy = async (collection, table, rows, extra) => {
    const ids = idMap(rows), slugs = bySlug(rows);
    const ups = items(collection).map((i) => {
      const id = resolve(i, ids, slugs);
      if (!id) return null;
      const f = i.fieldData;
      return { id, fields: {
        h1: text(f['h1-heading']), intro_html: html(f.intro), body_html: html(f['body-content']), faq_html: html(f['faq-content']),
        meta_title: text(f['meta-title']), meta_description: text(f['meta-description']), hero_image_url: img(f['hero-image']),
        ...(extra ? extra(f) : {}),
      } };
    }).filter(Boolean);
    await patchById(table, ups);
    say2(`${table} updated`, `${ups.length} of ${items(collection).length}`);
  };
  await taxonomy('firmness', 'firmnesses', firmnesses);
  await taxonomy('mattress-type', 'mattress_types', types, (f) => ({ display_order: f['display-order'] ?? null }));
  await taxonomy('sleeping-positions', 'sleeping_positions', positions, (f) => ({ display_order: f['display-order'] ?? null, sleeper_type: text(f['sleeper-type']) }));

  // Size pages: only the hero image is Webflow-only (the rest is already in size_content)
  const sizeIds = idMap(sizes), sizeSlugs = bySlug(sizes);
  let sizeHeroes = 0;
  for (const i of items('mattress-sizes')) {
    const sizeId = resolve(i, sizeIds, sizeSlugs);
    const hero = img(i.fieldData['hero-image']);
    if (!sizeId || !hero) continue;
    sizeHeroes++;
    if (!DRY) await sb('PATCH', `size_content?size_id=eq.${sizeId}`, { hero_image_url: hero }, 'return=minimal');
  }
  say2('Size page hero images', sizeHeroes);

  // Models: hero intro and sleeping positions (new columns only)
  const modelUpdates = items('mattress').map((i) => {
    const id = modelIds.get(i.id);
    if (!id) return null;
    const f = i.fieldData;
    return { id, fields: {
      hero_intro: text(f['test-intro']),
      sleeping_position_ids: (f['sleeping-positions'] || []).map((r) => positionIds.get(r)).filter(Boolean),
    } };
  }).filter(Boolean);
  await patchById('mattress_models', modelUpdates);
  say2('Mattress models updated', `${modelUpdates.length} (${modelUpdates.filter((u) => u.fields.hero_intro).length} with a hero intro)`);

  // Comparisons: author, editor and scores (new columns only)
  const cmpIds = idMap(comparisons), cmpSlugs = bySlug(comparisons);
  const cmpUpdates = items('mattress-comparisons').map((i) => {
    const id = resolve(i, cmpIds, cmpSlugs);
    if (!id) return null;
    const f = i.fieldData;
    return { id, fields: {
      author_id: authorIds.get(f.author) || null, editor_id: authorIds.get(f['edited-by']) || null,
      score_1: text(f.score), score_2: text(f['mattress-2-score']), webflow_created_at: i.createdOn || null,
      publish_status: state(i),
    } };
  }).filter(Boolean);
  await patchById('mattress_comparisons', cmpUpdates);
  say2('Comparisons updated', `${cmpUpdates.length} of ${items('mattress-comparisons').length}`);

  // Pages that differ between Webflow and Supabase (for #154)
  say('');
  say('### Webflow and Supabase page differences');
  const variants = await sbAll('mattress_variants?select=slug,webflow_item_id,active,canonical_url&active=is.true');
  const activeModels = new Set(models.filter((m) => m.active).map((m) => m.slug));
  const liveModels = new Set(items('mattress').filter(isLive).map((i) => i.fieldData.slug));
  const liveSizes = new Set(items('mattresses').filter(isLive).map((i) => i.fieldData.slug));
  const sbSizes = new Set(variants.map((v) => v.slug));
  const diff = (a, b) => [...a].filter((x) => !b.has(x)).sort();
  const show = (label, list) => {
    say(`- ${label}: ${list.length}`);
    if (list.length) say(`  ${list.slice(0, 40).join(', ')}${list.length > 40 ? ', ...' : ''}`);
  };
  show('Model pages live on Webflow, not active in Supabase', diff(liveModels, activeModels));
  show('Active models in Supabase, not live on Webflow', diff(activeModels, liveModels));
  show('Size pages live on Webflow, not active in Supabase', diff(liveSizes, sbSizes));
  show('Active sizes in Supabase, not live on Webflow', diff(sbSizes, liveSizes));
}

// ------------------------------------------------------------------------------------------------

try {
  const data = await archive();
  if (STEP !== 'archive') await map(data);
  say('');
  say(DRY ? 'Dry run finished. Nothing was written.' : 'Export finished.');
} catch (err) {
  say('');
  say(`FAILED: ${err.message}`);
  process.exitCode = 1;
} finally {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join('\n') + '\n');
}
