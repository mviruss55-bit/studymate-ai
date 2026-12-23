-- Explicitly deny direct access to service-only tables. These policies do not
-- grant any table privileges; SECURITY DEFINER code and service_role flows remain
-- the intended access path.
drop policy if exists studymate_service_only_deny_direct_access on private.studymate_manager_emails;
create policy studymate_service_only_deny_direct_access
  on private.studymate_manager_emails
  for all to anon, authenticated
  using (false) with check (false);

drop policy if exists studymate_service_only_deny_direct_access on private.studymate_public_rate_limits;
create policy studymate_service_only_deny_direct_access
  on private.studymate_public_rate_limits
  for all to anon, authenticated
  using (false) with check (false);

drop policy if exists studymate_service_only_deny_direct_access on public.studymate_chat_memory;
create policy studymate_service_only_deny_direct_access
  on public.studymate_chat_memory
  for all to anon, authenticated
  using (false) with check (false);

drop policy if exists studymate_service_only_deny_direct_access on public.studymate_course_chunks;
create policy studymate_service_only_deny_direct_access
  on public.studymate_course_chunks
  for all to anon, authenticated
  using (false) with check (false);

-- Make the full-text GIN index eligible for course-context retrieval.
create or replace function public.search_studymate_course_context(
  p_course_id uuid,
  p_user_id uuid,
  p_query text,
  p_limit integer default 24
)
returns table(
  source_material_id uuid,
  source_title text,
  material_type text,
  week_label text,
  chunk_index integer,
  chunk_count integer,
  content text,
  relevance real,
  retrieval_group text
)
language plpgsql
security definer
set search_path to 'public', 'pg_catalog'
as $function$
declare
  v_course_owner uuid;
  v_query tsquery;
  v_assignment_request boolean;
  v_report_request boolean;
  v_reference_request boolean;
  v_presentation_request boolean;
  v_essay_request boolean;
  v_research_request boolean;
  v_limit integer := least(greatest(coalesce(p_limit, 24), 8), 40);
begin
  if p_course_id is null then return; end if;

  select c.user_id into v_course_owner
  from public.courses c
  where c.id = p_course_id;

  if not found or v_course_owner is null then return; end if;
  if p_user_id is not null and p_user_id <> v_course_owner then return; end if;

  v_query := websearch_to_tsquery('english', coalesce(p_query, ''));
  v_report_request := coalesce(p_query, '') ~* '(report|report writing|written report|formal report)';
  v_reference_request := coalesce(p_query, '') ~* '(apa|reference list|referencing|citation)';
  v_presentation_request := not v_report_request and coalesce(p_query, '') ~* '(presentation|slides|powerpoint|speaker notes)';
  v_essay_request := not v_report_request and not v_presentation_request
    and coalesce(p_query, '') ~* '(essay|thesis statement|essay structure|paragraph structure)';
  v_research_request := not v_report_request and not v_presentation_request and not v_essay_request
    and coalesce(p_query, '') ~* '(research|literature review|methodology|research sources)';
  v_assignment_request := coalesce(p_query, '') ~* '(assignment|coursework|assessment|report|essay|presentation|rubric|marking criteria|word count|submission)';

  return query
  with eligible as (
    select sc.*
    from public.studymate_course_chunks sc
    where sc.course_id = p_course_id
      and sc.user_id = v_course_owner
  ),
  focused as (
    select e.*,
      case
        when v_assignment_request and lower(e.material_type) like '%assignment%' then 100::real
        when v_report_request and e.source_title ~* '(report writing|written report|report)' then 90::real
        when v_reference_request and e.source_title ~* '(referenc|citation)' then 85::real
        when v_presentation_request and e.source_title ~* '(presentation|slides|powerpoint)' then 90::real
        when v_essay_request and e.source_title ~* '(essay|thesis|paragraph|forms of writing|types of writing)' then 90::real
        when v_research_request and e.source_title ~* '(research|literature|methodology)' then 90::real
        else 0::real
      end as focus_rank,
      case
        when v_assignment_request and lower(e.material_type) like '%assignment%' then 'complete_assignment_brief'
        when v_report_request and e.source_title ~* '(report writing|written report|report)' then 'complete_report_writing_source'
        when v_reference_request and e.source_title ~* '(referenc|citation)' then 'complete_referencing_source'
        when v_presentation_request and e.source_title ~* '(presentation|slides|powerpoint)' then 'complete_presentation_source'
        when v_essay_request and e.source_title ~* '(essay|thesis|paragraph|forms of writing|types of writing)' then 'complete_essay_writing_source'
        when v_research_request and e.source_title ~* '(research|literature|methodology)' then 'complete_research_source'
        else 'relevance_search'
      end as group_name,
      case when numnode(v_query) > 0 then ts_rank_cd(e.search_vector, v_query) else 0::real end as search_rank
    from eligible e
  ),
  full_sources as (
    select f.* from focused f where f.focus_rank > 0
  ),
  ranked_sources as (
    select f.* from focused f
    where f.focus_rank = 0
      and numnode(v_query) > 0
      and f.search_vector @@ v_query
      and f.search_rank > 0
    order by f.search_rank desc, f.source_title, f.chunk_index
    limit v_limit
  ),
  selected as (
    select * from full_sources
    union all
    select * from ranked_sources
  )
  select s.source_material_id, s.source_title, s.material_type, s.week_label,
    s.chunk_index, s.chunk_count, s.content,
    greatest(s.focus_rank, s.search_rank)::real as relevance,
    s.group_name::text as retrieval_group
  from selected s
  order by s.focus_rank desc, s.source_title, s.chunk_index;
end;
$function$;

-- Seven advisory indexes were attached to empty, currently unused feature or
-- paused-sync tables, and are not referenced by the current app or active
-- StudyMate AI endpoints. Keep the tables and foreign keys intact.
drop index if exists public.note_updates_course_id_idx;
drop index if exists public.note_updates_master_notes_id_idx;
drop index if exists public.note_updates_source_material_id_idx;
drop index if exists public.study_tasks_course_id_idx;
drop index if exists public.tasks_user_due_idx;
drop index if exists public.sync_events_course_id_idx;
drop index if exists public.sync_events_user_created_idx;
