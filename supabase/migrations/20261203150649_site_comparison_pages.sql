-- Comparison articles on the new site (task "Comparisons hub, comparison articles and the compare tool").
-- content_updated_at: when the page's copy last changed in Webflow ("Page updated on", dateModified); kept by
-- the nightly Webflow refresh, backfilled here from the archive.
alter table public.mattress_comparisons add column if not exists content_updated_at timestamptz;
update public.mattress_comparisons c set content_updated_at = a.last_updated
from public.webflow_archive a
where a.item_id = c.webflow_item_id and c.content_updated_at is null;

-- One published comparison article. The two mattresses' prices, specs and layers come from site_model_v.
create or replace view public.site_comparison_v as
select c.slug, c.title, c.comparison_type, c.subheading, c.intro, c.choose_1, c.choose_2, c.construction_verdict,
  c.firmness_comparison, c.factors_intro, c.prices_intro, c.final_verdict, c.decision_helper, c.faq_subtitle,
  coalesce((select jsonb_agg(jsonb_build_object('q', q.q, 'a', q.a) order by q.n)
    from (values (1, c.faq_question_1, c.faq_answer_1), (2, c.faq_question_2, c.faq_answer_2), (3, c.faq_question_3, c.faq_answer_3),
                 (4, c.faq_question_4, c.faq_answer_4), (5, c.faq_question_5, c.faq_answer_5)) q(n, q, a)
    where q.q is not null and q.a is not null), '[]') as faqs,
  c.winner_overall, c.winner_rationale, c.webflow_created_at, c.content_updated_at,
  m1.slug as model_1_slug, m2.slug as model_2_slug,
  (select jsonb_build_object('slug', u.slug, 'name', u.name, 'credentials', u.credentials, 'image_url', u.image_url, 'image_alt', u.image_alt)
     from public.authors u where u.id = c.author_id) as author,
  (select jsonb_build_object('slug', u.slug, 'name', u.name, 'credentials', u.credentials, 'image_url', u.image_url, 'image_alt', u.image_alt)
     from public.authors u where u.id = c.editor_id) as editor
from public.mattress_comparisons c
join public.mattress_models m1 on m1.id = c.model_1_id
join public.mattress_models m2 on m2.id = c.model_2_id
where c.publish_status = 'published';

-- The comparison articles list: newest first within each group.
create or replace view public.site_comparison_list_v as
select c.slug, c.title, c.comparison_type, c.webflow_created_at,
  m1.name as model_1_name, m1.image_url as model_1_image, b1.name as brand_1_name, b1.logo_url as brand_1_logo,
  m2.name as model_2_name, m2.image_url as model_2_image, b2.name as brand_2_name, b2.logo_url as brand_2_logo
from public.mattress_comparisons c
join public.mattress_models m1 on m1.id = c.model_1_id
join public.mattress_models m2 on m2.id = c.model_2_id
left join public.brands b1 on b1.id = m1.brand_id
left join public.brands b2 on b2.id = m2.brand_id
where c.publish_status = 'published';

grant select on public.site_comparison_v, public.site_comparison_list_v to anon;
