-- Size pages show the parent mattress's layer details. On the live site that copy carries the links the nightly
-- mu-autolink job chose for the parent's whole page (why choose, best for, not right for, layer details, FAQs),
-- so the new site needs the parent's other copy fields to choose the same links. Adds them inside model_details;
-- the view's columns are unchanged. Edits the current definition in place so nothing else in it moves.
do $$
declare d text;
begin
  d := pg_get_viewdef('public.site_variant_v'::regclass);
  if position('''why_choose_summary'', m.why_choose_summary' in d) = 0 then
    d := replace(d, '''layer_details'', m.layer_details, ',
      '''layer_details'', m.layer_details, ''why_choose_summary'', m.why_choose_summary, ''best_for'', m.best_for, '
      || '''not_right_for'', m.not_right_for, ''faq_answers'', to_jsonb(array_remove(ARRAY[m.faq_answer_1, m.faq_answer_2, m.faq_answer_3, m.faq_answer_4, m.faq_answer_5], NULL::text)), '
      || '''names'', to_jsonb(array_remove(ARRAY[m.name, m.short_name], NULL::text)), ');
    execute 'create or replace view public.site_variant_v as ' || d;
  end if;
end $$;
grant select on public.site_variant_v to anon;
