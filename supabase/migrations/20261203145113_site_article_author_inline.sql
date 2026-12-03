-- mu_author_card() ran as the read-only role, which can't read authors directly, so the article page
-- failed. The author cards are built inside the view instead (views read with their owner's rights).
create or replace view public.site_article_v as
select a.slug, a.title, a.thumbnail_heading, a.meta_title, a.meta_description, a.main_image_url, a.main_image_alt,
  a.intro_html, a.key_takeaways_html, a.body_html, a.verdict_html, a.faq_heading_html, a.faqs_html, a.faqs,
  a.published_at, a.last_reviewed_at, a.webflow_created_at, a.content_updated_at,
  a.show_top_banner, a.hide_affiliate_disclosure, a.health_adjacent, a.highlighted, a.widget_key,
  (select jsonb_build_object('slug', c.slug, 'name', c.name) from public.categories c where c.id = a.category_id and c.status = 'published') as category,
  coalesce((select jsonb_agg(jsonb_build_object('slug', t.slug, 'name', t.name) order by t.name)
    from public.article_tags x join public.tags t on t.id = x.tag_id where x.article_id = a.id and t.status = 'published'), '[]') as tags,
  (select jsonb_build_object('slug', u.slug, 'name', u.name, 'job_title', u.job_title, 'credentials', u.credentials,
     'image_url', u.image_url, 'image_alt', u.image_alt, 'same_as', to_jsonb(coalesce(u.same_as, '{}'))) from public.authors u where u.id = a.author_id) as author,
  (select jsonb_build_object('slug', u.slug, 'name', u.name, 'job_title', u.job_title, 'credentials', u.credentials,
     'image_url', u.image_url, 'image_alt', u.image_alt, 'same_as', to_jsonb(coalesce(u.same_as, '{}'))) from public.authors u where u.id = a.editor_id) as editor,
  (select jsonb_build_object('slug', u.slug, 'name', u.name, 'job_title', u.job_title, 'credentials', u.credentials,
     'image_url', u.image_url, 'image_alt', u.image_alt, 'same_as', to_jsonb(coalesce(u.same_as, '{}'))) from public.authors u where u.id = a.medical_reviewer_id) as medical_reviewer,
  coalesce((select jsonb_agg(jsonb_build_object('slug', r.slug, 'title', r.title) order by r.webflow_created_at desc)
    from (select r.slug, r.title, r.webflow_created_at from public.articles r
          where r.category_id = a.category_id and r.status = 'published' and r.id <> a.id
          order by r.webflow_created_at desc limit 5) r), '[]') as related
from public.articles a
where a.status = 'published';
grant select on public.site_article_v to anon;
drop function if exists public.mu_author_card(uuid);
