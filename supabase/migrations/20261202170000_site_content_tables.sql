-- MU rebuild, task #131, part 1 of 3: content that only lives in Webflow today gets a home in Supabase.
-- Draft for Steven's review. Nothing here changes or removes existing data:
--   * new tables for articles, authors, categories, tags, glossary, policies, Mattress of the Week,
--     redirects and contact messages;
--   * new, empty columns on existing tables for the Webflow-only fields (meta titles, intros, FAQs...).
-- The export scripts (#132) fill them. Row Level Security is on for every new table with no policies,
-- so only the service role (the Workers and scripts) can read or write them; the site reads through
-- the site_* views in part 3.

begin;

-- ---------------------------------------------------------------------------------------------
-- People and editorial taxonomy
-- ---------------------------------------------------------------------------------------------

create table public.authors (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  job_title text,
  credentials text,
  bio text,
  schema_bio text,
  image_url text,
  image_alt text,
  same_as text[] not null default '{}',
  knows_about text[] not null default '{}',
  also_writes_for_html text,
  webflow_item_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.authors is 'Site authors and editors (from Webflow Authors). Feeds author pages, bylines and Person schema.';

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  intro_html text,
  meta_title text,
  meta_description text,
  webflow_item_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.categories is 'Article categories (from Webflow Categories). Each article has exactly one.';

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  intro_html text,
  webflow_item_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.tags is 'Article tags (from Webflow Tags). Tag pages stay noindex, follow.';

-- ---------------------------------------------------------------------------------------------
-- Articles
-- ---------------------------------------------------------------------------------------------

create table public.articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  thumbnail_heading text,
  meta_title text,
  meta_description text,
  main_image_url text,
  main_image_alt text,
  intro_html text,
  key_takeaways_html text,
  body_html text,
  verdict_html text,
  faq_heading_html text,
  -- [{"q": "...", "a": "..."}] in display order, from the FAQs rich text or the older Q1-Q5 fields.
  faqs jsonb not null default '[]',
  category_id uuid references public.categories (id) on delete set null,
  author_id uuid references public.authors (id) on delete set null,
  editor_id uuid references public.authors (id) on delete set null,
  medical_reviewer_id uuid references public.authors (id) on delete set null,
  -- Editorial dates: published_at from Webflow's Published Date field (never its Published On),
  -- last_reviewed_at from Last Reviewed. updated_at only moves on real edits.
  published_at timestamptz,
  last_reviewed_at timestamptz,
  highlighted boolean not null default false,
  health_adjacent boolean not null default false,
  hide_affiliate_disclosure boolean not null default false,
  show_top_banner boolean not null default false,
  widget_key text,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  webflow_item_id text unique,
  webflow_created_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint articles_faqs_is_array check (jsonb_typeof(faqs) = 'array')
);
comment on table public.articles is 'Editorial articles (from Webflow Articles). Only status = published appears on the site.';
create index articles_category_idx on public.articles (category_id);
create index articles_status_published_idx on public.articles (status, published_at desc);

create table public.article_tags (
  article_id uuid not null references public.articles (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  primary key (article_id, tag_id)
);
create index article_tags_tag_idx on public.article_tags (tag_id);

create table public.article_related (
  article_id uuid not null references public.articles (id) on delete cascade,
  related_id uuid not null references public.articles (id) on delete cascade,
  position smallint not null default 0,
  primary key (article_id, related_id),
  check (article_id <> related_id)
);
comment on table public.article_related is 'The two hand-picked related articles per article.';

create table public.article_models (
  article_id uuid not null references public.articles (id) on delete cascade,
  model_id uuid not null references public.mattress_models (id) on delete cascade,
  primary key (article_id, model_id)
);
comment on table public.article_models is 'Mattresses an article covers. Drives "related articles" on mattress pages.';
create index article_models_model_idx on public.article_models (model_id);

create table public.article_brands (
  article_id uuid not null references public.articles (id) on delete cascade,
  brand_id uuid not null references public.brands (id) on delete cascade,
  primary key (article_id, brand_id)
);
comment on table public.article_brands is 'Brands an article covers. Drives "related articles" on brand pages.';
create index article_brands_brand_idx on public.article_brands (brand_id);

-- ---------------------------------------------------------------------------------------------
-- Glossary and policies
-- ---------------------------------------------------------------------------------------------

create table public.glossary_terms (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  body_html text,
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  webflow_item_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.glossary_terms is 'Glossary terms (from Webflow Glossaries, the 26 kept after the September cull).';

create table public.glossary_related (
  term_id uuid not null references public.glossary_terms (id) on delete cascade,
  related_id uuid not null references public.glossary_terms (id) on delete cascade,
  position smallint not null default 0,
  primary key (term_id, related_id),
  check (term_id <> related_id)
);

create table public.policies (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  content_html text,
  content_2_html text,
  webflow_item_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.policies is 'Policy text used on the trust and legal pages (from Webflow Policies).';

-- ---------------------------------------------------------------------------------------------
-- Homepage: Mattress of the Week (editorial only, never paid)
-- ---------------------------------------------------------------------------------------------

create table public.mattress_of_the_week (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references public.mattress_models (id) on delete restrict,
  why_we_picked_it text,
  starts_on date not null unique,
  webflow_item_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.mattress_of_the_week is 'One row per week. The homepage shows the newest row whose starts_on has arrived.';

-- ---------------------------------------------------------------------------------------------
-- Redirects (loaded from the live v3.11 table, copied into KV by mu-site on every change)
-- ---------------------------------------------------------------------------------------------

create table public.redirects (
  id bigint generated always as identity primary key,
  -- Exact path such as /reviews/mattress-reviews/emma, or a pattern such as /discounts/(.*)
  source text not null unique,
  target text not null,
  status smallint not null default 301 check (status in (301, 302, 308, 410)),
  is_pattern boolean not null default false,
  active boolean not null default true,
  note text,
  hits bigint not null default 0,
  last_hit_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (source like '/%')
);
comment on table public.redirects is 'Site redirects. Exact sources match first, then patterns in id order. Hit counts are written back daily.';

-- ---------------------------------------------------------------------------------------------
-- Contact form (replaces the Webflow form; read in the Console)
-- ---------------------------------------------------------------------------------------------

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text,
  email text not null,
  subject text,
  message text not null,
  page_path text,
  handled_at timestamptz,
  handled_by text,
  created_at timestamptz not null default now(),
  check (char_length(message) <= 5000)
);
comment on table public.contact_messages is 'Messages from the contact form. Service role only.';

-- ---------------------------------------------------------------------------------------------
-- Safety net: a raw copy of every Webflow item in every collection (all 31, including the nine
-- retiring ones), every field exactly as Webflow holds it, plus form submissions. Nothing the
-- export maps into the tables above can be lost, because the original stays here.
-- ---------------------------------------------------------------------------------------------

create table public.webflow_archive (
  collection_slug text not null,
  collection_id text not null,
  item_id text not null,
  slug text,
  name text,
  is_draft boolean,
  is_archived boolean,
  field_data jsonb not null,
  created_on timestamptz,
  last_updated timestamptz,
  last_published timestamptz,
  exported_at timestamptz not null default now(),
  primary key (collection_id, item_id)
);
comment on table public.webflow_archive is 'Every Webflow CMS item, raw, as exported before the switch. Read-only reference; never read by the site.';

create table public.webflow_form_submissions (
  id text primary key,
  form_name text,
  page text,
  data jsonb not null,
  submitted_at timestamptz,
  exported_at timestamptz not null default now()
);
comment on table public.webflow_form_submissions is 'Every Webflow form submission (contact form, newsletter sign-ups), exported before the switch.';

-- ---------------------------------------------------------------------------------------------
-- Webflow-only fields on existing tables (all new columns start empty)
-- ---------------------------------------------------------------------------------------------

alter table public.brands
  add column meta_title text,
  add column meta_description text,
  add column logo_alt text,
  add column main_image_url text,
  add column main_image_alt text,
  add column company_info_html text,
  add column company_info_2_html text,
  add column benefits_html text,
  add column recommended_products_html text,
  add column discount_heading_html text,
  add column video_url text,
  add column trial_text text,
  add column trial_detail text,
  add column guarantee_text text,
  add column guarantee_detail text,
  add column delivery_text text,
  add column delivery_detail text,
  add column payment_text text,
  add column payment_detail text,
  add column environment_text text,
  add column environment_detail text,
  add column certifications_text text,
  add column certifications_detail text,
  add column faqs jsonb not null default '[]',
  add column similar_brand_ids uuid[] not null default '{}';

alter table public.retailers
  add column meta_title text,
  add column meta_description text,
  add column logo_alt text,
  add column logo_colour text,
  add column about_html text,
  add column direct_link_only boolean not null default false,
  add column associated_brand_ids uuid[] not null default '{}';
comment on column public.retailers.direct_link_only is 'On for retailers whose links earn no commission (e.g. Ikea): hides the affiliate disclosure.';

alter table public.firmnesses
  add column h1 text,
  add column intro_html text,
  add column body_html text,
  add column faq_html text,
  add column meta_title text,
  add column meta_description text,
  add column hero_image_url text;

alter table public.mattress_types
  add column h1 text,
  add column intro_html text,
  add column body_html text,
  add column faq_html text,
  add column meta_title text,
  add column meta_description text,
  add column hero_image_url text,
  add column display_order integer;

alter table public.sleeping_positions
  add column h1 text,
  add column sleeper_type text,
  add column intro_html text,
  add column body_html text,
  add column faq_html text,
  add column meta_title text,
  add column meta_description text,
  add column hero_image_url text,
  add column display_order integer;

alter table public.size_content
  add column hero_image_url text;

alter table public.mattress_models
  add column hero_intro text,
  add column sleeping_position_ids uuid[] not null default '{}';
comment on column public.mattress_models.hero_intro is 'Model page hero intro (Webflow "Hero intro"). Size pages show their parent model''s.';
comment on column public.mattress_models.sleeping_position_ids is 'Positions this mattress suits: from firmness via each position''s suited firmness, minus any its Not Right For text rules out.';

alter table public.mattress_comparisons
  add column author_id uuid references public.authors (id) on delete set null,
  add column editor_id uuid references public.authors (id) on delete set null,
  add column score_1 text,
  add column score_2 text;

-- ---------------------------------------------------------------------------------------------
-- updated_at stamps, RLS and grants for the new tables
-- ---------------------------------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['authors', 'categories', 'tags', 'articles', 'glossary_terms', 'policies',
                           'mattress_of_the_week', 'redirects']
  loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
                   t || '_set_updated_at', t);
  end loop;

  foreach t in array array['authors', 'categories', 'tags', 'articles', 'article_tags', 'article_related',
                           'article_models', 'article_brands', 'glossary_terms', 'glossary_related', 'policies',
                           'mattress_of_the_week', 'redirects', 'contact_messages', 'webflow_archive',
                           'webflow_form_submissions']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;

commit;
