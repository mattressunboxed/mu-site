// The compare tool (/comparisons/compare): mu_compare_v (full spec and cheapest offer per size) and
// mu_compare_list_v (the picker), the same views the live tool's mu-compare Worker reads.
import { readView } from '../supabase';

export interface CompareOffer { size: string; size_slug: string; sort: number; price: number; was: number | null; retailer: string; url: string }
export interface CompareModel {
  slug: string;
  name: string;
  brand: string | null;
  brand_slug: string | null;
  image_url: string | null;
  image_alt: string | null;
  from_price: string | number | null;
  from_was: string | number | null;
  from_size: string | null;
  from_retailer: string | null;
  from_url: string | null;
  type: string | null;
  firmness: string | null;
  depth_cm: number | null;
  construction: string[] | null;
  layers: string[] | null;
  springs: string | number | null;
  zoned: boolean | null;
  cooling: boolean | null;
  certifications: string[] | null;
  trial: string | null;
  guarantee: string | null;
  sizes: CompareOffer[] | null;
}
export interface ComparePick { slug: string; name: string; brand: string | null; image_url: string | null; from_price: string | number | null }

const SLUG = /^[a-z0-9-]{1,200}$/;
/** The tool opens on these when the address names none (or names ones that have gone), as live. */
export const COMPARE_DEFAULTS = ['simba-hybrid-mattress', 'emma-original-mattress', 'nectar-classic-memory-foam-mattress', 'otty-hybrid-mattress'];

export function parseSlugs(v: string | null | undefined): string[] {
  return [...new Set(String(v ?? '').toLowerCase().split(',').map((s) => s.trim()).filter((s) => SLUG.test(s)))].slice(0, 3);
}

/** Up to three mattresses: those asked for first, topped up from the defaults. */
export async function getCompareModels(wanted: string[]): Promise<CompareModel[]> {
  const all = [...new Set([...wanted, ...COMPARE_DEFAULTS])];
  const rows = await readView<CompareModel>('mu_compare_v', `select=*&slug=in.(${all.join(',')})`, 600);
  const by = new Map(rows.map((r) => [r.slug, r]));
  const keep = wanted.filter((s) => by.has(s));
  const fill = COMPARE_DEFAULTS.filter((s) => by.has(s) && !keep.includes(s)).slice(0, Math.max(0, 3 - keep.length));
  return [...keep, ...fill].slice(0, 3).map((s) => by.get(s)!);
}

export const getComparePicks = () =>
  readView<ComparePick>('mu_compare_list_v', 'select=slug,name,brand,image_url,from_price&order=brand.asc,name.asc,slug.asc&limit=5000', 900);
