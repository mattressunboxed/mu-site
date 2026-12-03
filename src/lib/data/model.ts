// The model page's data: one row of site_model_v.
import { readView } from '../supabase';
import type { PriceRow, PreviousModel, SimilarCard } from './variant';

export interface ModelSize {
  slug: string;
  size: string;
  dimensions: string | null;
  price_text: string | null;
  before_sale_text: string | null;
  on_sale: boolean | null;
  is_available: boolean;
}

export interface PriceSize {
  slug: string;
  size: string;
  size_name: string;
  width_cm: number | null;
  length_cm: number | null;
  best: boolean;
  prices: PriceRow[];
}

export interface ComparisonLink {
  slug: string;
  title: string;
  image_1: string | null;
  image_2: string | null;
  logo_1: string | null;
  logo_2: string | null;
}

export interface Model {
  id: string;
  slug: string;
  name: string;
  short_name: string | null;
  brand: { name: string | null; slug: string | null; logo_url: string | null; logo_alt: string | null };
  mattress_type: { name: string; slug: string } | null;
  firmness: { name: string; slug: string; order: number | null } | null;
  firmness_text: string | null;
  depth_cm: number | null;
  layers_count: number | null;
  short_summary: string | null;
  hero_intro: string | null;
  hero_highlights: string | null;
  why_choose_summary: string | null;
  best_for: string | null;
  not_right_for: string | null;
  layer_details: string | null;
  assessment_basis: string | null;
  trial_nights: number | null;
  guarantee_years: number | null;
  certifications_display: string | null;
  image_url: string | null;
  image_alt: string | null;
  updated_at: string;
  /** When the page's own copy last changed; never moved by price runs. Shown as "last updated" and used as dateModified. */
  content_updated_at: string | null;
  is_available: boolean;
  from_price: number | null;
  from_price_text: string | null;
  from_price_before_sale_text: string | null;
  from_price_saving_text: string | null;
  on_sale: boolean | null;
  sale_sizes_text: string | null;
  price_range_text: string | null;
  sizes_available_count: number | null;
  prices_checked_label: string | null;
  buy_url: string | null;
  best_retailer_name: string | null;
  best_retailer_slug: string | null;
  best_retailer_logo_url: string | null;
  best_price_size_short_name: string | null;
  best_price_variant_slug: string | null;
  direct_url: string | null;
  direct_price_text: string | null;
  direct_size_short_name: string | null;
  last_price_label: string | null;
  schema_price: string | number | null;
  schema_high_price: string | number | null;
  schema_offer_count: string | number | null;
  schema_availability: string | null;
  gallery: { url: string; url_small: string | null; width: number | null; height: number | null }[];
  sizes: ModelSize[];
  faqs: { q: string; a: string }[];
  sleeping_positions: { name: string; slug: string }[];
  comparisons: ComparisonLink[];
  previous_models: (PreviousModel & { size: string; variant_slug: string })[];
  price_sizes: PriceSize[];
  brand_cards: SimilarCard[];
  similar_cards: SimilarCard[];
}

export async function getModel(slug: string): Promise<Model | null> {
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  const rows = await readView<Model>('site_model_v', `slug=eq.${slug}&limit=1`);
  return rows[0] ?? null;
}
