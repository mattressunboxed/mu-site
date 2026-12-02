# Supabase migrations for the new site

Drafts for task #131. They are not applied until Steven approves them.

| File | What it does |
|---|---|
| `20261202170000_site_content_tables.sql` | New tables for content that only lives in Webflow (articles, authors, categories, tags, glossary, policies, Mattress of the Week, redirects, contact messages), a raw archive of every Webflow item and form submission, and new empty columns for Webflow-only fields on brands, retailers, taxonomies, sizes, models and comparisons. |
| `20261202170100_site_display_views.sql` | `mu_model_display_v` and `mu_variant_display_v`: the price job's display rules (sale text, last price seen, direct link, schema fields) keyed by id instead of Webflow item. |
| `20261202170200_site_page_views.sql` | `site_model_v`, `site_variant_v` and `site_stats_v`: what the model page, size page and header read. The site's key gets SELECT on these only. |

Dry run on 2 Dec 2026: all three applied inside one transaction on production and rolled back.
- 1,500 models and 6,602 sizes compared with the views that feed Webflow today: 0 differences.
- One model page read: 143 ms, 10 KB. One size page: 97 ms, 9 KB.
- The site's key can read the three site views and nothing new besides; RLS is on for every new table.
