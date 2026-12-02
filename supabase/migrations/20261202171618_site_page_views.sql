-- MU rebuild, task #131, part 3 of 3: what the website reads, and nothing else.
-- Draft for Steven's review.
-- One view per template, so each page is one query by slug:
--   site_model_v    /mattress/[slug]     model page, with its size tiles, gallery, FAQs and related items
--   site_variant_v  /mattresses/[slug]   size page, with every retailer's price for that size
--   site_stats_v                         "5,000+ live prices, updated ..." in the header and footer
-- The site's key (the publishable key, role anon) gets SELECT on these three views only. It still cannot
-- read any table directly, and every affiliate link comes out wrapped in go.mattressunboxed.co.uk.
-- More site_* views follow as each later template is built (listings, brands, articles and so on).

begin;

-- ---------------------------------------------------------------------------------------------
-- Model page
-- ---------------------------------------------------------------------------------------------

create view public.site_model_v as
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
    where c.status = 'promoted' and m.id in (c.model_1_id, c.model_2_id)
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

comment on view public.site_model_v is 'Everything the /mattress/[slug] page shows, one row per active model. Read by the site.';

-- ---------------------------------------------------------------------------------------------
-- Size page
-- ---------------------------------------------------------------------------------------------

create view public.site_variant_v as
select
  v.id,
  v.slug,
  v.name,
  v.canonical_url,
  v.content_tier,
  v.image_url,
  v.key_benefits,
  v.who_for,
  v.who_not,
  v.updated_at,
  jsonb_build_object('id', m.id, 'slug', m.slug, 'name', m.name, 'short_name', m.short_name,
                     'hero_intro', m.hero_intro, 'hero_highlights', m.hero_highlights,
                     'image_url', m.image_url, 'image_alt', m.image_alt, 'mu_score', m.mu_score,
                     'trial_nights', m.trial_nights, 'guarantee_years', m.guarantee_years) as model,
  jsonb_build_object('name', b.name, 'slug', b.slug, 'logo_url', b.logo_url, 'logo_alt', b.logo_alt) as brand,
  case when mt.id is not null then jsonb_build_object('name', mt.name, 'slug', mt.slug) end as mattress_type,
  case when f.id is not null then jsonb_build_object('name', f.name, 'slug', f.slug, 'order', f.sort_order) end as firmness,
  jsonb_build_object('name', s.name, 'slug', s.slug, 'short_name', coalesce(s.short_name, s.name),
                     'width_cm', sc.width_cm, 'length_cm', sc.length_cm, 'dimensions', sc.dimensions_inches,
                     'who_suits', sc.who_suits, 'min_room', sc.min_room) as size,
  vd.is_available,
  vd.best_price,
  vd.best_price_text,
  vd.best_price_before_sale_text,
  vd.best_price_saving_text,
  vd.best_price_on_sale,
  vd.retailer_count,
  vd.price_band_label,
  vd.buy_url,
  vd.best_retailer_name,
  vd.best_retailer_slug,
  vd.best_retailer_logo_url,
  vd.direct_url,
  vd.direct_price_text,
  vd.last_price_label,
  vd.schema_price,
  vd.schema_high_price,
  vd.schema_offer_count,
  vd.schema_availability,
  mu_ordinal_date((chk.last_checked at time zone 'Europe/London')::date) as prices_checked_label,
  coalesce((
    select jsonb_agg(jsonb_build_object(
             'retailer', r.name,
             'retailer_slug', r.slug,
             'logo_url', r.logo_url,
             'price', p.effective_price,
             'price_text', mu_gbp_short(p.effective_price),
             'before_sale_text', case when p.discounted_price < p.price then mu_gbp_short(p.price) end,
             'saving_text', case when p.discounted_price < p.price then 'Save ' || mu_gbp_short(p.price - p.discounted_price) end,
             'url', mu_go_url(p.affiliate_url),
             'direct', b.slug is not null and r.slug = b.slug,
             'direct_link_only', r.direct_link_only,
             'best', p.id = v.best_price_id)
           order by p.effective_price, p.id)
    from public.prices p
    join public.retailers r on r.id = p.retailer_id
    where p.variant_id = v.id and p.active and p.effective_price is not null and p.affiliate_url is not null
  ), '[]') as prices,
  coalesce((
    select jsonb_agg(jsonb_build_object(
             'slug', o.slug,
             'size', coalesce(os.short_name, os.name),
             'price_text', od.best_price_text,
             'before_sale_text', od.best_price_before_sale_text,
             'on_sale', od.best_price_on_sale,
             'is_available', od.is_available,
             'current', o.id = v.id)
           order by od.hero_order, o.slug)
    from public.mattress_variants o
    join public.mu_variant_display_v od on od.variant_id = o.id
    left join public.sizes os on os.id = o.size_id
    where o.model_id = v.model_id and o.active
  ), '[]') as sizes,
  (
    select coalesce(jsonb_agg(jsonb_build_object('q', q.q, 'a', q.a) order by q.n), '[]')
    from (values (1, v.faq_question_1, v.faq_answer_1), (2, v.faq_question_2, v.faq_answer_2),
                 (3, v.faq_question_3, v.faq_answer_3), (4, v.faq_question_4, v.faq_answer_4),
                 (5, v.faq_question_5, v.faq_answer_5)) as q(n, q, a)
    where q.q is not null and q.a is not null
  ) as faqs,
  coalesce((
    select jsonb_agg(jsonb_build_object(
             'retailer', r.name,
             'retailer_slug', r.slug,
             'label', pp.label,
             'price_text', mu_gbp_short(pp.effective_price),
             'before_sale_text', case when pp.discounted_price < pp.price then mu_gbp_short(pp.price) end,
             'saving_text', 'Save ' || mu_gbp_short(v.best_price - pp.effective_price),
             'url', mu_go_url(pp.affiliate_url))
           order by pp.effective_price, pp.id)
    from public.previous_model_prices pp
    left join public.retailers r on r.id = pp.retailer_id
    where pp.variant_id = v.id and pp.active and coalesce(pp.in_stock, true)
      and pp.effective_price is not null and pp.affiliate_url is not null
      and v.best_price is not null and pp.effective_price < v.best_price
  ), '[]') as previous_models
