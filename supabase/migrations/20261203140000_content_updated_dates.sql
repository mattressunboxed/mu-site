-- SEO growth plan: "Stop the 'last updated' date moving with every price change" (Console task 189).
--
-- Model, size, brand and retailer pages showed a "last updated" date (and schema dateModified) that
-- followed the price job, so it moved every day although the copy hadn't changed. Google's guidance
-- for AI Overviews: don't change a page's date unless the content has substantially changed.
--
-- content_updated_at is the date a page's own copy or specification last changed. A trigger moves it
-- only when one of the listed content columns changes, never on price, stock, best-price, cache or
-- export writes. Writing content_updated_at yourself (a deliberate refresh) is kept as written.
--
-- Additive: new nullable columns, triggers that only set the new column, and one extra column at the
-- end of the two Webflow sync views (mu-prices v1.21.0 copies it to the "Content Updated" field).

alter table public.mattress_models   add column if not exists content_updated_at timestamptz;
alter table public.mattress_variants add column if not exists content_updated_at timestamptz;
alter table public.brands            add column if not exists content_updated_at timestamptz;
alter table public.retailers         add column if not exists content_updated_at timestamptz;

comment on column public.mattress_models.content_updated_at is
  'When this page''s copy or specification last changed. Shown as "This page was last updated on" and used as schema dateModified. Moved by trg_models_content_updated only; never by price writes.';
comment on column public.mattress_variants.content_updated_at is
  'When this size page''s copy last changed. Shown as "This page was last updated on" and used as schema dateModified. Moved by trg_variants_content_updated only.';
comment on column public.brands.content_updated_at is 'When this brand page''s copy last changed (schema dateModified).';
comment on column public.retailers.content_updated_at is 'When this retailer page''s copy last changed (schema dateModified).';

-- Backfill ------------------------------------------------------------------------------------------
-- Models: the latest of when the page was created, when its content draft was promoted (Sept), when the
-- new-mattress pipeline put it live, and the 10 Oct site-wide copy pass (Best For, hero highlights,
-- Why Choose rich text) for models that existed then and carry that copy.
with prom as (
  select suggested_model_id as id, max(resolved_at) as d from public.review_queue
  where network = 'content' and reason = 'model_content_draft' and resolved_action = 'promoted' group by 1
), job as (
  select model_id as id, max(updated_at) as d from public.mu_content_jobs where stage = 'live' group by 1
)
update public.mattress_models m
set content_updated_at = greatest(
  m.created_at, prom.d, job.d,
  case when (m.best_for is not null or m.hero_highlights is not null) and m.created_at < timestamptz '2026-10-10 12:00+01'
       then timestamptz '2026-10-10 12:00+01' end)
from public.mattress_models m2
left join prom on prom.id = m2.id
left join job on job.id = m2.id
where m2.id = m.id and m.content_updated_at is null;

-- Sizes: the latest of created, its own content draft promoted (Sept, keyed by size slug), and the
-- pipeline putting its model's sizes live.
with prom as (
  select merchant_product_id as slug, max(resolved_at) as d from public.review_queue
  where network = 'content' and reason = 'variant_content_draft' and resolved_action = 'promoted' group by 1
), job as (
  select model_id as id, max(updated_at) as d from public.mu_content_jobs where stage = 'live' group by 1
)
update public.mattress_variants v
set content_updated_at = greatest(v.created_at, prom.d, job.d)
from public.mattress_variants v2
left join prom on prom.slug = v2.slug
left join job on job.id = v2.model_id
where v2.id = v.id and v.content_updated_at is null;

-- Brands and retailers: the price job never writes their Webflow items, so Webflow's own Updated On
-- (kept in webflow_archive by the 2 Dec export) is when their copy last changed.
update public.brands b set content_updated_at = coalesce(a.last_updated, b.created_at)
from public.brands b2
left join public.webflow_archive a on a.collection_slug = 'brands' and a.item_id = b2.webflow_item_id
where b2.id = b.id and b.content_updated_at is null;

update public.retailers r set content_updated_at = coalesce(a.last_updated, r.created_at)
from public.retailers r2
left join public.webflow_archive a on a.collection_slug = 'retailers' and a.item_id = r2.webflow_item_id
where r2.id = r.id and r.content_updated_at is null;

-- New rows start dated now.
alter table public.mattress_models   alter column content_updated_at set default now();
alter table public.mattress_variants alter column content_updated_at set default now();
alter table public.brands            alter column content_updated_at set default now();
alter table public.retailers         alter column content_updated_at set default now();

-- Triggers --------------------------------------------------------------------------------------------
-- Only these columns count as the page's content. Price, stock, best-price, score, image, cache and
-- Webflow-ID columns are deliberately left out.
create or replace function public.mu_models_content_updated() returns trigger language plpgsql as $$
begin
  if new.content_updated_at is distinct from old.content_updated_at then return new; end if;
  if (new.name, new.short_name, new.short_summary, new.why_choose_summary, new.layer_details, new.not_right_for,
      new.review_consensus, new.assessment_basis, new.hero_highlights, new.best_for, new.hero_intro,
      new.faq_question_1, new.faq_answer_1, new.faq_question_2, new.faq_answer_2, new.faq_question_3, new.faq_answer_3,
      new.faq_question_4, new.faq_answer_4, new.faq_question_5, new.faq_answer_5,
      new.firmness_id, new.firmness_text, new.mattress_type_id, new.depth_cm, new.layers_count,
      new.trial_nights, new.guarantee_years, new.certifications_display, new.construction_ids, new.sleeping_position_ids)
     is distinct from
     (old.name, old.short_name, old.short_summary, old.why_choose_summary, old.layer_details, old.not_right_for,
      old.review_consensus, old.assessment_basis, old.hero_highlights, old.best_for, old.hero_intro,
      old.faq_question_1, old.faq_answer_1, old.faq_question_2, old.faq_answer_2, old.faq_question_3, old.faq_answer_3,
      old.faq_question_4, old.faq_answer_4, old.faq_question_5, old.faq_answer_5,
      old.firmness_id, old.firmness_text, old.mattress_type_id, old.depth_cm, old.layers_count,
      old.trial_nights, old.guarantee_years, old.certifications_display, old.construction_ids, old.sleeping_position_ids)
  then new.content_updated_at := now(); end if;
  return new;
