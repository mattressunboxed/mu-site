-- Task: Redirect handling from the full table in KV, plus sitemap and robots routes.
-- Every page the sitemap lists, by file, following the rules set for Webflow's sitemap
-- in September: size pages only when they are their own canonical (Tier B left out),
-- brands with live mattresses, retailers with prices on live size pages, and only
-- published comparisons, articles, categories and glossary terms. Tags stay out (noindex).
-- in_sitemap on brands and retailers overrides the rule either way (null = follow it);
-- Bensons for Beds is in Webflow's sitemap with no mattresses of its own, so it is kept in.
-- Additive: two nullable columns and a new view read only by the new site.

alter table public.brands add column if not exists in_sitemap boolean;
alter table public.retailers add column if not exists in_sitemap boolean;
comment on column public.brands.in_sitemap is 'Sitemap override: true always in, false always out, null = in when the brand has live mattresses.';
comment on column public.retailers.in_sitemap is 'Sitemap override: true always in, false always out, null = in when the retailer has prices on live size pages.';
update public.brands set in_sitemap = true where slug = 'bensons-for-beds';

create or replace view public.site_sitemap_v as
select 'size-pages'::text as file, '/mattresses/' || v.slug as path, null::timestamptz as lastmod
from public.mattress_variants v
join public.mattress_models m on m.id = v.model_id and m.active
where v.active and v.canonical_url is null
union all
select 'model-pages', '/mattress/' || m.slug, null
from public.mattress_models m where m.active
union all
select 'brands', '/brands/' || b.slug, null
from public.brands b
where coalesce(b.in_sitemap, exists (select 1 from public.mattress_models m where m.brand_id = b.id and m.active))
union all
select 'retailers', '/retailers/' || r.slug, null
from public.retailers r
where coalesce(r.in_sitemap, exists (
  select 1 from public.prices p
  join public.mattress_variants v on v.id = p.variant_id and v.active
  join public.mattress_models m on m.id = v.model_id and m.active
  where p.retailer_id = r.id))
union all
select 'comparisons', '/comparisons/mattress-comparisons/' || c.slug, c.updated_at
from public.mattress_comparisons c where c.publish_status = 'published'
union all
select 'articles', '/articles/' || a.slug, coalesce(a.content_updated_at, a.published_at)
from public.articles a where a.status = 'published'
union all
select 'taxonomy-pages', '/firmness/' || f.slug, null from public.firmnesses f where f.webflow_item_id is not null
union all
select 'taxonomy-pages', '/mattress-type/' || t.slug, null from public.mattress_types t where t.webflow_item_id is not null
union all
select 'taxonomy-pages', '/sleeping-positions/' || sp.slug, null from public.sleeping_positions sp where sp.webflow_item_id is not null
union all
select 'taxonomy-pages', '/mattress-sizes/' || s.slug, null
from public.sizes s where exists (select 1 from public.size_content sc where sc.size_id = s.id)
union all
select 'taxonomy-pages', '/categories/' || c.slug, c.content_updated_at from public.categories c where c.status = 'published'
union all
select 'glossary', '/glossary/' || g.slug, g.content_updated_at from public.glossary_terms g where g.status = 'published'
union all
select 'main-pages', '/authors/' || au.slug, au.content_updated_at from public.authors au;

comment on view public.site_sitemap_v is 'Every CMS page the sitemap lists, by sitemap file. Static pages are added by the site. Read by the site.';

revoke all on table public.site_sitemap_v from anon, authenticated;
grant select on table public.site_sitemap_v to anon;
