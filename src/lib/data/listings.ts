// Listings (/mattresses, and later the brand, retailer, firmness, type, position and size pages).
//
// Data: rpc mu_models_list, the same pre-built list the live site's listings use (Supabase rebuilds
// it every 10 minutes from mattress_models, editorial picks and prices). One read per edge location
// every 10 minutes, kept in memory between requests, with a 24-hour backup copy in the edge cache
// in case Supabase can't answer.
//
// Filtering, sorting and the cards follow the live listings script (mu-api /widgets/listings.js),
// but run here on the server: the page arrives with its cards, filters and counts already in the
// HTML, and the browser never downloads the whole list.
import { env } from 'cloudflare:workers';
import { SupabaseError } from '../supabase';
import type { SimilarCard } from './variant';

/** [retailer, price, price before sale or null, sold by the brand itself] */
export type OfferRow = [string, number, number | null, boolean | null];
/** [retailer count, lowest price, cheapest rows (up to 3), size page slug or null, the brand's own row or null] */
export type SizeOffer = [number, number, OfferRow[], string | null, OfferRow | null];

export interface ListingModel {
  name: string;
  slug: string;
  short_name: string | null;
  brand: string | null;
  brand_slug: string | null;
  brand_logo_url: string | null;
  image_url: string | null;
  image_alt: string | null;
  gallery: string[] | null;
  sizes: string[];
  size_names: string[];
  size_sort_orders: number[];
  offers: Record<string, SizeOffer> | null;
  on_sale: boolean | null;
  sale_sizes: number | null;
  size_count: number | null;
  strike_price: number | null;
  from_price: number | null;
  firmness: string | null;
  firmness_slug: string | null;
  firmness_text: string | null;
  firmness_sort_order: number | null;
  mattress_type: string | null;
  type_slug: string | null;
  construction: string[] | null;
  construction_slugs: string[] | null;
  depth_cm: number | null;
  trial_nights: number | null;
  retailer_count: number | null;
  editorial_priority?: number | null;
  is_available?: boolean | null;
  /** Scoped lists only (rpc mu_scope_grid) */
  link?: string | null;
  cheapest?: boolean | null;
  price?: number | null;
  role_label?: string | null;
  justification?: string | null;
}

export type Scope = 'brand' | 'retailer' | 'firmness' | 'type' | 'position' | 'size';
export interface ScopeGrid {
  models: ListingModel[];
  picks: ListingModel[];
  scope_name: string | null;
  retailer_total: number | null;
  checked: string | null;
  hide_construction: string[];
}
export interface ListingContext { scope: Scope; value: string; scopeName?: string | null; hideConstruction?: string[] }

// ---------------------------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------------------------

const cfg = env as unknown as { SUPABASE_URL?: string; SUPABASE_READ_KEY?: string };
const FRESH_KEY = 'https://mu-site.internal/supabase/rpc/mu_models_list';
const BACKUP_KEY = 'https://mu-site.internal/supabase/rpc/mu_models_list/backup';
const FRESH_S = 600;
const BACKUP_S = 86400;
const MEMORY_MS = 5 * 60 * 1000;
let memo: { at: number; models: ListingModel[] } | null = null;

