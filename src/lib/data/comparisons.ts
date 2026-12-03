// Comparison articles: site_comparison_v (one article) and site_comparison_list_v (the list). The two
// mattresses' prices, specs and layers come from site_model_v (getModel).
import { readView } from '../supabase';

export type ComparisonType = 'brand_pair' | 'type_pair' | 'model_pair';
export interface ComparisonPerson { slug: string; name: string; credentials: string | null; image_url: string | null; image_alt: string | null }

export interface Comparison {
  slug: string;
  title: string;
  comparison_type: ComparisonType;
  subheading: string | null;
  intro: string | null;
  choose_1: string | null;
  choose_2: string | null;
  construction_verdict: string | null;
  firmness_comparison: string | null;
  factors_intro: string | null;
  prices_intro: string | null;
  final_verdict: string | null;
  decision_helper: string | null;
  faq_subtitle: string | null;
  faqs: { q: string; a: string }[];
  /** 1 or 2, or null when it depends. */
  winner_overall: 1 | 2 | null;
  winner_rationale: string | null;
  webflow_created_at: string | null;
  /** "Page updated on" and dateModified. */
  content_updated_at: string | null;
  model_1_slug: string;
  model_2_slug: string;
  author: ComparisonPerson | null;
  editor: ComparisonPerson | null;
}

export interface ComparisonListItem {
  slug: string;
  title: string;
  comparison_type: ComparisonType;
  webflow_created_at: string | null;
  model_1_name: string;
  model_1_image: string | null;
  brand_1_name: string | null;
  brand_1_logo: string | null;
  model_2_name: string;
  model_2_image: string | null;
  brand_2_name: string | null;
  brand_2_logo: string | null;
}

export const getComparison = async (slug: string) =>
  /^[a-z0-9-]{1,120}$/.test(slug) ? ((await readView<Comparison>('site_comparison_v', `slug=eq.${slug}&limit=1`))[0] ?? null) : null;

/** Every published comparison, newest first. */
export const getComparisons = () =>
  readView<ComparisonListItem>('site_comparison_list_v', 'select=*&order=webflow_created_at.desc.nullslast,slug');

/** The groups on /comparisons/mattress-comparisons, in the live order and with the live headings. */
export const COMPARISON_GROUPS: { type: ComparisonType; title: string; id: string }[] = [
  { type: 'brand_pair', title: 'Brand vs Brand', id: 'brands' },
  { type: 'type_pair', title: 'Mattress types', id: 'types' },
  { type: 'model_pair', title: 'Other', id: 'other' },
];
