-- Remove unverified older Maldives law links from the LAW301 reference starter set.
update public.studymate_bhrm_module_catalog
set reference_sources = coalesce((
  select jsonb_agg(value order by ord)
  from jsonb_array_elements(reference_sources) with ordinality a(value,ord)
  where value->>'url' not in ('https://laws.gov.mv/','https://www.labour.gov.mv/')
), '[]'::jsonb),
updated_at=now()
where module_code='LAW301';