export async function getListingModels(waitUntil: (p: Promise<unknown>) => void): Promise<ListingModel[]> {
  const now = Date.now();
  if (memo && now - memo.at < MEMORY_MS) return memo.models;
  const cache = typeof caches !== 'undefined' ? (caches as unknown as { default: Cache }).default : null;
  if (cache) {
    const hit = await cache.match(FRESH_KEY).catch(() => undefined);
    if (hit) {
      memo = { at: now, models: (await hit.json()) as ListingModel[] };
      return memo.models;
    }
  }
  let body: string | null = null;
  if (cfg.SUPABASE_URL && cfg.SUPABASE_READ_KEY) {
    try {
      const res = await fetch(`${cfg.SUPABASE_URL}/rest/v1/rpc/mu_models_list`, {
        method: 'POST',
        headers: { apikey: cfg.SUPABASE_READ_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: '{}',
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) body = await res.text();
    } catch {}
  }
  if (body && body.startsWith('[')) {
    const models = JSON.parse(body) as ListingModel[];
    if (models.length) {
      memo = { at: now, models };
      if (cache) {
        const put = (key: string, ttl: number) =>
          cache.put(key, new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${ttl}` } })).catch(() => {});
        waitUntil(Promise.all([put(FRESH_KEY, FRESH_S), put(BACKUP_KEY, BACKUP_S)]));
      }
      return models;
    }
  }
  if (memo) return memo.models;
  if (cache) {
    const old = await cache.match(BACKUP_KEY).catch(() => undefined);
    if (old) {
      memo = { at: now - MEMORY_MS + 60_000, models: (await old.json()) as ListingModel[] };
      return memo.models;
    }
  }
  throw new SupabaseError('Listings unavailable');
}

const gridMemo = new Map<string, { at: number; grid: ScopeGrid }>();

/** One page's list (rpc mu_scope_grid): its models, editorial picks and counts, cached like the full list. */
export async function getScopeGrid(scope: Scope, value: string, waitUntil: (p: Promise<unknown>) => void): Promise<ScopeGrid> {
  const key = `${scope}/${value}`;
  const now = Date.now();
  const mem = gridMemo.get(key);
  if (mem && now - mem.at < MEMORY_MS) return mem.grid;
  const fresh = `https://mu-site.internal/supabase/rpc/mu_scope_grid/${key}`;
  const backup = `${fresh}/backup`;
  const cache = typeof caches !== 'undefined' ? (caches as unknown as { default: Cache }).default : null;
  const keep = (grid: ScopeGrid) => {
    if (gridMemo.size > 60) gridMemo.delete(gridMemo.keys().next().value!);
    gridMemo.set(key, { at: now, grid });
    return grid;
  };
  const shape = (raw: Partial<ScopeGrid> | null): ScopeGrid => ({
    models: raw?.models ?? [],
    picks: raw?.picks ?? [],
    scope_name: raw?.scope_name ?? null,
    retailer_total: raw?.retailer_total ?? null,
    checked: raw?.checked ?? null,
    hide_construction: raw?.hide_construction ?? [],
  });
  if (cache) {
    const hit = await cache.match(fresh).catch(() => undefined);
    if (hit) return keep(shape(await hit.json()));
  }
  let body: string | null = null;
  if (cfg.SUPABASE_URL && cfg.SUPABASE_READ_KEY) {
    try {
      const res = await fetch(`${cfg.SUPABASE_URL}/rest/v1/rpc/mu_scope_grid`, {
        method: 'POST',
        headers: { apikey: cfg.SUPABASE_READ_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ p_scope: scope, p_value: value }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) body = await res.text();
    } catch {}
  }
  if (body && body.startsWith('{')) {
    if (cache) {
      const put = (k: string, ttl: number) =>
        cache.put(k, new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${ttl}` } })).catch(() => {});
      waitUntil(Promise.all([put(fresh, FRESH_S), put(backup, BACKUP_S)]));
    }
    return keep(shape(JSON.parse(body)));
  }
  if (mem) return mem.grid;
  if (cache) {
    const old = await cache.match(backup).catch(() => undefined);
    if (old) return keep(shape(await old.json()));
  }
  throw new SupabaseError('Listings unavailable');
}

// ---------------------------------------------------------------------------------------------
// Filters in the address: ?brand=a,b&size=uk-king&firmness=…&construction=…&min=&max=&sale=1&direct=1&q=&sort=&page=
// ---------------------------------------------------------------------------------------------

export const FACETS = ['size', 'brand', 'firmness', 'construction'] as const;
export type Facet = (typeof FACETS)[number];
export const FACET_LABELS: Record<Facet, string> = { size: 'Size', brand: 'Brand', firmness: 'Firmness', construction: 'Construction' };
export const COMPARE = [
  ['sale', 'On sale now'],
  ['direct', 'Cheaper than buying direct'],
  ['cheapest', 'Cheapest here'],
] as const;
export type CompareKey = (typeof COMPARE)[number][0];
export const SORTS = [
  ['savings', 'Biggest savings', 'Biggest savings first'],
  ['price-asc', '£ Low', 'Price: low to high'],
  ['price-desc', '£ High', 'Price: high to low'],
] as const;
export type SortKey = 'featured' | (typeof SORTS)[number][0];
export const PAGE_SIZE = 30;
const DEFAULT_SIZES = ['uk-king', 'uk-double', 'uk-super-king', 'uk-single'];
const PRICE_STEP = 25;
const SLUG = /^[a-z0-9-]{1,80}$/;

export interface ListingState {
  sel: Record<Facet, Set<string>>;
  min: number | null;
  max: number | null;
  sale: boolean;
  direct: boolean;
  cheapest: boolean;
  q: string;
  sort: SortKey;
  page: number;
}

export function readState(url: URL): ListingState {
  const sp = url.searchParams;
  const list = (k: string) => new Set((sp.getAll(k).join(',')).split(',').map((s) => s.trim().toLowerCase()).filter((s) => SLUG.test(s)));
  const num = (k: string) => {
    const v = Number(sp.get(k));
    return sp.get(k) && Number.isFinite(v) && v >= 0 ? Math.round(v) : null;
  };
  const sortRaw = sp.get('sort') ?? '';
  const sort = (SORTS.some(([k]) => k === sortRaw) ? sortRaw : 'featured') as SortKey;
  const page = Math.max(1, Math.min(200, Math.floor(Number(sp.get('page')) || 1)));
  return {
    sel: { size: list('size'), brand: list('brand'), firmness: list('firmness'), construction: list('construction') },
    min: num('min'),
    max: num('max'),
    sale: sp.get('sale') === '1',
    direct: sp.get('direct') === '1',
    cheapest: sp.get('cheapest') === '1',
    q: (sp.get('q') ?? '').slice(0, 80).trim(),
    sort,
    page,
  };
}

/** The address for a state, with changes. Keys keep a fixed order so the same view has one address. */
export function stateQuery(st: ListingState, change: Partial<Omit<ListingState, 'sel'>> & { sel?: Partial<Record<Facet, Set<string>>> } = {}): string {
  const s = { ...st, ...change, sel: { ...st.sel, ...(change.sel ?? {}) } };
  const sp = new URLSearchParams();
  for (const f of FACETS) if (s.sel[f].size) sp.set(f, [...s.sel[f]].sort().join(','));
  if (s.min !== null) sp.set('min', String(s.min));
  if (s.max !== null) sp.set('max', String(s.max));
  if (s.sale) sp.set('sale', '1');
  if (s.direct) sp.set('direct', '1');
  if (s.cheapest) sp.set('cheapest', '1');
  if (s.q) sp.set('q', s.q);
  if (s.sort !== 'featured') sp.set('sort', s.sort);
  if (s.page > 1) sp.set('page', String(s.page));
  const q = sp.toString().replace(/%2C/g, ',');
  return q ? `?${q}` : '';
}

export function isFiltered(st: ListingState): boolean {
  return FACETS.some((f) => st.sel[f].size > 0) || st.min !== null || st.max !== null || st.sale || st.direct || st.cheapest || Boolean(st.q);
}

// ---------------------------------------------------------------------------------------------
// The engine (ported from the live listings script)
// ---------------------------------------------------------------------------------------------

export const money = (n: number) => '£' + Math.round(Number(n)).toLocaleString('en-GB');
const pence = (r: OfferRow) => Math.round(Number(r[1]) * 100);
const STOP = new Set(['mattress', 'mattresses', 'the', 'a', 'for', 'with', 'and']);
const norm = (s: unknown) =>
  String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();

export interface FacetOption { slug: string; name: string; count: number; selected: boolean; order: number }
export interface ListingCardData extends SimilarCard {
  href: string;
  cheaper_text: string | null;
  stock_note: string | null;
}
export interface ListingResult {
  total: number;
  all: number;
  page: number;
  pages: number;
  cards: ListingCardData[];
  facets: Record<Facet, FacetOption[]>;
  compare: { key: CompareKey; label: string; count: number; selected: boolean }[];
  forcedSize: string | null;
  price: { lo: number; hi: number; title: string } | null;
  chips: { label: string; href: string }[];
}

const OWN_FACET: Partial<Record<Scope, Facet>> = { brand: 'brand', firmness: 'firmness', size: 'size' };

export function runListing(models: ListingModel[], st: ListingState, basePath: string, ctx?: ListingContext): ListingResult {
  const own = ctx ? OWN_FACET[ctx.scope] : undefined;
  if (own) st.sel[own] = new Set();
  const forced = ctx?.scope === 'size' ? ctx.value : null;
  const retailerPage = ctx?.scope === 'retailer';
  if (!retailerPage) st.cheapest = false;
  const hiddenConstruction = new Set(ctx?.hideConstruction ?? []);
  const compareKeys = COMPARE.filter(([k]) => k !== 'cheapest' || retailerPage);
  const compareOn = (k: CompareKey) => (k === 'sale' ? st.sale : k === 'direct' ? st.direct : st.cheapest);
  const sizeSel = st.sel.size;
  const sizeNames = new Map<string, { name: string; order: number }>();
  for (const m of models) (m.sizes ?? []).forEach((s, i) => { if (!sizeNames.has(s)) sizeNames.set(s, { name: m.size_names?.[i] || s, order: m.size_sort_orders?.[i] ?? 999 }); });

  const sizeName = (s: string) => (s === 'uk-king' ? 'King Size' : String(sizeNames.get(s)?.name ?? s).replace(/^UK /, ''));
  const hasOffer = (m: ListingModel, s: string) => Boolean(m.offers?.[s]?.[2]?.length);
  const shownSize = (m: ListingModel): string | null => {
    if (forced) return forced;
    if (sizeSel.size) {
      let best: { s: string; p: number } | null = null;
      let first: string | null = null;
      for (const s of sizeSel) {
        if ((m.sizes ?? []).includes(s) && first === null) first = s;
        if (!hasOffer(m, s)) continue;
        const p = Number(m.offers![s][2][0][1]);
        if (!best || p < best.p) best = { s, p };
      }
      return best ? best.s : first;
    }
    for (const s of DEFAULT_SIZES) if (hasOffer(m, s)) return s;
    for (const s of [...(m.sizes ?? []), ...Object.keys(m.offers ?? {})]) if (hasOffer(m, s)) return s;
    return null;
  };
  const priceFor = (m: ListingModel) => {
    const s = shownSize(m);
    if (s && hasOffer(m, s)) {
      const o = m.offers![s];
      return { p: Number(o[2][0][1]) as number | null, size: s as string | null, offer: o as SizeOffer | null };
    }
    return { p: null as number | null, size: s, offer: null as SizeOffer | null };
  };
  const priceSize = () => (forced ? forced : sizeSel.size === 1 ? [...sizeSel][0] : sizeSel.size ? null : 'uk-king');
  const filterPrice = (m: ListingModel) => {
    const s = priceSize();
    if (s && !sizeSel.size && !forced) return hasOffer(m, s) ? Number(m.offers![s][2][0][1]) : null;
    return priceFor(m).p;
  };
  const ladder = (m: ListingModel) => {
    const o = priceFor(m).offer;
    const out = { gap: 0, sale: false, save: 0 };
    if (!o) return out;
    const cheapest3 = o[2] ?? [];
    const isDirect = (r: OfferRow) => r[3] === true || (r[3] == null && Boolean(m.brand) && r[0] === m.brand);
    const direct = o[4] || cheapest3.find(isDirect) || null;
    const rows = direct ? [direct, ...cheapest3.filter((r) => !isDirect(r))].slice(0, 3) : cheapest3.slice(0, 3);
    const pool = [...cheapest3];
    if (direct && !cheapest3.some(isDirect)) pool.push(direct);
    const low = pool.length ? Math.min(...pool.map(pence)) : null;
    if (direct && low !== null && m.brand) out.gap = Math.round((pence(direct) - low) / 100);
    const cheapRow = low !== null ? pool.find((r) => pence(r) === low) ?? null : null;
    const cheapWas = cheapRow && cheapRow[2] != null ? Number(cheapRow[2]) : null;
    out.save = Math.max(out.gap, cheapRow && cheapWas !== null && cheapWas > Number(cheapRow[1]) ? Math.round(cheapWas - Number(cheapRow[1])) : 0);
    out.sale = rows.some((r) => r[2] != null && Math.round(Number(r[2])) > Math.round(Number(r[1])));
    return out;
  };
  const meets = (k: CompareKey, info: ReturnType<typeof ladder>, m: ListingModel) => (k === 'direct' ? info.gap >= 5 : k === 'cheapest' ? Boolean(m.cheapest) : info.sale);

  const tokens = norm(st.q).split(' ').filter((t) => t && !STOP.has(t));
  const hay = new Map<ListingModel, string>();
  const hayOf = (m: ListingModel) => {
    let h = hay.get(m);
    if (h == null) {
      h = ' ' + norm([m.name, m.short_name, m.brand, m.mattress_type, m.firmness || m.firmness_text, ...(m.construction ?? [])].join(' ')) + ' ';
      hay.set(m, h);
    }
    return h;
  };
  const values = (m: ListingModel, f: Facet): { slug: string; name: string; order: number }[] => {
    switch (f) {
      case 'brand': return m.brand_slug ? [{ slug: m.brand_slug, name: m.brand ?? m.brand_slug, order: 0 }] : [];
      case 'size': return (m.sizes ?? []).map((s, i) => ({ slug: s, name: m.size_names?.[i] || s, order: m.size_sort_orders?.[i] ?? 999 }));
      case 'firmness': return m.firmness_slug ? [{ slug: m.firmness_slug, name: m.firmness || m.firmness_text || m.firmness_slug, order: m.firmness_sort_order ?? 999 }] : [];
      case 'construction': return (m.construction_slugs ?? []).map((s, i) => ({ slug: s, name: m.construction?.[i] || s, order: 0 })).filter((v) => !hiddenConstruction.has(v.slug));
    }
  };
  const passFacet = (m: ListingModel, f: Facet) => !st.sel[f].size || values(m, f).some((v) => st.sel[f].has(v.slug));
  const passExtras = (m: ListingModel, skip?: CompareKey) => {
    if (tokens.length && !tokens.every((t) => hayOf(m).includes(' ' + t))) return false;
    if (st.min !== null || st.max !== null) {
      const p = filterPrice(m);
      if (p === null || (st.min !== null && p < st.min) || (st.max !== null && p > st.max)) return false;
    }
    const need = compareKeys.filter(([k]) => compareOn(k) && k !== skip);
    if (need.length) {
      const info = ladder(m);
      if (!need.every(([k]) => meets(k, info, m))) return false;
    }
    return true;
  };

  // Price range across every mattress, at the size the filter uses.
  let lo: number | null = null;
  let hi: number | null = null;
  for (const m of models) {
    const p = filterPrice(m);
    if (p === null || !Number.isFinite(p)) continue;
    if (lo === null || p < lo) lo = p;
    if (hi === null || p > hi) hi = p;
  }
  let price: ListingResult['price'] = null;
  if (lo !== null && hi !== null) {
    lo = Math.floor(lo / PRICE_STEP) * PRICE_STEP;
    hi = Math.ceil(hi / PRICE_STEP) * PRICE_STEP;
    if (hi <= lo) hi = lo + PRICE_STEP;
    const ps = priceSize();
    price = { lo, hi, title: ps ? `${sizeName(ps).replace(/ Size$/i, '')} price` : 'Price' };
    if (st.min !== null && st.min <= lo) st.min = null;
    if (st.max !== null && st.max >= hi) st.max = null;
  }

  // Facet options: every value in the list, counted against the other filters.
  const facets = {} as Record<Facet, FacetOption[]>;
  for (const f of FACETS) {
    const all = new Map<string, FacetOption>();
    for (const m of models) for (const v of values(m, f)) if (!all.has(v.slug)) all.set(v.slug, { ...v, count: 0, selected: st.sel[f].has(v.slug) });
    for (const m of models) {
      if (!FACETS.every((g) => g === f || passFacet(m, g)) || !passExtras(m)) continue;
      for (const v of values(m, f)) all.get(v.slug)!.count++;
    }
    facets[f] = [...all.values()].sort((a, b) => (f === 'size' || f === 'firmness' ? a.order - b.order : a.name.localeCompare(b.name)));
    // A page's own facet goes; on scoped pages a facet with one option says nothing, so it goes too.
    if (f === own || (ctx && facets[f].length < 2)) facets[f] = [];
  }
  const compare = compareKeys.map(([key, label]) => {
    let count = 0;
    for (const m of models) if (FACETS.every((g) => passFacet(m, g)) && passExtras(m, key) && meets(key, ladder(m), m)) count++;
    const name = key === 'cheapest' ? `Cheapest at ${ctx?.scopeName ?? 'this retailer'}` : label;
    return { key, label: name, count, selected: compareOn(key) };
  }).filter((c) => c.key !== 'cheapest' || c.count > 0 || c.selected);

  // Filter and sort.
  const matched = models.filter((m) => FACETS.every((f) => passFacet(m, f)) && passExtras(m));
  const sortPrice = (m: ListingModel, missing: number) => priceFor(m).p ?? missing;
  const sorted = [...matched];
  if (st.sort === 'price-asc') sorted.sort((a, b) => sortPrice(a, Infinity) - sortPrice(b, Infinity));
  else if (st.sort === 'price-desc') sorted.sort((a, b) => sortPrice(b, -Infinity) - sortPrice(a, -Infinity));
  else if (st.sort === 'savings') {
    const saves = new Map(sorted.map((m) => [m, ladder(m).save || 0]));
    sorted.sort((a, b) => saves.get(b)! - saves.get(a)! || sortPrice(a, Infinity) - sortPrice(b, Infinity));
  } else {
    sorted.sort((a, b) => {
      const pa = a.editorial_priority ?? Infinity;
      const pb = b.editorial_priority ?? Infinity;
      if (pa !== pb) return pa < pb ? -1 : 1;
      return (b.retailer_count ?? 0) - (a.retailer_count ?? 0) || sortPrice(a, Infinity) - sortPrice(b, Infinity);
    });
  }

  const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const page = Math.min(st.page, pages);
  const cards = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((m) => toCard(m));

  function toCard(m: ListingModel): ListingCardData {
    const pr = priceFor(m);
    const o = pr.offer;
    const cheapest3 = o ? o[2] : [];
    const isDirect = (r: OfferRow) => r[3] === true || (r[3] == null && Boolean(m.brand) && r[0] === m.brand);
    const direct = (o && o[4]) || cheapest3.find(isDirect) || null;
    const rows = direct ? [direct, ...cheapest3.filter((r) => !isDirect(r))].slice(0, 3) : cheapest3.slice(0, 3);
    const total = o ? Number(o[0]) || rows.length : 0;
    const pool = [...cheapest3];
    if (direct && !cheapest3.some(isDirect)) pool.push(direct);
    const low = pool.length ? Math.min(...pool.map(pence)) : null;
    const atLow = pool.filter((r) => pence(r) === low).length;
    const greenAt = total > 1 && atLow === 1 ? rows.map(pence).indexOf(low!) : -1;
    let onSale = false;
    const offers = rows.map((r, i) => {
      let was = r[2] != null ? Number(r[2]) : null;
      if (was !== null && !(Math.round(was) > Math.round(Number(r[1])))) was = null;
      if (was !== null) onSale = true;
      return { retailer: r[0], price_text: money(Number(r[1])), before_sale_text: was !== null ? money(was) : null, direct: r === direct || isDirect(r), best: i === greenAt };
    });
    const gap = direct && low !== null ? Math.round((pence(direct) - low) / 100) : 0;
    const showSave = gap >= 5 && Boolean(m.brand);
    const internal = typeof m.link === 'string' && m.link.startsWith('/') && !m.link.startsWith('//');
    const href = pr.size && sizeSel.size === 1 ? `/mattresses/${(o && o[3]) || `${m.slug}-${pr.size}`}` : internal ? m.link! : `/mattress/${m.slug}`;
    return {
      slug: m.slug,
      variant_slug: '',
      name: m.short_name || m.name,
      image_url: m.image_url,
      image_alt: m.image_alt,
      gallery: m.gallery,
      brand: m.brand,
      brand_logo_url: m.brand_logo_url,
      mattress_type: m.mattress_type ? m.mattress_type.replace(/ Mattress$/i, '') : null,
      firmness: m.firmness || m.firmness_text,
      depth_cm: m.depth_cm,
      trial_nights: m.trial_nights,
      size: pr.size ? sizeName(pr.size) : '',
      retailer_count: total,
      best_price: pr.p,
      on_sale: onSale,
      saving_text: showSave ? `Save ${money(gap)}` : null,
      direct_price_text: null,
      offers,
      href,
      cheaper_text: showSave ? `${money(gap)} cheaper than ${m.brand} direct` : null,
      stock_note: rows.length ? null : pr.size && (sizeSel.size || forced) ? `Out of stock in ${sizeName(pr.size)} right now` : 'Currently out of stock at all retailers',
    };
  }

  // Chips for the active filters, each linking to the page without it.
  const chips: ListingResult['chips'] = [];
  const base = { page: 1 } as const;
  for (const f of FACETS) {
    for (const slug of st.sel[f]) {
      const opt = facets[f].find((o) => o.slug === slug);
      const next = new Set(st.sel[f]);
      next.delete(slug);
      chips.push({ label: opt?.name ?? slug, href: basePath + stateQuery(st, { ...base, sel: { [f]: next } }) });
    }
  }
  if (st.min !== null || st.max !== null) {
    const label = st.min !== null && st.max !== null ? `${money(st.min)} to ${money(st.max)}` : st.max !== null ? `Under ${money(st.max)}` : `From ${money(st.min!)}`;
    chips.push({ label, href: basePath + stateQuery(st, { ...base, min: null, max: null }) });
  }
  if (st.sale) chips.push({ label: 'On sale now', href: basePath + stateQuery(st, { ...base, sale: false }) });
  if (st.direct) chips.push({ label: 'Cheaper than buying direct', href: basePath + stateQuery(st, { ...base, direct: false }) });
  if (st.cheapest) chips.push({ label: `Cheapest at ${ctx?.scopeName ?? 'this retailer'}`, href: basePath + stateQuery(st, { ...base, cheapest: false }) });
  if (st.q) chips.push({ label: `“${st.q}”`, href: basePath + stateQuery(st, { ...base, q: '' }) });

  return { total: sorted.length, all: models.length, page, pages, cards, facets, compare, price, chips, forcedSize: forced };
}
