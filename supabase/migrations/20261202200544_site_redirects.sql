-- Task: Redirect handling from the full table in KV, plus sitemap and robots routes.
-- The new site reads the redirect table through this view (copied into KV as the
-- last good copy) and counts hits through site_redirect_hit. Live site untouched:
-- redirects is a new table that nothing else reads.

create or replace view public.site_redirects_v as
select r.source, r.target, r.status, r.is_pattern
from public.redirects r
where r.active
order by r.is_pattern, r.id;

comment on view public.site_redirects_v is 'Active redirect rules for the new site: exact rules first, then patterns in table order. Read by the site.';

create or replace function public.site_redirect_hit(p_source text)
returns void
language sql
security definer
set search_path = public
as $$
  update public.redirects set hits = hits + 1, last_hit_at = now()
  where source = p_source and active;
$$;

comment on function public.site_redirect_hit(text) is 'Counts one use of a redirect rule. Called by the new site; can only increment an existing rule.';

revoke all on table public.site_redirects_v from anon, authenticated;
grant select on table public.site_redirects_v to anon;
revoke all on function public.site_redirect_hit(text) from public, anon, authenticated;
grant execute on function public.site_redirect_hit(text) to anon;
