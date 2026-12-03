// The brand, retailer, firmness, type, sleeping position and size pages and their hubs: what each
// page shows around its listing (site_brand_v, site_retailer_v, site_taxonomy_v, site_size_page_v).
import { readView } from '../supabase';
import type { ComparisonLink } from './model';

const SLUG = /^[a-z0-9-]{1,80}$/;

export interface BrandPage {
  slug: string;
  name: string;
  logo_url: string | null;
  logo_alt: string | null;
  meta_title: string | null;
  meta_description: string | null;
  company_info_html: string | null;
  guarantee_text: string | null;
  trial_text: string | null;
  delivery_text: string | null;
  faqs: { q: string; a: string }[];
  updated_at: string | null;
  content_updated_at: string | null;
  model_count: number;
  similar_brands: { slug: string; name: string; logo_url: string | null }[];
  comparisons: ComparisonLink[];
  articles: { slug: string; title: string; image_url: string | null; image_alt: string | null }[];
  models: { slug: string; name: string }[];
}

export interface RetailerPage {
  slug: string;
  name: string;
  logo_url: string | null;
  logo_alt: string | null;
  meta_title: string | null;
  meta_description: string | null;
  about_html: string | null;
  visit_url: string | null;
  updated_at: string | null;
  content_updated_at: string | null;
  model_count: number;
}

export type TaxonomyKind = 'firmness' | 'type' | 'position';
export interface TaxonomyPage {
  kind: TaxonomyKind;
  slug: string;
  name: string;
  h1: string | null;
  intro_html: string | null;
  body_html: string | null;
  faq_html: string | null;
  meta_title: string | null;
  meta_description: string | null;
  hero_image_url: string | null;
  display_order: number | null;
  sleeper_type: string | null;
}

export interface SizePage {
  slug: string;
  name: string;
  short_name: string;
  sort_order: number | null;
  h1: string | null;
  intro_html: string | null;
  body_html: string | null;
  faq_html: string | null;
  meta_title: string | null;
  meta_description: string | null;
  width_cm: number | null;
  length_cm: number | null;
  dimensions_inches: string | null;
  who_suits: string | null;
  min_room: string | null;
}

const one = async <T>(view: string, query: string) => (await readView<T>(view, `${query}&limit=1`))[0] ?? null;

export const getBrand = (slug: string) => (SLUG.test(slug) ? one<BrandPage>('site_brand_v', `slug=eq.${slug}`) : Promise.resolve(null));
export const getBrands = () =>
  readView<Pick<BrandPage, 'slug' | 'name' | 'logo_url' | 'model_count'>>('site_brand_v', 'select=slug,name,logo_url,model_count&order=name');
export const getRetailer = (slug: string) => (SLUG.test(slug) ? one<RetailerPage>('site_retailer_v', `slug=eq.${slug}`) : Promise.resolve(null));
export const getRetailers = () =>
  readView<Pick<RetailerPage, 'slug' | 'name' | 'logo_url' | 'model_count'>>('site_retailer_v', 'select=slug,name,logo_url,model_count&order=name');
export const getTaxonomy = (kind: TaxonomyKind, slug: string) =>
  SLUG.test(slug) ? one<TaxonomyPage>('site_taxonomy_v', `kind=eq.${kind}&slug=eq.${slug}`) : Promise.resolve(null);
export const getTaxonomies = (kind: TaxonomyKind) =>
  readView<Pick<TaxonomyPage, 'slug' | 'name' | 'h1' | 'display_order' | 'sleeper_type'>>(
    'site_taxonomy_v',
    `kind=eq.${kind}&select=slug,name,h1,display_order,sleeper_type&order=display_order.asc.nullslast,name`,
  );
export const getSizePage = (slug: string) => (SLUG.test(slug) ? one<SizePage>('site_size_page_v', `slug=eq.${slug}`) : Promise.resolve(null));
export const getSizePages = () =>
  readView<Pick<SizePage, 'slug' | 'name' | 'short_name' | 'width_cm' | 'length_cm' | 'dimensions_inches' | 'sort_order'>>(
    'site_size_page_v',
    'select=slug,name,short_name,width_cm,length_cm,dimensions_inches,sort_order&order=sort_order',
  );