from public.mattress_variants v
join public.mattress_models m on m.id = v.model_id and m.active
join public.mu_variant_display_v vd on vd.variant_id = v.id
left join public.brands b on b.id = m.brand_id
left join public.mattress_types mt on mt.id = m.mattress_type_id
left join public.firmnesses f on f.id = m.firmness_id
left join public.sizes s on s.id = v.size_id
left join public.size_content sc on sc.size_id = v.size_id
left join lateral (
  select max(p.last_seen_at) as last_checked from public.prices p where p.variant_id = v.id and p.active
) chk on true
where v.active;

comment on view public.site_variant_v is 'Everything the /mattresses/[slug] page shows, one row per active size. Read by the site.';

-- ---------------------------------------------------------------------------------------------
-- Header and footer line
-- ---------------------------------------------------------------------------------------------

create view public.site_stats_v as
select
  to_char(floor(count(*) / 1000.0) * 1000, 'FM999,999') || '+' as price_count_text,
  count(*) as price_count,
  max(p.last_seen_at) as prices_updated_at
from public.prices p
join public.mattress_variants v on v.id = p.variant_id and v.active and v.is_available
join public.mattress_models m on m.id = v.model_id and m.active
where p.active and p.effective_price is not null;

comment on view public.site_stats_v is 'Live price count, floored to the thousand ("5,000+"), and when prices were last checked.';

-- ---------------------------------------------------------------------------------------------
-- Grants: the site's key reads these three views and nothing else new.
-- ---------------------------------------------------------------------------------------------

revoke all on table public.site_model_v, public.site_variant_v, public.site_stats_v from anon, authenticated;
grant select on table public.site_model_v, public.site_variant_v, public.site_stats_v to anon;

commit;
