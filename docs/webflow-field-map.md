# Webflow field map (task #132)

Where every Webflow field lives after the switch. Export run 2 Dec 2026, 17:3x UTC: 16,781 items from all 31 collections copied raw into `webflow_archive`, then mapped. Re-run the export (GitHub Action "Export Webflow to Supabase") after the content freeze.

Every field is one of:
- **Column**: copied into a Supabase column added in #131.
- **Already in Supabase**: Supabase was already the source; Webflow held a copy.
- **Worked out**: calculated from Supabase at page time (prices, counts, labels), so not stored.
- **Archive only**: kept in `webflow_archive`, not used by the new site, with the reason.

**Webflow's own dates.** Every live template uses Created On, Updated On or Published On (schema `datePublished` and `dateModified`, and the "Article updated on" line). All three are kept for every item in `webflow_archive` (`created_on`, `last_updated`, `last_published`). For the content that only lived in Webflow they are also copied to `webflow_created_at` and `content_updated_at` (articles, authors, categories, tags, glossary, policies; comparisons get `webflow_created_at`). The new site shows `content_updated_at` as the updated date; `datePublished` is the Published Date field where set, else `webflow_created_at`. Webflow's Published On is the last publish, so it is not used as a first-published date.

Rich text is copied with Webflow's zero-width joiners and empty paragraphs removed; the untouched HTML stays in the archive. Image fields keep their Webflow CDN address until #133 moves them to R2.

## Articles (55: 13 published, 42 drafts) → `articles`

