-- Model page, follow-up: the same view, read faster (about 400 ms to about 150 ms per page).
-- The listing cards and the price switcher no longer go through mu_variant_display_v, which the
-- planner was working out for every size on the site; they read the same values straight from the
-- size and its best price. Same columns and values as 20261202224807_site_model_page.sql.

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
    select jsonb_agg(jsonb_build_object(
             'slug', c.slug, 'title', c.title,
             'image_1', coalesce(m1.image_url, b1.logo_url), 'image_2', coalesce(m2.image_url, b2.logo_url),
             'logo_1', b1.logo_url, 'logo_2', b2.logo_url) order by c.title)
    from public.mattress_comparisons c
    left join public.mattress_models m1 on m1.id = c.model_1_id
    left join public.mattress_models m2 on m2.id = c.model_2_id
    left join public.brands b1 on b1.id = coalesce(c.brand_1_id, m1.brand_id)
    left join public.brands b2 on b2.id = coalesce(c.brand_2_id, m2.brand_id)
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
  ), '[]') as previous_models,
  coalesce((
    select jsonb_agg(jsonb_build_object(
             'slug', v.slug,
             'size', coalesce(s.short_name, s.name),
             'size_name', s.name,
             'width_cm', sc.width_cm,
             'length_cm', sc.length_cm,
             'best', v.id = m.best_price_variant_id,
             'prices', (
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
               where p.variant_id = v.id and p.active and p.effective_price is not null and p.affiliate_url is not null))
           order by case s.slug when 'uk-single' then 1 when 'uk-small-double' then 2 when 'uk-double' then 3
                                when 'uk-king' then 4 when 'uk-super-king' then 5 else 10 + coalesce(s.sort_order, 90) end, v.slug)
    from public.mattress_variants v
    left join public.sizes s on s.id = v.size_id
    left join public.size_content sc on sc.size_id = v.size_id
    where v.model_id = m.id and v.active
      and exists (select 1 from public.prices p where p.variant_id = v.id and p.active
                  and p.effective_price is not null and p.affiliate_url is not null)
  ), '[]') as price_sizes,
  coalesce((
    select jsonb_agg(card.j order by cand.ord)
    from (
      select om0.best_price_variant_id as vid, row_number() over (order by om0.best_price, om0.slug) as ord
      from public.mattress_models om0
      where om0.brand_id = m.brand_id and om0.id <> m.id and om0.active and om0.is_available
        and om0.best_price_variant_id is not null and om0.best_price is not null
      order by om0.best_price, om0.slug
      limit 4
    ) cand
    cross join lateral (
      select jsonb_build_object(
               'slug', om.slug,
               'variant_slug', ov.slug,
               'name', om.name,
               'image_url', coalesce(om.image_url, ov.image_url),
               'image_alt', om.image_alt,
               'brand', ob.name,
               'brand_logo_url', ob.logo_url,
               'mattress_type', omt.name,
               'firmness', ofi.name,
               'depth_cm', om.depth_cm,
               'trial_nights', om.trial_nights,
               'size', coalesce(s.short_name, s.name),
               'retailer_count', ov.retailer_count,
               'best_price', ov.best_price,
               'on_sale', coalesce(bp.discounted_price < bp.price and bp.effective_price = ov.best_price, false),
               'saving_text', case when bp.discounted_price < bp.price and bp.effective_price = ov.best_price
                                   then 'Save ' || mu_gbp_short(bp.price - bp.discounted_price) end,
               'direct_price_text', (
                 select mu_gbp_short(min(pd.effective_price))
                 from public.prices pd join public.retailers rd on rd.id = pd.retailer_id
                 where pd.variant_id = ov.id and pd.active and pd.effective_price is not null and pd.affiliate_url is not null
                   and coalesce(pd.in_stock, true) and ob.slug is not null and rd.slug = ob.slug
                   and ov.best_price_retailer_id is distinct from rd.id),
               'offers', coalesce((
                 select jsonb_agg(jsonb_build_object(
                          'retailer', r.name,
                          'price_text', mu_gbp_short(p.effective_price),
                          'before_sale_text', case when p.discounted_price < p.price then mu_gbp_short(p.price) end,
                          'direct', ob.slug is not null and r.slug = ob.slug,
                          'best', p.id = ov.best_price_id)
                        order by p.effective_price, p.id)
                 from (select distinct on (p0.retailer_id) p0.* from public.prices p0
                       where p0.variant_id = ov.id and p0.active and p0.effective_price is not null and p0.affiliate_url is not null
                       order by p0.retailer_id, p0.effective_price, p0.id) p
                 join public.retailers r on r.id = p.retailer_id
               ), '[]')) as j
      from public.mattress_variants ov
      join public.mattress_models om on om.id = ov.model_id
      left join public.prices bp on bp.id = ov.best_price_id
      left join public.brands ob on ob.id = om.brand_id
      left join public.mattress_types omt on omt.id = om.mattress_type_id
      left join public.firmnesses ofi on ofi.id = om.firmness_id
      left join public.sizes s on s.id = ov.size_id
      where ov.id = cand.vid
    ) card
  ), '[]') as brand_cards,
  coalesce((
    select jsonb_agg(card.j order by cand.ord)
    from (
      select om0.best_price_variant_id as vid,
             row_number() over (order by (om0.mattress_type_id is not distinct from m.mattress_type_id) desc,
                                         abs(om0.best_price - coalesce(m.best_price, m.from_price)) nulls last, om0.slug) as ord
      from public.mattress_models om0
      where m.price_range_id is not null and om0.price_range_id = m.price_range_id
        and om0.id <> m.id and om0.brand_id is distinct from m.brand_id
        and om0.active and om0.is_available and om0.best_price_variant_id is not null and om0.best_price is not null
      order by (om0.mattress_type_id is not distinct from m.mattress_type_id) desc,
               abs(om0.best_price - coalesce(m.best_price, m.from_price)) nulls last, om0.slug
      limit 4
    ) cand
    cross join lateral (
      select jsonb_build_object(
               'slug', om.slug,
               'variant_slug', ov.slug,
               'name', om.name,
               'image_url', coalesce(om.image_url, ov.image_url),
               'image_alt', om.image_alt,
               'brand', ob.name,
               'brand_logo_url', ob.logo_url,
               'mattress_type', omt.name,
               'firmness', ofi.name,
               'depth_cm', om.depth_cm,
               'trial_nights', om.trial_nights,
               'size', coalesce(s.short_name, s.name),
               'retailer_count', ov.retailer_count,
               'best_price', ov.best_price,
               'on_sale', coalesce(bp.discounted_price < bp.price and bp.effective_price = ov.best_price, false),
               'saving_text', case when bp.discounted_price < bp.price and bp.effective_price = ov.best_price
                                   then 'Save ' || mu_gbp_short(bp.price - bp.discounted_price) end,
               'direct_price_text', (
                 select mu_gbp_short(min(pd.effective_price))
                 from public.prices pd join public.retailers rd on rd.id = pd.retailer_id
                 where pd.variant_id = ov.id and pd.active and pd.effective_price is not null and pd.affiliate_url is not null
                   and coalesce(pd.in_stock, true) and ob.slug is not null and rd.slug = ob.slug
                   and ov.best_price_retailer_id is distinct from rd.id),
               'offers', coalesce((
                 select jsonb_agg(jsonb_build_object(
                          'retailer', r.name,
                          'price_text', mu_gbp_short(p.effective_price),
                          'before_sale_text', case when p.discounted_price < p.price then mu_gbp_short(p.price) end,
                          'direct', ob.slug is not null and r.slug = ob.slug,
                          'best', p.id = ov.best_price_id)
                        order by p.effective_price, p.id)
                 from (select distinct on (p0.retailer_id) p0.* from public.prices p0
                       where p0.variant_id = ov.id and p0.active and p0.effective_price is not null and p0.affiliate_url is not null
                       order by p0.retailer_id, p0.effective_price, p0.id) p
                 join public.retailers r on r.id = p.retailer_id
               ), '[]')) as j
      from public.mattress_variants ov
      join public.mattress_models om on om.id = ov.model_id
      left join public.prices bp on bp.id = ov.best_price_id
      left join public.brands ob on ob.id = om.brand_id
      left join public.mattress_types omt on omt.id = om.mattress_type_id
      left join public.firmnesses ofi on ofi.id = om.firmness_id
      left join public.sizes s on s.id = ov.size_id
      where ov.id = cand.vid
    ) card
  ), '[]') as similar_cards
from public.mattress_models m
join public.mu_model_display_v d on d.model_id = m.id
left join public.brands b on b.id = m.brand_id
left join public.mattress_types mt on mt.id = m.mattress_type_id
left join public.firmnesses f on f.id = m.firmness_id
where m.active;
