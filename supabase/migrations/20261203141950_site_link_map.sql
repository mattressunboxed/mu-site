-- Automatic internal links on the new site (task "Add the automatic internal links to mattress and size
-- pages on the new site"). The new site adds the link_map links as it builds each mattress and size page,
-- with the same rules as the nightly mu-autolink job (mu_autolink.js v1.2), so it reads the active rows.
-- Read only; link_map itself and the nightly job are unchanged.
create or replace view public.site_link_map_v as
select target_path, target_kind, phrases, case_sensitive, skip_before_capital, page_types, priority, updated_at
from public.link_map
where active;

grant select on public.site_link_map_v to anon;
