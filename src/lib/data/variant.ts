// The size (variant) page's data: one row of site_variant_v.
import { readView } from '../supabase';

export interface PriceRow {
  retailer: string;
  retailer_slug: string;
  logo_url: string | null;
  price: number;
  price_text: string;
  before_sale_text: string | null;
  saving_text: string | null;
  url: string;
  direct: boolean;
  direct_link_only: boolean | null;
  best: boolean;
}

export interface SizeLink {
  slug: string;
  size: string;
  size_name: string;
  dimensions: string | null;
  last_price_label: string | null;
  price_text: string | null;
  before_sale_text: string | null;
  on_sale: boolean | null;
  is_available: boolean;
  current: boolean;
}

export interface PreviousModel {
  retailer: string | null;
  retailer_slug: string | null;
  label: string | null;
  price_text: string;
  before_sale_text: string | null;
  saving_text: string;
  url: string;
}

export interface CardOffer {
  retailer: string;
  price_text: string;
  before_sale_text: string | null;
  direct: boolean;
  best: boolean;
}

export interface SimilarCard {
  slug: string;
  variant_slug: string;
  name: string;
  image_url: string | null;
  image_alt: string | null;
  gallery: string[] | null;
  brand: string | null;
  brand_logo_url: string | null;
  mattress_type: string | null;
  firmness: string | null;
  depth_cm: number | null;
  trial_nights: number | null;
  size: string;
  retailer_count: number | null;
  best_price: number | null;
  on_sale: boolean | null;
  saving_text: string | null;
  direct_price_text: string | null;
  offers: CardOffer[];
}

export interface Variant {
  id: string;
  slug: string;
  name: string;
  canonical_url: string | null;
  content_tier: string | null;
  image_url: string | null;
  key_benefits: string | null;
  who_for: string | null;
  who_not: string | null;
  updated_at: string;
  /** When the page's own copy last changed; never moved by price runs. Shown as "last updated" and used as dateModified. */
  content_updated_at: string | null;
  model: {
    id: string; slug: string; name: string; short_name: string | null; hero_intro: string | null;
    hero_highlights: string | null; image_url: string | null; image_alt: string | null; mu_score: number | null;
    trial_nights: number | null; guarantee_years: number | null;
  };
  brand: { name: string | null; slug: string | null; logo_url: string | null; logo_alt: string | null };
  mattress_type: { name: string; slug: string } | null;
  firmness: { name: string; slug: string; order: number | null } | null;
  size: {
    name: string; slug: string; short_name: string; width_cm: number | null; length_cm: number | null;
    dimensions: string | null; who_suits: string | null; min_room: string | null;
  };
  is_available: boolean;
  best_price: number | null;
  best_price_text: string | null;
  best_price_before_sale_text: string | null;
  best_price_saving_text: string | null;
  best_price_on_sale: boolean | null;
  retailer_count: number | null;
  price_band_label: string | null;
  buy_url: string | null;
  best_retailer_name: string | null;
  best_retailer_slug: string | null;
  best_retailer_logo_url: string | null;
  direct_url: string | null;
  direct_price_text: string | null;
  last_price_label: string | null;
  schema_price: string | null;
  schema_high_price: string | null;
  schema_offer_count: string | null;
  schema_availability: string | null;
  prices_checked_label: string | null;
  prices: PriceRow[];
  sizes: SizeLink[];
  faqs: { q: string; a: string }[];
  previous_models: PreviousModel[];
  model_details: {
    short_summary: string | null; firmness_text: string | null; depth_cm: number | null; layers_count: number | null;
    layer_details: string | null; constructions: string[];
    /** The parent's other copy, so the size page can pick the same automatic links as the parent page. */
    why_choose_summary?: string | null; best_for?: string | null; not_right_for?: string | null;
    faq_answers?: string[]; names?: string[];
    gallery: { url: string; url_small: string | null; width: number | null; height: number | null }[];
  };
  similar: SimilarCard[];
}

export async function getVariant(slug: string): Promise<Variant | null> {
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  const rows = await readView<Variant>('site_variant_v', `slug=eq.${slug}&limit=1`);
  return rows[0] ?? null;
}
