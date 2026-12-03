-- Brand, retailer, firmness, type, sleeping position and size pages and their hubs
-- (task "Listings: /mattresses, then brand, retailer, firmness, type, position and size pages and hubs").
-- One read-only view per kind of page, holding what the page shows around its listing. The listing
-- itself comes from rpc mu_scope_grid, the same pre-built data the live templates use.
-- Only items with a Webflow page today are listed (webflow_item_id set), so the new site has exactly
-- the live site's pages. Read only by the new site; nothing the live site uses changes.

create or replace view public.site_brand_v as
select
  b.slug,
  b.name,
  b.logo_url,
  b.logo_alt,
  b.meta_title,
  b.meta_description,
  b.company_info_html,
  b.guarantee_text,
  b.trial_text,
  b.delivery_text,
  coalesce(b.faqs, '[]') as faqs,
  b.updated_at,
  (select count(*) from public.mattress_models m where m.brand_id = b.id and m.active and m.is_available)::int as model_count,
  coalesce((
    select jsonb_agg(jsonb_build_object('slug', sb.slug, 'name', sb.name, 'logo_url', sb.logo_url) order by array_position(b.similar_brand_ids, sb.id))
    from public.brands sb where sb.id = any (b.similar_brand_ids) and sb.webflow_item_id is not null
  ), '[]') as similar_brands,
  coalesce((
    select jsonb_agg(jsonb_build_object(
             'slug', c.slug, 'title', c.title,
             'image_1', coalesce(m1.image_url, b1.logo_url), 'image_2', coalesce(m2.image_url, b2.logo_url),
             'logo_1', b1.logo_url, 'logo_2', b2.logo_url) order by c.webflow_created_at desc nulls last, c.title)
    from public.mattress_comparisons c
    left join public.mattress_models m1 on m1.id = c.model_1_id
    left join public.mattress_models m2 on m2.id = c.model_2_id
    left join public.brands b1 on b1.id = coalesce(c.brand_1_id, m1.brand_id)
    left join public.brands b2 on b2.id = coalesce(c.brand_2_id, m2.brand_id)
    where c.publish_status = 'published' and b.id in (c.brand_1_id, c.brand_2_id)
  ), '[]') as comparisons,
  coalesce((
    select jsonb_agg(jsonb_build_object('slug', a.slug, 'title', coalesce(a.thumbnail_heading, a.title),
                                        'image_url', a.main_image_url, 'image_alt', a.main_image_alt)
                     order by a.published_at desc nulls last)
    from public.article_brands ab join public.articles a on a.id = ab.article_id
    where ab.brand_id = b.id and a.status = 'published'
  ), '[]') as articles,
  coalesce((
    select jsonb_agg(jsonb_build_object('slug', m.slug, 'name', m.name) order by m.name)
    from public.mattress_models m where m.brand_id = b.id and m.active
  ), '[]') as models
from public.brands b
where b.webflow_item_id is not null;

create or replace view public.site_retailer_v as
select
  r.slug,
  r.name,
  r.logo_url,
  r.logo_alt,
  r.meta_title,
  r.meta_description,
  r.about_html,
  mu_go_url(coalesce(r.affiliate_link, r.homepage_url)) as visit_url,
  r.updated_at,
  (select count(distinct v.model_id)
     from public.prices p join public.mattress_variants v on v.id = p.variant_id and v.active
     join public.mattress_models m on m.id = v.model_id and m.active
    where p.retailer_id = r.id and p.active and p.effective_price is not null)::int as model_count
from public.retailers r
where r.webflow_item_id is not null;

create or replace view public.site_taxonomy_v as
select 'firmness'::text as kind, f.slug, f.name, f.h1, f.intro_html, f.body_html, f.faq_html, f.meta_title, f.meta_description,
       f.hero_image_url, f.sort_order as display_order, null::text as sleeper_type
from public.firmnesses f where f.webflow_item_id is not null
union all
select 'type', t.slug, t.name, t.h1, t.intro_html, t.body_html, t.faq_html, t.meta_title, t.meta_description,
       t.hero_image_url, t.display_order, null
from public.mattress_types t where t.webflow_item_id is not null
union all
select 'position', p.slug, p.name, p.h1, p.intro_html, p.body_html, p.faq_html, p.meta_title, p.meta_description,
       p.hero_image_url, p.display_order, p.sleeper_type
from public.sleeping_positions p where p.webflow_item_id is not null;

create or replace view public.site_size_page_v as
select
  s.slug,
  s.name,
  coalesce(s.short_name, s.name) as short_name,
  s.sort_order,
  sc.h1,
  sc.intro_html,
  sc.body_html,
  sc.faq_html,
  sc.meta_title,
  sc.meta_description,
  sc.width_cm,
  sc.length_cm,
  sc.dimensions_inches,
  sc.who_suits,
  sc.min_room,
  sc.hero_image_url
from public.sizes s
join public.size_content sc on sc.size_id = s.id
where s.webflow_item_id is not null;

grant select on public.site_brand_v, public.site_retailer_v, public.site_taxonomy_v, public.site_size_page_v to anon;
