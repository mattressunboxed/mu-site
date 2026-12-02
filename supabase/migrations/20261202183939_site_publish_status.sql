-- Task #131 follow-up, found in the 2 Dec parity check of drafts and archived items.
-- Which items are live must follow Webflow at the switch, not the comparison workflow:
--   simba-vs-eve is live on Webflow (legacy copy) but a "shell" in Supabase;
--   simba-vs-hypnos is "promoted" in Supabase but still a draft on Webflow;
--   7 of the 10 categories are drafts or archived on Webflow.
-- So comparisons, categories and tags get a publish status (published / draft / archived),
-- filled by the export from Webflow, and the model page lists only published comparisons.
-- Additive: new nullable columns, and site_model_v (read only by the new site).

alter table public.mattress_comparisons add column if not exists publish_status text
  check (publish_status in ('published', 'draft', 'archived'));
alter table public.categories add column if not exists status text
  check (status in ('published', 'draft', 'archived'));
alter table public.tags add column if not exists status text
  check (status in ('published', 'draft', 'archived'));

comment on column public.mattress_comparisons.publish_status is 'Whether the page is live (published / draft / archived). Set from Webflow by the export until the switch; status stays the writing workflow.';

update public.mattress_comparisons c
set publish_status = case when w.is_archived then 'archived' when w.is_draft then 'draft' else 'published' end
from public.webflow_archive w
where w.item_id = c.webflow_item_id and w.collection_slug = 'mattress-comparisons';
update public.mattress_comparisons set publish_status = 'draft' where publish_status is null;

update public.categories t
set status = case when w.is_archived then 'archived' when w.is_draft then 'draft' else 'published' end
from public.webflow_archive w where w.item_id = t.webflow_item_id and w.collection_slug = 'categories';
update public.tags t
set status = case when w.is_archived then 'archived' when w.is_draft then 'draft' else 'published' end
from public.webflow_archive w where w.item_id = t.webflow_item_id and w.collection_slug = 'tags';

create or replace view public.site_model_v as
select
  m.id,
  m.slug,
  m.name,
  m.short_name,
  jsonb_build_object('name', b.name, 'slug', b.slug, 'logo_url', b.logo_url, 'logo_alt', b.logo_alt) as brand,
  case when mt.id is not null then jsonb_build_object('name', mt.name, 'slug', mt.slug) end as mattress_type,
  case when f.id is not null then jsonb_build_object('name', f.name, 'slug', f.slug, 'order', f.sort_order) end as firmness,
  m.firmness_text,
  m.depth_cm,
  m.layers_count,
  m.short_summary,
  m.hero_intro,
  m.hero_highlights,
  m.why_choose_summary,
  m.best_for,
  m.not_right_for,
  m.layer_details,
  m.assessment_basis,
  m.mu_score,
  m.comfort_score,
  m.support_score,
  m.cooling_score,
  m.value_score,
  m.trial_nights,
  m.guarantee_years,
  m.certifications_display,
  m.image_url,
  m.image_alt,
  m.updated_at,
  d.is_available,
  d.from_price,
  d.from_price_text,
  d.from_price_before_sale_text,
  d.from_price_saving_text,
  d.on_sale,
  d.sale_sizes_text,
  d.more_sizes_text,
  d.price_range_text,
  d.sizes_available_count,
  d.price_band_label,
  d.prices_checked_label,
  d.buy_url,
  d.best_retailer_name,
  d.best_retailer_slug,
  d.best_retailer_logo_url,
  d.best_price_size_short_name,
  d.best_price_variant_slug,
  d.direct_url,
  d.direct_price_text,
  d.direct_size_short_name,
  d.last_price_label,
  d.schema_price,
  d.schema_high_price,
  d.schema_offer_count,
  d.schema_availability,
  coalesce((
    select jsonb_agg(jsonb_build_object('url', i.url, 'url_small', i.url_small, 'width', i.width, 'height', i.height)
                     order by i.position)
    from public.model_images i where i.model_id = m.id
  ), '[]') as gallery,
  coalesce((
    select jsonb_agg(jsonb_build_object(
             'slug', v.slug,
             'size', coalesce(s.short_name, s.name),
             'dimensions', sc.dimensions_inches,
             'price_text', vd.best_price_text,
             'before_sale_text', vd.best_price_before_sale_text,
             'on_sale', vd.best_price_on_sale,
             'is_available', vd.is_available)
           order by vd.hero_order, v.slug)
    from public.mattress_variants v
    join public.mu_variant_display_v vd on vd.variant_id = v.id
    left join public.sizes s on s.id = v.size_id
    left join public.size_content sc on sc.size_id = v.size_id
    where v.model_id = m.id and v.active
  ), '[]') as sizes,
  (
    select coalesce(jsonb_agg(jsonb_build_object('q', q.q, 'a', q.a) order by q.n), '[]')
    from (values (1, m.faq_question_1, m.faq_answer_1), (2, m.faq_question_2, m.faq_answer_2),
                 (3, m.faq_question_3, m.faq_answer_3), (4, m.faq_question_4, m.faq_answer_4),
                 (5, m.faq_question_5, m.faq_answer_5)) as q(n, q, a)
    where q.q is not null and q.a is not null
  ) as faqs,
  coalesce((
    select jsonb_agg(jsonb_build_object('name', sp.name, 'slug', sp.slug) order by sp.display_order nulls last, sp.name)
    from public.sleeping_positions sp where sp.id = any (m.sleeping_position_ids)
  ), '[]') as sleeping_positions,
  coalesce((
    select jsonb_agg(jsonb_build_object('slug', a.slug, 'title', coalesce(a.thumbnail_heading, a.title),
                                        'image_url', a.main_image_url, 'image_alt', a.main_image_alt)
                     order by a.published_at desc nulls last)
    from public.article_models am join public.articles a on a.id = am.article_id
    where am.model_id = m.id and a.status = 'published'
  ), '[]') as related_articles,
  coalesce((
    select jsonb_agg(jsonb_build_object('slug', c.slug, 'title', c.title) order by c.title)
    from public.mattress_comparisons c
    where c.publish_status = 'published' and m.id in (c.model_1_id, c.model_2_id)
  ), '[]') as comparisons,
  coalesce((
    select jsonb_agg(jsonb_build_object(
             'size', coalesce(s.short_name, s.name),
             'variant_slug', v.slug,
             'retailer', r.name,
             'retailer_slug', r.slug,
             'label', pp.label,
             'price_text', mu_gbp_short(pp.effective_price),
             'before_sale_text', case when pp.discounted_price < pp.price then mu_gbp_short(pp.price) end,
             'saving_text', 'Save ' || mu_gbp_short(v.best_price - pp.effective_price),
             'url', mu_go_url(pp.affiliate_url))
           order by pp.effective_price, pp.id)
    from public.previous_model_prices pp
    join public.mattress_variants v on v.id = pp.variant_id and v.active
    left join public.sizes s on s.id = v.size_id
    left join public.retailers r on r.id = pp.retailer_id
    where v.model_id = m.id and pp.active and coalesce(pp.in_stock, true)
      and pp.effective_price is not null and pp.affiliate_url is not null
      and v.best_price is not null and pp.effective_price < v.best_price
  ), '[]') as previous_models
from public.mattress_models m
join public.mu_model_display_v d on d.model_id = m.id
left join public.brands b on b.id = m.brand_id
left join public.mattress_types mt on mt.id = m.mattress_type_id
left join public.firmnesses f on f.id = m.firmness_id
where m.active;
