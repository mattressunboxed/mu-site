# Webflow pages: schema, SEO patterns and custom code

Captured 2 Dec 2026 from the live Webflow site: 62 pages in all.

## Every URL

**31 static pages**: 29 live, 2 drafts.

| URL | Page | Schema |
|---|---|---|
| / | Home | site-wide only |
| /mattresses | Mattresses | yes |
| /brands | Brands | yes |
| /retailers | Retailers | yes |
| /firmness | Firmness | yes |
| /mattress-type | Mattress Type | yes |
| /mattress-sizes | Mattress Sizes | yes |
| /sleeping-positions | Sleeping Positions | yes |
| /articles | Articles | yes |
| /authors | Authors | yes |
| /categories | Categories | yes |
| /tags | Tags (noindex) | yes |
| /comparisons | Comparisons | yes |
| /comparisons/compare | Compare (in the Comparisons folder) | yes |
| /comparisons/mattress-comparisons | Comparison articles (in the Comparisons folder) | yes |
| /discounts-offers | Discounts & Offers | yes |
| /about-us | About us | yes |
| /contact-us | Contact us | yes |
| /how-we-make-money | How we make money | yes |
| /how-we-test | How we test | yes |
| /editorial-policy | Editorial policy | yes |
| /privacy | Privacy Policy | yes |
| /cookie-policy | Cookie Policy | yes |
| /glossary | Glossary | yes |
| /mattress-quiz | Mattress Quiz | yes |
| /mattress-disposal | Mattress disposal | yes |
| /advertise | Advertise (noindex) | none, by design |
| /404 | Not found (served for any missing URL) | none, by design |
| /search | Search Results (noindex; retires per the plan) | none, by design |
| /style-guide | Style guide | draft, not live. Not carried over (Steven, 2 Dec): the new site has its own style guide |
| /mattress-fire-safety-labels | Mattress fire safety labels | draft, not live (has schema ready) |

**14 published CMS templates**: the item slug goes at the end.

| URL pattern | Template | Live items |
|---|---|---|
| /mattress/[slug] | Mattress (model) | 1,500 |
| /mattresses/[slug] | Mattresses (size) | 5,762 in the sitemap (6,520 published, including canonical-tier pages) |
| /brands/[slug] | Brands | 110 |
| /retailers/[slug] | Retailers | 41 |
| /firmness/[slug] | Firmnesses | 7 |
| /mattress-type/[slug] | Mattress types | 12 |
| /sleeping-positions/[slug] | Sleeping Positions | 4 |
| /mattress-sizes/[slug] | Mattress Sizes | 18 |
| /articles/[slug] | Articles | 13 |
| /authors/[slug] | Authors | 2 |
| /categories/[slug] | Categories | 3 |
| /tags/[slug] | Tags (noindex) | 26 |
| /glossary/[slug] | Glossaries | 26 |
| /comparisons/mattress-comparisons/[slug] | Mattress Comparisons (in the Comparisons folder) | 29 |

The Reviews folder holds only the Mattress Reviews template (/reviews/mattress-reviews/[slug]), which no longer publishes. Not carried over (Steven, 2 Dec): the folder is redundant, and its old URLs keep redirecting through the v3.11 rules. The other 17 templates (Prices, Previous Models, Site Stats, MOTW, Policies, Constructions, Price Ranges, Nav Menus and the retired collections) have no public pages. A hub and its template share a base path (for example /mattress-sizes and /mattress-sizes/uk-king), which the new site mirrors with an index page and a [slug] page in the same folder. No URL has a trailing slash.

## Schema (`schema/`)

40 JSON-LD blocks, exactly as set in each page's Schema Markup field: 26 static pages and 14 templates.