| Webflow field | Goes to |
|---|---|
| Name, Slug | title, slug |
| Main image, Image ALT text | main_image_url, main_image_alt |
| Opening Sentence / Intro | intro_html |
| Key Takeaways | key_takeaways_html |
| Article content | body_html |
| Verdict | verdict_html |
| FAQ Heading & Subtitle | faq_heading_html |
| FAQs (rich text), or Q1-Q5 and Answer 1-5 where FAQs is empty | faqs (question and answer pairs) |
| SEO Title (slug `seo-description`), SEO Description (slug `seo-title`) | meta_title, meta_description (Webflow's two slugs are crossed; mapped by meaning) |
| Category | category_id |
| Article tags | article_tags |
| Related Articles | article_related |
| Related Mattresses | article_models |
| Related Brands | article_brands |
| Author, Edited by, Medically reviewed by | author_id, editor_id, medical_reviewer_id |
| Published Date, Last Reviewed | published_at, last_reviewed_at (3 published articles have no Published Date in Webflow: they fall back to Created On) |
| Highlighted article, Health adjacent, Hide affiliate disclosure, Show top banner | highlighted, health_adjacent, hide_affiliate_disclosure, show_top_banner |
| Widget embed key | widget_key |
| Thumbnail heading | thumbnail_heading |
| Draft / archived / published state, Created On, Updated On | status, webflow_created_at, content_updated_at |

## Authors (2) → `authors`

All fields: Name, Slug, Author Image, Image ALT text, Bio new, Job title, Credentials, Schema bio, Same as JSON (as a list), Knows about JSON (as a list), Also writes for.

## Categories (10) and Tags (26) → `categories`, `tags`

Categories: Name, Slug, Intro, SEO Title, Meta Description, and the draft / archived / published state (status: 3 published, 6 drafts, 1 archived). Tags: Name, Slug, Intro, state (all 26 published).

## Glossaries (26) → `glossary_terms`, `glossary_related`

Name, Slug, Description, New Content (body_html), Related Terms.

## Policies (2) → `policies`

Name, Slug, Content, Content 2.

## Mattress of the Week (2) → `mattress_of_the_week`

Mattress, Why we picked it, Start date.

## Brands (110) → new columns on `brands`

| Webflow field | Goes to |
|---|---|
| Meta Title, Meta Description | meta_title, meta_description |
| Logo ALT text, Main Image, Main image ALT text | logo_alt, main_image_url, main_image_alt |
| Company Info, Company Info 2, Benefits, Recommended Products, Discount Heading | company_info_html, company_info_2_html, benefits_html, recommended_products_html, discount_heading_html |
| Brand Video | video_url |
| Trial Period, Warranty / Guarantees, Shipping / Delivery, Payment Terms, Environmental / Sustainability, Certifications, each with its Content field | trial_text / trial_detail and the same pairs for guarantee, delivery, payment, environment, certifications |
| Q1-Q5, A1-A5 | faqs |
| Similar Brands | similar_brand_ids |
| Name, Slug, Logo, Affiliate Link, Is popular | Already in Supabase (name, slug, logo_url, affiliate_link, is_popular). Webflow holds the go-link form of the same links (13 match once decoded). Where Supabase was empty, the export fills it from Webflow: affiliate links for Dreams, Dream Team and Sophie Conran |
| Models Tracked, Retailers Compared, Alpha group | Worked out |
| Brand Page URL | Archive only: it is the page's own address |
| Mattress Numbers | Archive only: points at the retired Links collection |
| Aria label text | Archive only: unused |

## Retailers (41) → new columns on `retailers`

Meta Title, Meta Description, Logo ALT text, Logo Colour, About retailer (about_html), Direct link (direct_link_only), Associated Brands (associated_brand_ids). Name, Slug, Logo, Retailer affiliate link and Popular Retailer were already in Supabase (the export filled the one empty logo, Feather & Black, from Webflow). Stocked Mattresses is worked out (it was written from Supabase). Retailer Page URL and Retailer Mattress Numbers are archive only (own address; retired Links collection).

## Firmnesses (7), Mattress types (12), Sleeping Positions (4) → new columns

H1 Heading, Intro, Body Content, FAQ Content, Meta Title, Meta Description, Hero Image; Display Order (types, positions); Sleeper Type (positions). Firmness order and Suited Firmness were already in Supabase (`firmnesses.sort_order`, `sleeping_position_firmnesses`).

## Mattress Sizes (18) → `size_content`

Already in Supabase: H1, intro, body, FAQ, meta title and description, who it suits, minimum room, width, length, inches, short name, display order. Hero Image → hero_image_url (none of the 18 has one set).

## Mattress, model pages (1,537: 1,500 published) → `mattress_models`

| Webflow field | Goes to |
|---|---|
| Hero intro (slug `test-intro`) | hero_intro (new; 1,521 filled) |
| Sleeping Positions | sleeping_position_ids (new; 1,355 filled) |
| Short name, Short Summary, Firmness Text, Depth, Layers Count, Layer details, scores, Trial Nights, Guarantee Years, Certifications, Assessment Basis, Hero Highlights, Best For, FAQs, Why Choose, Not Right For | Already in Supabase. The new site adds the internal links at page time from `link_map`, as planned in the autolink handoff |
| Brand, Mattress Type, Firmness, Construction, Price Band, Related Sizes | Already in Supabase |
| Image URL, Gallery | Already in Supabase (image_url, model_images); the 56 galleries match |
| Drafts (35) and archived (2) | All in Supabase and inactive, with the same text. Four drafts have a firmness text in Supabase that Webflow lacks. One draft, `wentworth-mercer-mercer-3000-pocket-pro-mattress`, is an empty duplicate created five seconds before the live item; it holds nothing and is why the live slug ends `-2034a` |
| Image (uploaded, 89 models) | Archive only: the live page uses it only as `twitter:image`; the hero and og:image are Image URL, which the new site uses for both |
| Buy link, From Price, Best Price Retailer, Best Price Size, Price range, Sizes Available, Out of stock, Prices Checked, Schema fields, Last Price Label, Mattress Type Label, Price text, On Sale, Strikethrough and Savings text, Cheapest size, Sale sizes text, Direct Link and its price and size, Price Band Label | Worked out (`mu_model_display_v`) |

## Mattresses, size pages (6,605: 6,520 published) → `mattress_variants`

Image: 1,005 live size pages have no image of their own, and Webflow shows the model's image; `site_variant_v` does the same (6,520 of 6,520 match). The 85 drafts are all in Supabase, with the same text, and their models are inactive, so they stay off the site. Everything else was already in Supabase (hero introduction, key benefits, who for, who not, FAQs, canonical URL, image) or is worked out (prices, sale text, schema fields, hero order, direct link: `mu_variant_display_v`). Comparison Article, Firmness, Sleeping Position and Buyer Persona come from the parent model or Supabase. Mattress Review is archive only (retired collection).

## Mattress Comparisons (58: 29 published) → `mattress_comparisons`

Author, Edited by, Mattress 1 Score, Mattress 2 Score, Created On, draft / published state → author_id, editor_id, score_1, score_2, webflow_created_at, publish_status (new). The site shows a comparison when publish_status is published, which follows Webflow: Simba vs Eve is live with its legacy copy (a shell in the writing workflow), and Simba vs Hypnos is written but still a draft on Webflow, so it shows once it's published there before the final export. The 29 drafts' prose matches Webflow too. The prose, FAQs, winner and type were already in Supabase and match Webflow on all 29 published, except Simba vs Emma, where Supabase holds a later edit (25 Nov, 18:35) of the final verdict and firmness paragraphs than Webflow shows.

## Collections with nothing to map

| Collection | Why |
|---|---|
| Prices (7,791), Previous Models (170), Price Ranges (9), Constructions (12) | Already in Supabase, which filled them |
| Site Stats (1) | Worked out (`site_stats_v`) |
| Nav Menus (0) | The nav is now code in the repo |
| Awards, Mattress Reviews, Links, Testimonials, Pillows, Pros, Cons, Mattress features, Buyer Personas | The nine retired collections: archive only, as agreed in #135 |

## Found by the export and the parity check (for #154)

Checked field by field against Webflow on 2 Dec, live, draft and archived items: models (1,537), size pages (6,605), size guides (18), taxonomies, comparisons (58), articles (55), categories, brands and retailers.

- 82 size pages that are active in Supabase are drafts in Webflow, so not live. The new site leaves them out too: no difference.
- One model page has a different address: Webflow publishes `/mattress/wentworth-mercer-mercer-3000-pocket-pro-mattress-2034a`; Supabase has the slug without `-2034a`. The new site needs a redirect from the Webflow address, or the Supabase slug changed to match.
- Brand name: Webflow shows "The Dreams Workshop"; Supabase has "Dreams Workshop", which the new site uses (Steven, 2 Dec).
- Brand logos: Hypnos and Snooze have a logo in Supabase but none in Webflow, so the new site shows one (Steven, 2 Dec: good).
- Brands Tweak, Casper and Leesa are in Supabase only (no Webflow page today).
