# Redirects, sitemap and robots.txt

## Redirects

- **Where the rules live:** `public.redirects` in Supabase (760 rules: Webflow's live table v3.11, 759 rules, checked rule by rule against the live site on 2 Dec, plus one new-site rule for the Wentworth Mercer 3000 Pocket Pro's `-2034a` address).
- **Loading a new table:** put Webflow's export (or any `source,target` CSV) in `data/redirects/`, then run the GitHub Action "Load redirects into Supabase" (dry run first). Rules missing from the files are set inactive, never deleted, so hit counts stay. Rules the new site adds go in `data/redirects/new-site.csv`.
- **How they fire:** as on Webflow, only when the page itself doesn't exist (the request would 404). Exact rules win over patterns; `(.*)` in a source fills `%1` in the target. Matching ignores letter case and a trailing slash. Unlike Webflow, the query string is kept (UTM tags survive).
- **Where the site reads them:** `site_redirects_v`. Each Worker holds them in memory for 5 minutes; KV (`mu-site-data`, key `redirects:v1`) keeps the last good copy, refreshed every 10 minutes, so redirects keep working if Supabase can't be reached.
- **Hits:** on production each use adds one to `hits` and sets `last_hit_at` (`site_redirect_hit`). Beta doesn't count.

## Sitemap

- `/sitemap.xml` is a sitemap index of nine files at `/sitemaps/<file>.xml`, named as mu-sitemaps names them today: size-pages, model-pages, brands, retailers, comparisons, articles, taxonomy-pages, glossary, main-pages.
- Pages come from `site_sitemap_v` plus the static pages in `src/config/sitemap.ts`, kept at the edge for an hour, with a last good copy in KV (`sitemap:v1`). If neither can be read the answer is 503, never an empty file.
- Rules (set for Webflow's sitemap in September, now applied live rather than as a snapshot):
  - size pages only when they are their own canonical (Tier B left out);
  - all live model pages;
  - brands with live mattresses, retailers with prices on live size pages, with `in_sitemap` on either to force a page in or out (Bensons for Beds is forced in);
  - published comparisons, articles, categories and glossary terms; all taxonomy and size guide pages; both authors;
  - tags, /advertise and /search stay out.
- Against the live sitemap (2 Dec): 7,426 URLs against 7,497. The new one leaves out 73 Tier B size pages that reached Webflow's sitemap after the September exclusion, lists two Hypnos Wool Origins 6 small doubles Webflow leaves out, and lists the Wentworth Mercer page at its clean address. Everything else is identical. The CI smoke test repeats this comparison on every push.
- `lastmod` is given only where the date is a real content edit (articles, comparisons, categories, glossary, authors). Product pages change price daily, so they carry none.

## robots.txt

Production matches the live file, with the sitemap listed once instead of twice. Beta disallows everything.

## Live baseline

The GitHub Action "Record live baseline" fetches the live sitemap, robots.txt and every redirect rule from a runner (this workspace can't reach the live site) and commits them to `data/baseline/`.
