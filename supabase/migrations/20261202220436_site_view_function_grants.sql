-- The site views format prices and dates with these two functions, and Postgres checks a
-- function's EXECUTE right as the reader, not the view owner. Both are pure formatting
-- (immutable, no table access), so the site's key may run them. Without this the site's key
-- could not read site_variant_v or site_model_v (found when the size page first ran on beta).
grant execute on function public.mu_gbp_short(numeric) to anon;
grant execute on function public.mu_ordinal_date(date) to anon;
