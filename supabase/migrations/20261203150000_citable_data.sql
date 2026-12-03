-- SEO growth plan: "Make our data easy to cite: price report, disposal page and a statistics page" (Console task 174).
--
-- Two datasets the pages offer as downloads (CSV, from /data/... on the site) and quote from:
--
-- 1. price_report_daily: the UK mattress price report's daily series, by the method signed off in
--    claude/mu-price-index-brief-vdt.md section 3 (fixed basket of every listing active and in stock on
--    29 Sept 2026; lowest price payable; geometric mean of each listing's price against its own 29 Sept
--    price; out-of-stock listings drop out that day; retailers whose feed prices don't match their own
--    website are left out). Rebuilt by pg_cron at 10:55 and 20:55 UTC, five minutes after the Black Friday
--    deals build and after each price run. About 1.5 s; nothing else reads or writes it.
-- 2. site_disposal_data_v: the council mattress collection data behind /mattress-disposal, only the
--    fields each council publishes, with the date we checked it.
--
-- Additive: one new table, one function, two views, one cron job.

create table if not exists public.price_report_daily (
  day date primary key,
  pct_vs_base numeric(6,2) not null,      -- % change against 29 Sept 2026 (negative = cheaper)
  report_value numeric(8,3) not null,     -- 100 = 29 Sept 2026
  listings integer not null,              -- basket listings in stock that day
  retailers integer not null,
  refreshed_at timestamptz not null default now()
);
comment on table public.price_report_daily is
  'UK mattress price report daily series (Console task 174). Rebuilt by mu_price_report_refresh(); method in claude/mu-price-index-brief-vdt.md.';
alter table public.price_report_daily enable row level security;
grant select on public.price_report_daily to anon, authenticated;
drop policy if exists price_report_daily_read on public.price_report_daily;
create policy price_report_daily_read on public.price_report_daily for select using (true);

create or replace function public.mu_price_report_refresh() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  create temporary table _pr on commit drop as
  with r as (
    select h.price_id, p.retailer_id, h.captured_at, (h.captured_at at time zone 'Europe/London')::date d,
      case when h.discounted_price is not null and h.discounted_price < h.price then h.discounted_price else h.price end eff,
      h.active, h.in_stock
    from price_history h
    join prices p on p.id = h.price_id
    join retailers re on re.id = p.retailer_id
    -- Left out until their feed prices match their own website (brief section 3, point 6).
    where re.name not in ('Mattress Next Day', 'Silentnight')
      and not (h.source = 'baseline' and exists (
        select 1 from price_history h2 where h2.price_id = h.price_id and h2.source <> 'baseline'
          and (h2.captured_at at time zone 'Europe/London')::date = (h.captured_at at time zone 'Europe/London')::date))
  ),
  b0 as (select distinct on (price_id) price_id, eff, active, in_stock from r where d <= date '2026-09-29' order by price_id, captured_at desc),
  base as (select price_id, eff from b0 where active and in_stock and eff > 0),
  days as (select generate_series(date '2026-09-29', (now() at time zone 'Europe/London')::date, interval '1 day')::date dy),
  st as (
    select distinct on (r.price_id, days.dy) r.price_id, r.retailer_id, days.dy, r.eff, r.active, r.in_stock
    from r join base using (price_id) join days on r.d <= days.dy
    order by r.price_id, days.dy, r.captured_at desc
  )
  select st.dy as day, 100 * exp(avg(ln(st.eff / base.eff))) as v, count(*)::int as listings, count(distinct st.retailer_id)::int as retailers
  from st join base using (price_id)
  where st.active and st.in_stock and st.eff > 0
  group by st.dy;

  delete from price_report_daily where day not in (select day from _pr);
  insert into price_report_daily (day, pct_vs_base, report_value, listings, retailers, refreshed_at)
  select day, round(v - 100, 2), round(v, 3), listings, retailers, now() from _pr
  on conflict (day) do update set pct_vs_base = excluded.pct_vs_base, report_value = excluded.report_value,
    listings = excluded.listings, retailers = excluded.retailers, refreshed_at = excluded.refreshed_at;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.mu_price_report_refresh() from public, anon, authenticated;

-- What the site serves as /data/uk-mattress-price-report.csv.
create or replace view public.site_price_report_v as
select day, pct_vs_base, report_value, listings, retailers, refreshed_at
from public.price_report_daily order by day;
grant select on public.site_price_report_v to anon, authenticated;

-- What the site serves as /data/uk-council-mattress-collection.csv. Only councils we've checked.
create or replace view public.site_disposal_data_v as
select c.name as council, c.nation, c.gss_code,
  -- Price to collect one mattress, worked out as the finder does (null = the council quotes per job).
  case c.pricing->>'model'
    when 'free' then 0
    when 'quote' then null
    when 'banded' then (c.pricing->'bands'->0->>'price')::numeric + coalesce((c.pricing->>'booking_fee')::numeric, 0)
    when 'per_item' then coalesce((c.pricing->>'fee')::numeric, 0) + (c.pricing->>'per_item')::numeric
    when 'first_plus' then (c.pricing->>'first_item')::numeric + coalesce((c.pricing->>'booking_fee')::numeric, 0)
  end as one_mattress_price,
  c.pricing->>'model' as pricing_model, c.price_basis,
  c.mattress_accepted, c.concession_available, c.hwrc_accepts_mattresses,
  c.bulky_waste_url as source_url, c.last_verified
from public.councils c
where c.last_verified is not null
order by c.nation, c.name;
grant select on public.site_disposal_data_v to anon, authenticated;

select public.mu_price_report_refresh();

select cron.unschedule('mu-price-report') where exists (select 1 from cron.job where jobname = 'mu-price-report');
select cron.schedule('mu-price-report', '55 10,20 * * *', 'select public.mu_price_report_refresh()');
