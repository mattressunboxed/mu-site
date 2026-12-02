-- MU rebuild, task #131, part 2 of 3: display fields keyed by model and size, not by Webflow item.
-- Draft for Steven's review.
-- These copy the rules the price job uses today in mu_wf_model_sync_v and mu_wf_variant_sync_v
-- (sale and saving text, last price seen, direct links, schema price, offer count, size tile order),
-- so the new site shows exactly what Webflow shows. The differences are:
--   * keyed by id, and they include every active row, with or without a Webflow item;
--   * they also return the retailer's name, slug and logo, and the price as display text.
-- The mu_wf_*_sync_v views are untouched and keep feeding Webflow until the switch.
-- Internal views: no grants to anon. The site reads them through the site_* views in part 3.

begin;

create view public.mu_model_display_v as
select
  m.id as model_id,
  m.from_price,
  case when m.from_price is not null then mu_gbp_short(m.from_price) end as from_price_text,
  mu_go_url(m.affiliate_link) as buy_url,
  r.name as best_retailer_name,
  r.slug as best_retailer_slug,
  r.logo_url as best_retailer_logo_url,
  m.best_price_size_name,
  case when m.best_price_size_name is not null then coalesce(bps.short_name, m.best_price_size_name) end as best_price_size_short_name,
  case when bpv.active then bpv.slug end as best_price_variant_slug,
  m.price_range_text,
  m.sizes_available_count,
  m.is_available,
  band.label as price_band_label,
  mu_ordinal_date((chk.last_checked at time zone 'Europe/London')::date) as prices_checked_label,
  coalesce(sale.any_sale, false) as on_sale,
  case when m.from_price is not null and bp.discounted_price < bp.price and bp.effective_price = m.from_price
       then mu_gbp_short(bp.price) end as from_price_before_sale_text,
  case when m.from_price is not null and bp.discounted_price < bp.price and bp.effective_price = m.from_price
       then 'Save ' || mu_gbp_short(bp.price - bp.discounted_price) end as from_price_saving_text,
  case when sale.sizes > 6 then 'View all ' || sale.sizes || ' sizes' end as more_sizes_text,
  case
    when coalesce(sale.sale_n, 0) < 1 or coalesce(sale.priced, 0) < 2 then null
    when sale.sale_n >= sale.priced then 'All sizes on sale'
    when sale.sale_n = 1 then '1 size on sale'
    else sale.sale_n || ' sizes on sale'
  end as sale_sizes_text,
  mu_go_url(dir.affiliate_url) as direct_url,
  case when dir.effective_price is not null then mu_gbp_short(dir.effective_price) end as direct_price_text,
  dir.size_name as direct_size_short_name,
  coalesce(m.from_price, lastp.price) as schema_price,
  case when m.from_price is not null then greatest(offers.hi, m.from_price) else lastp.price end as schema_high_price,
  case when coalesce(m.from_price, lastp.price) is null then null
       else greatest(coalesce(offers.n, 0), 1) end as schema_offer_count,
  case when m.from_price is not null then 'https://schema.org/InStock'
       when lastp.price is not null then 'https://schema.org/OutOfStock' end as schema_availability,
  case when m.from_price is null and lastp.price is not null
       then 'Last seen from ' || mu_gbp_short(lastp.price) || ' at ' || lastp.retailer || ' on '
            || mu_ordinal_date((lastp.seen at time zone 'Europe/London')::date) end as last_price_label
from public.mattress_models m
left join public.retailers r on r.id = m.best_price_retailer_id
left join public.price_ranges band on band.id = m.price_range_id
left join public.prices bp on bp.id = m.best_price_id
left join public.mattress_variants bpv on bpv.id = bp.variant_id
left join public.sizes bps on bps.id = bpv.size_id
left join public.brands brd on brd.id = m.brand_id
left join lateral (
  select max(p.last_seen_at) as last_checked
  from public.mattress_variants v
  join public.prices p on p.variant_id = v.id and p.active
  where v.model_id = m.id
) chk on true
left join lateral (
  select bool_or(vp.discounted_price < vp.price and vp.effective_price = v.best_price) as any_sale,
         count(*) as sizes,
         count(*) filter (where vp.discounted_price < vp.price and vp.effective_price = v.best_price) as sale_n,
         count(*) filter (where v.best_price is not null) as priced
  from public.mattress_variants v
  left join public.prices vp on vp.id = v.best_price_id
  where v.model_id = m.id and v.active
) sale on true
left join lateral (
  select max(v.price_max) as hi, sum(v.retailer_count) as n
  from public.mattress_variants v
  where v.model_id = m.id and v.active
) offers on true
left join lateral (
  select p.effective_price as price, r2.name as retailer, p.last_seen_at as seen
  from public.mattress_variants v
  join public.prices p on p.variant_id = v.id
  left join public.retailers r2 on r2.id = p.retailer_id
  where m.from_price is null and v.model_id = m.id and p.effective_price is not null
    and p.last_seen_at >= (select max(p3.last_seen_at) - interval '2 days'
                           from public.mattress_variants v3 join public.prices p3 on p3.variant_id = v3.id
                           where v3.model_id = m.id)
  order by p.effective_price, p.id
  limit 1
) lastp on true
left join lateral (
  select p.affiliate_url, p.effective_price, coalesce(s1.short_name, s1.name) as size_name
  from public.mattress_variants v
  join public.prices p on p.variant_id = v.id and p.active and p.effective_price is not null and p.affiliate_url is not null
  join public.retailers rd on rd.id = p.retailer_id
  left join public.sizes s1 on s1.id = v.size_id
  where rd.slug = brd.slug and v.model_id = m.id and v.active and v.is_available and coalesce(p.in_stock, true)
  order by (v.id = bpv.id) is true desc, p.effective_price, p.id
  limit 1
) dir on brd.slug is not null and m.from_price is not null and r.slug is distinct from brd.slug
where m.active;

