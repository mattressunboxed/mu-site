-- Task #131 follow-up, found in the 2 Dec parity check.
-- 1,005 live size pages have no image of their own in Supabase; Webflow shows the
-- model's image on them. site_variant_v now does the same: the size's image, else
-- the model's. Only this one column changes; grants are kept by create or replace.

create or replace view public.site_variant_v as
select
  v.id,
  v.slug,
  v.name,
  v.canonical_url,
  v.content_tier,
  coalesce(v.image_url, m.image_url) as image_url,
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

