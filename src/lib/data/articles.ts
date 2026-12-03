// Articles, authors, categories, tags and glossary terms: published items only (site_article_v,
// site_article_list_v, site_author_v, site_category_v, site_tag_v, site_glossary_v).
import { readView } from '../supabase';

const SLUG = /^[a-z0-9-]{1,120}$/;

export interface AuthorCard {
  slug: string;
  name: string;
  job_title: string | null;
  credentials: string | null;
  image_url: string | null;
  image_alt: string | null;
  same_as: string[];
}

export interface Article {
  slug: string;
  title: string;
  thumbnail_heading: string | null;
  meta_title: string | null;
  meta_description: string | null;
  main_image_url: string | null;
  main_image_alt: string | null;
  intro_html: string | null;
  key_takeaways_html: string | null;
  body_html: string | null;
  verdict_html: string | null;
  faq_heading_html: string | null;
  faqs_html: string | null;
  faqs: { q: string; a: string }[];
  published_at: string | null;
  last_reviewed_at: string | null;
  webflow_created_at: string | null;
  /** Shown as "Article updated on" and used as dateModified. */
  content_updated_at: string | null;
  show_top_banner: boolean;
  hide_affiliate_disclosure: boolean;
  health_adjacent: boolean;
  highlighted: boolean;
  widget_key: string | null;
  category: { slug: string; name: string } | null;
  tags: { slug: string; name: string }[];
  author: AuthorCard | null;
  editor: AuthorCard | null;
  medical_reviewer: AuthorCard | null;
  related: { slug: string; title: string }[];
}

export interface ArticleListItem {
  slug: string;
  title: string;
  main_image_url: string | null;
  main_image_alt: string | null;
  webflow_created_at: string | null;
  content_updated_at: string | null;
  category_slug: string | null;
  author_slug: string | null;
  tag_slugs: string[];
}

export interface Author {
  slug: string;
  name: string;
  job_title: string | null;
  credentials: string | null;
  bio: string | null;
  schema_bio: string | null;
  image_url: string | null;
  image_alt: string | null;
  same_as: string[];
  knows_about: string[];
  also_writes_for_html: string | null;
  webflow_created_at: string | null;
  content_updated_at: string | null;
}

export interface Category {
  slug: string;
  name: string;
  intro_html: string | null;
  meta_title: string | null;
  meta_description: string | null;
  content_updated_at: string | null;
  article_count: number;
}

export interface Tag {
  slug: string;
  name: string;
  intro_html: string | null;
  content_updated_at: string | null;
  article_count: number;
}

export interface GlossaryTerm {
  slug: string;
  name: string;
  description: string | null;
  body_html: string | null;
  webflow_created_at: string | null;
  content_updated_at: string | null;
  related: { slug: string; name: string; description: string | null }[];
}

const one = async <T>(view: string, slug: string) =>
  SLUG.test(slug) ? ((await readView<T>(view, `slug=eq.${slug}&limit=1`))[0] ?? null) : null;

export const getArticle = (slug: string) => one<Article>('site_article_v', slug);
/** Every published article, newest first (as the live lists). */
export const getArticles = () =>
  readView<ArticleListItem>('site_article_list_v', 'select=*&order=webflow_created_at.desc.nullslast,slug');

export const getAuthor = (slug: string) => one<Author>('site_author_v', slug);
export const getAuthors = () => readView<Author>('site_author_v', 'select=*&order=name');

export const getCategory = (slug: string) => one<Category>('site_category_v', slug);
export const getCategories = () => readView<Category>('site_category_v', 'select=*&order=name');

export const getTag = (slug: string) => one<Tag>('site_tag_v', slug);
export const getTags = () => readView<Tag>('site_tag_v', 'select=*&order=name');

export const getGlossaryTerm = (slug: string) => one<GlossaryTerm>('site_glossary_v', slug);
export const getGlossary = () =>
  readView<Pick<GlossaryTerm, 'slug' | 'name' | 'description'>>('site_glossary_v', 'select=slug,name,description&order=name');