comment on view public.mu_model_display_v is 'Model page display fields by model id. Same rules as mu_wf_model_sync_v. Internal: read through site_model_v.';

create view public.mu_variant_display_v as
select
  v.id as variant_id,
  v.price_min,
  v.best_price,
  case when v.best_price is not null then mu_gbp_short(v.best_price) end as best_price_text,
  mu_go_url(v.best_price_affiliate_url) as buy_url,
  r.name as best_retailer_name,
  r.slug as best_retailer_slug,
  r.logo_url as best_retailer_logo_url,
  v.on_sale,
  v.retailer_count,
  v.is_available,
  band.label as price_band_label,
  coalesce(v.best_price is not null and bp.discounted_price < bp.price and bp.effective_price = v.best_price, false) as best_price_on_sale,
  case when v.best_price is not null and bp.discounted_price < bp.price and bp.effective_price = v.best_price
       then mu_gbp_short(bp.price) end as best_price_before_sale_text,
  case when v.best_price is not null and bp.discounted_price < bp.price and bp.effective_price = v.best_price
       then 'Save ' || mu_gbp_short(bp.price - bp.discounted_price) end as best_price_saving_text,
  case sz.slug
    when 'uk-single' then 1
    when 'uk-small-double' then 2
    when 'uk-double' then 3
    when 'uk-king' then 4
    when 'uk-super-king' then 5
    else 10 + coalesce(sz.sort_order, 90)
  end as hero_order,
  mu_go_url(dir.affiliate_url) as direct_url,
  case when dir.effective_price is not null then mu_gbp_short(dir.effective_price) end as direct_price_text,
  coalesce(v.price_min, lastp.price) as schema_price,
  case when v.price_min is not null then greatest(v.price_max, v.price_min) else lastp.price end as schema_high_price,
  case when coalesce(v.price_min, lastp.price) is null then null
       when v.price_min is null then 1
       else greatest(coalesce(v.retailer_count, 0), 1) end as schema_offer_count,
  case when v.price_min is not null then 'https://schema.org/InStock'
       when lastp.price is not null then 'https://schema.org/OutOfStock' end as schema_availability,
  case when v.price_min is null and lastp.price is not null
       then 'Last seen for ' || mu_gbp_short(lastp.price) || ' at ' || lastp.retailer || ' on '
            || mu_ordinal_date((lastp.seen at time zone 'Europe/London')::date) end as last_price_label
from public.mattress_variants v
left join public.retailers r on r.id = v.best_price_retailer_id
left join public.mattress_models pm on pm.id = v.model_id
left join public.price_ranges band on band.id = pm.price_range_id
left join public.prices bp on bp.id = v.best_price_id
left join public.sizes sz on sz.id = v.size_id
left join public.brands brd on brd.id = pm.brand_id
left join lateral (
  select p.effective_price as price, r2.name as retailer, p.last_seen_at as seen
  from public.prices p
  left join public.retailers r2 on r2.id = p.retailer_id
  where v.price_min is null and p.variant_id = v.id and p.effective_price is not null
    and p.last_seen_at >= (select max(p3.last_seen_at) - interval '2 days' from public.prices p3 where p3.variant_id = v.id)
  order by p.effective_price, p.id
  limit 1
) lastp on true
left join lateral (
  select p.affiliate_url, p.effective_price
  from public.prices p
  join public.retailers rd on rd.id = p.retailer_id
  where p.variant_id = v.id and p.active and p.effective_price is not null and p.affiliate_url is not null
    and coalesce(p.in_stock, true) and rd.slug = brd.slug
  order by p.effective_price, p.id
  limit 1
) dir on brd.slug is not null and v.best_price is not null and r.slug is distinct from brd.slug
where v.active;

comment on view public.mu_variant_display_v is 'Size page display fields by variant id. Same rules as mu_wf_variant_sync_v. Internal: read through site_variant_v.';

revoke all on table public.mu_model_display_v, public.mu_variant_display_v from anon, authenticated;

commit;
