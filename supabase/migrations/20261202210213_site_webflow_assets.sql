-- Task: Move images to R2 and rewrite image URLs.
-- Every Webflow-hosted file Supabase points at (content columns, article HTML and the raw
-- Webflow archive), for the "Copy Webflow images to R2" Action. Service role only; nothing
-- else reads it.

create or replace view public.site_webflow_assets_v as
with refs as (
  select image_url as url from public.mattress_models
  union all select image_url from public.mattress_variants
  union all select logo_url from public.brands
  union all select main_image_url from public.brands
  union all select logo_url from public.retailers
  union all select main_image_url from public.articles
  union all select image_url from public.authors
  union all select m[1] from public.articles a, regexp_matches(coalesce(a.body_html,'') || ' ' || coalesce(a.intro_html,'') || ' ' || coalesce(a.key_takeaways_html,'') || ' ' || coalesce(a.verdict_html,''), '(https://[a-z0-9.-]+/[^"'' )<>]+)', 'g') m
  union all select m[1] from public.webflow_archive w, regexp_matches(w.field_data::text, '(https://[a-z0-9.-]+/[^"\\ )<>]+)', 'g') m
)
select distinct url
from refs
where url ~ '^https://(cdn\.prod\.website-files\.com|uploads-ssl\.webflow\.com|assets\.website-files\.com|global-uploads\.webflow\.com|assets-global\.website-files\.com)/';

comment on view public.site_webflow_assets_v is 'Every Webflow-hosted file Supabase points at (content and the Webflow archive), for copying to R2 before the switch. Service role only.';

revoke all on table public.site_webflow_assets_v from anon, authenticated;
