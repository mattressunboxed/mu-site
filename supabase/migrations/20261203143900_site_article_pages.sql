-- Articles, authors, categories, tags and glossary on the new site (task "Articles, categories, tags,
-- authors and glossary"). Read only for the site; the Webflow export fills the tables.

-- FAQ answers can carry links (glossary terms), which the parsed articles.faqs list strips, so the page
-- uses the FAQ rich text as written. Filled by the export from now on; backfilled from the archive here.
alter table public.articles add column if not exists faqs_html text;
update public.articles a
set faqs_html = nullif(btrim(regexp_replace(replace(w.field_data->>'faqs', '‍', ''), '<p>(\s|&nbsp;|<br\s*/?>)*</p>', '', 'gi')), '')
from public.webflow_archive w
where w.item_id = a.webflow_item_id and a.faqs_html is null and w.field_data ? 'faqs';

create or replace function public.mu_author_card(p_id uuid) returns jsonb language sql stable as $$
  select jsonb_build_object('slug', u.slug, 'name', u.name, 'job_title', u.job_title, 'credentials', u.credentials,
    'image_url', u.image_url, 'image_alt', u.image_alt, 'same_as', to_jsonb(coalesce(u.same_as, '{}')))
  from public.authors u where u.id = p_id
$$;
grant execute on function public.mu_author_card(uuid) to anon;

-- site_article_v: published articles (defined in 20261203143946_site_article_related_by_category.sql).

-- Lists (hub, category, tag, author pages): newest first, as live (Webflow's created date).
create or replace view public.site_article_list_v as
select a.slug, a.title, a.main_image_url, a.main_image_alt, a.webflow_created_at, a.content_updated_at,
  c.slug as category_slug, u.slug as author_slug,
  coalesce((select array_agg(t.slug order by t.slug) from public.article_tags x join public.tags t on t.id = x.tag_id
    where x.article_id = a.id and t.status = 'published'), '{}') as tag_slugs
from public.articles a
left join public.categories c on c.id = a.category_id and c.status = 'published'
left join public.authors u on u.id = a.author_id
where a.status = 'published';

create or replace view public.site_author_v as
select u.slug, u.name, u.job_title, u.credentials, u.bio, u.schema_bio, u.image_url, u.image_alt,
  to_jsonb(coalesce(u.same_as, '{}')) as same_as, to_jsonb(coalesce(u.knows_about, '{}')) as knows_about,
  u.also_writes_for_html, u.webflow_created_at, u.content_updated_at
from public.authors u;

create or replace view public.site_category_v as
select c.slug, c.name, c.intro_html, c.meta_title, c.meta_description, c.content_updated_at,
  (select count(*) from public.articles a where a.category_id = c.id and a.status = 'published')::int as article_count
from public.categories c
where c.status = 'published';

create or replace view public.site_tag_v as
select t.slug, t.name, t.intro_html, t.content_updated_at,
  (select count(*) from public.article_tags x join public.articles a on a.id = x.article_id
    where x.tag_id = t.id and a.status = 'published')::int as article_count
from public.tags t
where t.status = 'published';

create or replace view public.site_glossary_v as
select g.slug, g.name, g.description, g.body_html, g.webflow_created_at, g.content_updated_at,
  coalesce((select jsonb_agg(jsonb_build_object('slug', r.slug, 'name', r.name, 'description', r.description) order by x.position)
    from public.glossary_related x join public.glossary_terms r on r.id = x.related_id
    where x.term_id = g.id and r.status = 'published'), '[]') as related
from public.glossary_terms g
where g.status = 'published';

grant select on public.site_article_list_v, public.site_author_v, public.site_category_v,
  public.site_tag_v, public.site_glossary_v to anon;
