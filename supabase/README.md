# Supabase migrations for the new site

Task #131. Applied to production on 2 Dec 2026 with Steven's go-ahead. File names match the versions in Supabase's migration history.

| File | What it does |
|---|---|
| `20261202171518_site_content_tables.sql` | New tables for content that only lived in Webflow (articles, authors, categories, tags, glossary, policies, Mattress of the Week, redirects, contact messages), a raw archive of every Webflow item, and new columns for Webflow-only fields on brands, retailers, taxonomies, sizes, models and comparisons. |
| `20261202171545_site_display_views.sql` | `mu_model_display_v` and `mu_variant_display_v`: the price job's display rules (sale text, last price seen, direct link, schema fields) keyed by id instead of Webflow item. |
| `20261202171618_site_page_views.sql` | `site_model_v`, `site_variant_v` and `site_stats_v`: what the model page, size page and header read. The site's key gets SELECT on these only. |
| `20261202180907_site_content_dates.sql` | The Webflow dates the live templates show (Created On, Updated On) for articles, authors, categories, tags, glossary, policies, and Created On for comparisons. |
| `20261202183819_site_variant_image_fallback.sql` | `site_variant_v` shows the model's image where a size has none, as Webflow does (1,005 pages). |
| `20261202183939_site_publish_status.sql` | Published / draft / archived for comparisons, categories and tags, following Webflow; the model page lists only published comparisons. |
| `20261202200544_site_redirects.sql` | `site_redirects_v` (the redirect rules the site reads) and `site_redirect_hit` (counts each use of a rule). The rules themselves are loaded by the "Load redirects into Supabase" Action. |
| `20261202201030_site_sitemap.sql` | `site_sitemap_v`: every CMS page the sitemap lists, by file, with the September rules (no Tier B size pages, brands with live mattresses, retailers with prices on live size pages, published content only), plus `in_sitemap` overrides on brands and retailers. |
| `20261202210213_site_webflow_assets.sql` | `site_webflow_assets_v`: every Webflow-hosted file Supabase points at, for the image copy (service role only). |
| `20261202213013_site_assets.sql` | `site_assets`: the matching table of original Webflow address to tidy R2 address. |
| `20261202215417_site_variant_page.sql` | `site_variant_v` gains model details, size tile dimensions and last-seen prices, and up to four similar mattresses at the same size and price band for the listing cards. |
| `20261202220436_site_view_function_grants.sql` | Lets the site's key run the two formatting functions the site views use (`mu_gbp_short`, `mu_ordinal_date`). Until this, the site's key could read `site_stats_v` but not `site_variant_v` or `site_model_v`. |
| `20261202224807_site_model_page.sql` | `site_model_v` gains what the model page shows below the fold: every size's retailer prices for the "Prices and sizes" switcher, up to four other mattresses from the brand, up to four similar mattresses (same price range, other brands, same type first, then closest price), and images for the comparison cards. |
| `20261202225022_site_model_page_speed.sql` | The same view, read faster: about 400 ms down to about 130 ms per model page, with identical output (checked on 40 models). |
| `20261203085722_site_taxonomy_pages.sql` | `site_brand_v`, `site_retailer_v`, `site_taxonomy_v` (firmness, type, sleeping position) and `site_size_page_v`: what the brand, retailer, firmness, type, position and size pages and their hubs show around the listing (content, FAQs, similar brands, comparisons, articles, counts). Only items with a page on live are listed. The listings themselves read rpc `mu_scope_grid`, as live. |
| `20261203141950_site_link_map.sql` | `site_link_map_v`: the active link_map rows, so the new site adds the same automatic internal links to mattress and size pages as the nightly mu-autolink job adds in Webflow. |
| `20261203142348_site_variant_model_copy.sql` | Adds the parent's why choose, best for, not right for, FAQ answers and names inside `site_variant_v.model_details`, so a size page's layer details carry the same links as the parent page. |
| `20261203142757_webflow_archive_removed_at.sql` | `webflow_archive.removed_at`: set by the nightly Webflow export when an item is deleted in Webflow, cleared if it comes back. |
| `20261203143900_site_article_pages.sql` | `articles.faqs_html` (the FAQ rich text with its links, mapped by the export), `mu_author_card()`, and the views for the article lists, authors, categories, tags and glossary (`site_article_list_v`, `site_author_v`, `site_category_v`, `site_tag_v`, `site_glossary_v`). Published items only. |
| `20261203143946_site_article_related_by_category.sql` | `site_article_v`: a published article with its category, tags, author, editor and related articles (same category, newest first, up to 5). |
| `20261203145113_site_article_author_inline.sql` | `site_article_v` builds the author, editor and reviewer cards itself; drops `mu_author_card()`, which the read-only role couldn't use. |
| `20261203150649_site_comparison_pages.sql` | `mattress_comparisons.content_updated_at` (Webflow's copy date, kept by the nightly refresh), `site_comparison_v` (one comparison article) and `site_comparison_list_v` (the list). |

Checks on 2 Dec 2026:
- Dry run first: all applied inside one transaction on production and rolled back.
- 1,500 models and 6,602 sizes compared with the views that feed Webflow today: 0 differences, before and after applying.
- Field by field against Webflow, including drafts and archived items: see `docs/webflow-field-map.md`.
- One model page read: 143 ms, 10 KB. One size page: 97 ms, 9 KB. After the model page columns: 130 ms, 20 to 35 KB.
- The site's key can read the site views and nothing new besides; RLS is on for every new table. (The page views were only readable once the function grants below were added on 2 Dec; the first check missed that it was tested as the owner.)
- All additive: no live view, function, table or job changed. The two later files only replace the new site's own views (`site_variant_v`, `site_model_v`).

Content is filled by the export (`scripts/export-webflow`, GitHub Action "Export Webflow to Supabase"), not by these files.
