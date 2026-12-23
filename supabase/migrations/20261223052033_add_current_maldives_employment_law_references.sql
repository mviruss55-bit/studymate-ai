-- Add current Maldives employment-law research sources to HR-related modules.
-- The official notice is not the complete amended Act; the AI must verify current
-- consolidated text/Gazette and must not infer legal provisions from this notice.
do $$
declare
  urls jsonb := jsonb_build_array(
    jsonb_build_object('title','Labour Relations Authority — Laws and Employment Act amendments','url','https://lra.gov.mv/laws/','kind','primary_legal_source','note','Check the currently published consolidated Act and amendments.'),
    jsonb_build_object('title','President of Maldives — Ninth Amendment to the Employment Act (14 March 2026)','url','https://presidency.gov.mv/Press/Article/36329','kind','official_amendment_notice','note','Official ratification notice; verify the complete published amendment text before legal conclusions.')
  );
  code text;
begin
  foreach code in array array['HRM101','HRM201','MGT101','MGT202','LAW301'] loop
    update public.studymate_bhrm_module_catalog c
    set reference_sources = (
      select coalesce(jsonb_agg(item.value order by item.ord), '[]'::jsonb)
      from (
        select value, ord
        from jsonb_array_elements(coalesce(c.reference_sources,'[]'::jsonb)) with ordinality a(value,ord)
        union all
        select u.value, 1000 + u.ord
        from jsonb_array_elements(urls) with ordinality u(value,ord)
        where not exists (
          select 1 from jsonb_array_elements(coalesce(c.reference_sources,'[]'::jsonb)) e
          where e.value->>'url'=u.value->>'url'
        )
      ) item
    ),
    updated_at=now()
    where c.module_code=code;
  end loop;
end $$;