end $$;

create or replace function public.mu_variants_content_updated() returns trigger language plpgsql as $$
begin
  if new.content_updated_at is distinct from old.content_updated_at then return new; end if;
  if (new.name, new.hero_introduction, new.key_benefits, new.who_for, new.who_not,
      new.faq_question_1, new.faq_answer_1, new.faq_question_2, new.faq_answer_2, new.faq_question_3, new.faq_answer_3,
      new.faq_question_4, new.faq_answer_4, new.faq_question_5, new.faq_answer_5,
      new.width_cm, new.length_cm, new.depth_cm)
     is distinct from
     (old.name, old.hero_introduction, old.key_benefits, old.who_for, old.who_not,
      old.faq_question_1, old.faq_answer_1, old.faq_question_2, old.faq_answer_2, old.faq_question_3, old.faq_answer_3,
      old.faq_question_4, old.faq_answer_4, old.faq_question_5, old.faq_answer_5,
      old.width_cm, old.length_cm, old.depth_cm)
  then new.content_updated_at := now(); end if;
  return new;
end $$;

create or replace function public.mu_brands_content_updated() returns trigger language plpgsql as $$
begin
  if new.content_updated_at is distinct from old.content_updated_at then return new; end if;
  if (new.name, new.description, new.meta_description, new.company_info_html, new.company_info_2_html, new.benefits_html,
      new.recommended_products_html, new.discount_heading_html, new.warranty_text, new.trial_text, new.trial_detail,
      new.guarantee_text, new.guarantee_detail, new.delivery_text, new.delivery_detail, new.payment_text, new.payment_detail,
      new.environment_text, new.environment_detail, new.certifications_text, new.certifications_detail, new.faqs)
     is distinct from
     (old.name, old.description, old.meta_description, old.company_info_html, old.company_info_2_html, old.benefits_html,
      old.recommended_products_html, old.discount_heading_html, old.warranty_text, old.trial_text, old.trial_detail,
      old.guarantee_text, old.guarantee_detail, old.delivery_text, old.delivery_detail, old.payment_text, old.payment_detail,
      old.environment_text, old.environment_detail, old.certifications_text, old.certifications_detail, old.faqs)
  then new.content_updated_at := now(); end if;
  return new;
end $$;

create or replace function public.mu_retailers_content_updated() returns trigger language plpgsql as $$
begin
  if new.content_updated_at is distinct from old.content_updated_at then return new; end if;
  if (new.name, new.about_html, new.meta_description) is distinct from (old.name, old.about_html, old.meta_description)
  then new.content_updated_at := now(); end if;
  return new;
end $$;

drop trigger if exists trg_models_content_updated on public.mattress_models;
create trigger trg_models_content_updated before update on public.mattress_models
  for each row execute function public.mu_models_content_updated();
drop trigger if exists trg_variants_content_updated on public.mattress_variants;
create trigger trg_variants_content_updated before update on public.mattress_variants
  for each row execute function public.mu_variants_content_updated();
drop trigger if exists trg_brands_content_updated on public.brands;
create trigger trg_brands_content_updated before update on public.brands
  for each row execute function public.mu_brands_content_updated();
drop trigger if exists trg_retailers_content_updated on public.retailers;
create trigger trg_retailers_content_updated before update on public.retailers
  for each row execute function public.mu_retailers_content_updated();

-- Views: one extra column at the end of each, so nothing that reads them by name changes. ------------
-- Each definition has exactly one top-level FROM (checked), so the column goes just before it.
do $$
declare
  spec text[][] := array[
    ['site_model_v',         'm.content_updated_at'],
    ['site_variant_v',       'v.content_updated_at'],
    ['site_brand_v',         'b.content_updated_at'],
    ['site_retailer_v',      'r.content_updated_at'],
    ['mu_wf_model_sync_v',   '(select mm.content_updated_at from public.mattress_models mm where mm.webflow_item_id = s.wf_id) as content_updated_at'],
    ['mu_wf_variant_sync_v', '(select vv.content_updated_at from public.mattress_variants vv where vv.webflow_item_id = s.wf_id) as content_updated_at']
  ];
  i int; d text; n int; p int;
begin
  for i in 1 .. array_length(spec, 1) loop
    d := pg_get_viewdef(('public.' || spec[i][1])::regclass);
    if position('content_updated_at' in d) > 0 then continue; end if;
    select count(*) into n from regexp_matches(d, E'\n   FROM ', 'g');
    if n <> 1 then raise exception '% has % top-level FROMs', spec[i][1], n; end if;
    p := position(E'\n   FROM ' in d);
    d := left(d, p - 1) || E',\n    ' || spec[i][2] || substr(d, p);
    d := rtrim(d, E'; \n');
    execute format('create or replace view public.%I as %s', spec[i][1], d);
  end loop;
end $$;
