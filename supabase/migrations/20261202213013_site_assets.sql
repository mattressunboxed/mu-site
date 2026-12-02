-- Task: Move images to R2 and rewrite image URLs.
-- The matching table: each Webflow-hosted file and its tidy copy in R2
-- (images.mattressunboxed.co.uk/assets/...). Filled by the "Copy Webflow images to R2" Action.

create table if not exists public.site_assets (
  webflow_url text primary key,
  url text not null,
  bytes integer,
  created_at timestamptz not null default now()
);
comment on table public.site_assets is 'Each Webflow-hosted file and its tidy copy in R2 (images.mattressunboxed.co.uk/assets/...). Filled by the "Copy Webflow images to R2" Action; kept as the record of where each file came from.';
comment on column public.site_assets.webflow_url is 'The original Webflow address.';
comment on column public.site_assets.url is 'The tidy address of the copy.';
alter table public.site_assets enable row level security;
revoke all on table public.site_assets from anon, authenticated;
