-- Nightly Webflow refresh (task "Refresh Webflow content into Supabase every night until the switch").
-- The export now writes only what changed, so an item deleted in Webflow needs marking rather than being
-- silently left behind: removed_at is set when an item is no longer in Webflow, and cleared if it comes back.
alter table public.webflow_archive add column if not exists removed_at timestamptz;
comment on column public.webflow_archive.removed_at is
  'Set by the Webflow export when the item is no longer in Webflow (deleted); null while it exists.';