- **26 static pages** (`<page>.jsonld`): all 25 live static pages that have one, plus the fire safety labels draft. The other 4 live static pages have none by design (below). Each has a BreadcrumbList and references the site-wide `#organization` and `#website` nodes. Hubs whose list is in the HTML also carry an ItemList.
- **14 CMS templates** (`<path>__template.jsonld`), with the Webflow field bindings left in as `{{wf {"path":"<field>"...} }}` so the new site can fill the same fields from Supabase (see `docs/webflow-field-map.md`):

| Template | Schema types | Fields bound |
|---|---|---|
| /mattress (model) | Product, Brand, AggregateOffer, WebPage, BreadcrumbList | 14 |
| /mattresses (size) | Product, Brand, AggregateOffer, WebPage, BreadcrumbList | 17 |
| /articles | Article, Person, WebPage, BreadcrumbList | 15 |
| /comparisons/mattress-comparisons | Article, Person, WebPage, BreadcrumbList | 16 |
| /authors | ProfilePage, Person, BreadcrumbList | 13 |
| /glossary | DefinedTerm, DefinedTermSet, WebPage, BreadcrumbList | 7 |
| /brands | Brand, CollectionPage, BreadcrumbList | 6 |
| /retailers | Organization, CollectionPage, BreadcrumbList | 6 |
| /firmness, /mattress-type, /sleeping-positions, /mattress-sizes, /categories | CollectionPage, BreadcrumbList | 5 each |
| /tags | CollectionPage, BreadcrumbList | 4 |

- **No page-level schema, by design:** home (the site-wide Organization and WebSite cover it), /advertise (noindex), 404 and /search.
- **Site-wide block:** `src/lib/seo/site-schema.ts`, matched byte for byte against live.
- No FAQPage anywhere (dropped site-wide), no aggregateRating or review (deliberately left out).

## SEO title and description patterns (templates)

| Template | Title | Description |
|---|---|---|
| /mattress | `[name]: Prices & Features` | `See [name] latest prices, key features, best retailers and available sizes.` |
| /mattresses | `[name]` | `Shop the [model name] in [size name]. View live prices, firmness and materials, and find retailers for your perfect sleep solution!` |
| /articles | SEO Title field | SEO Description field (Webflow slugs crossed: `seo-description` is the title) |
| /comparisons/mattress-comparisons | `[name]` | Subheading paragraph |
| /brands, /retailers, /firmness, /mattress-type, /sleeping-positions, /mattress-sizes | Meta Title field | Meta Description field |
| /categories | SEO Title field | Meta Description field |
| /glossary | `[name] \| Mattress Unboxed` | Description field |
| /authors | `[name] \| Author \| Mattress Unboxed` | Bio |
| /tags | `[name] Articles \| Mattress Unboxed` | `Every Mattress Unboxed article tagged [name]` |

Open Graph images: model page mattress image; size page parent's mattress image; articles main image; brands main image; retailers logo; firmness, type and position hero image; comparisons brand 1 main image. Static page titles and descriptions are recorded per URL by the parity crawl (#127, #154).

## Page custom code (`custom-code/`)

23 pages carry their own head or footer code. What each holds:

| Page | Holds |
|---|---|
| Home | Hero search and listing rows CSS and scripts (mu-api, jsDelivr) |
| /mattress, /mattresses templates | Page CSS and scripts: gallery, price tables, sticky price bar, info drawers |
| /comparisons/mattress-comparisons template | Page CSS and scripts for the comparison layout |
| /articles template | Article CSS and scripts (contents, widget embed) |
| /authors template | Small script |
| /comparisons/compare | Compare tool (mu-compare) |
| /mattress-disposal | Disposal finder (mu-disposal) |
| /mattresses, /discounts-offers, /brands, /retailers, firmness, type, position and size templates | Listings script (mu-api `listings.js`) |
| /about-us, /firmness, /mattress-type | Page CSS |
| /advertise | `noindex, nofollow` and the offer countdown |
| /tags, tags template, /search | `noindex` robots meta (tags hub also a small script) |

Each feature moves into the new site as a component when its template is built; robots metas carry over as they are.
