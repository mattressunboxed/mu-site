-- Published articles for the article page. Live's "Related articles" list is the article's category, newest
-- first, up to 5 (live also lists the article itself, and its list is empty on the Sleep & Wellness articles).
-- The new site lists the same category, newest first, up to 5, without the article itself.
create or replace view public.site_article_v as
select a.slug, a.title, a.thumbnail_heading, a.meta_title, a.meta_description, a.main_image_url, a.main_image_alt,
  a.intro_html, a.key_takeaways_html, a.body_html, a.verdict_html, a.faq_heading_html, a.faqs_html, a.faqs,
  a.published_at, a.last_reviewed_at, a.webflow_created_at, a.content_updated_at,
  a.show_top_banner, a.hide_affiliate_disclosure, a.health_adjacent, a.highlighted, a.widget_key,
  (select jsonb_build_object('slug', c.slug, 'name', c.name) from public.categories c where c.id = a.category_id and c.status = 'published') as category,
  coalesce((select jsonb_agg(jsonb_build_object('slug', t.slug, 'name', t.name) order by t.name)
    from public.article_tags x join public.tags t on t.id = x.tag_id where x.article_id = a.id and t.status = 'published'), '[]') as tags,
  public.mu_author_card(a.author_id) as author,
  public.mu_author_card(a.editor_id) as editor,
  public.mu_author_card(a.medical_reviewer_id) as medical_reviewer,
  coalesce((select jsonb_agg(jsonb_build_object('slug', r.slug, 'title', r.title) order by r.webflow_created_at desc)
    from (select r.slug, r.title, r.webflow_created_at from public.articles r
          where r.category_id = a.category_id and r.status = 'published' and r.id <> a.id
          order by r.webflow_created_at desc limit 5) r), '[]') as related
from public.articles a
where a.status = 'published';
grant select on public.site_article_v to anon;
