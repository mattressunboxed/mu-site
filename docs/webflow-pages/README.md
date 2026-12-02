# Webflow pages: schema, SEO patterns and custom code

Captured 2 Dec 2026 from the live Webflow site (62 pages: 44 published, 18 template pages that never publish).

## Schema (`schema/`)

40 JSON-LD blocks, exactly as set in each page's Schema Markup field.

- **25 static pages** (`<page>.jsonld`): every hub and trust page. Each has a BreadcrumbList and references the site-wide `#organization` and `#website` nodes. Hubs whose list is in the HTML also carry an ItemList.
- **15 CMS templates** (`<path>__template.jsonld`), with the Webflow field bindings left in as `{{wf {"path":"<field>"...} }}` so the new site can fill the same fields from Supabase (see `docs/webflow-field-map.md`):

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
