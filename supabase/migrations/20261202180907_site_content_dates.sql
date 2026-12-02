-- Task #131 follow-up: keep the Webflow dates the live templates show.
-- Every live CMS template uses Webflow's own Created On, Updated On or Published On
-- (schema datePublished and dateModified, and the "Article updated on" line).
-- These columns hold them for the content that only lived in Webflow, so the
-- new site can show the same dates. content_updated_at is the date shown as
-- "updated"; after the switch it moves only when the content itself is edited.
-- Additive only: nullable columns, nothing the live site, price job or Workers read.

alter table public.articles
  add column if not exists content_updated_at timestamptz;

alter table public.authors
  add column if not exists webflow_created_at timestamptz,
  add column if not exists content_updated_at timestamptz;

alter table public.categories
  add column if not exists webflow_created_at timestamptz,
  add column if not exists content_updated_at timestamptz;

alter table public.tags
  add column if not exists webflow_created_at timestamptz,
  add column if not exists content_updated_at timestamptz;

alter table public.glossary_terms
  add column if not exists webflow_created_at timestamptz,
  add column if not exists content_updated_at timestamptz;

alter table public.policies
  add column if not exists webflow_created_at timestamptz,
  add column if not exists content_updated_at timestamptz;

-- Comparisons are written in Supabase, so updated_at already tracks edits;
-- only the first-created date is new.
alter table public.mattress_comparisons
  add column if not exists webflow_created_at timestamptz;

comment on column public.articles.content_updated_at is 'Date shown as updated (dateModified). Seeded from Webflow Updated On.';
comment on column public.mattress_comparisons.webflow_created_at is 'Webflow Created On, used as datePublished.';
