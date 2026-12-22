-- Shared StudyMate classroom: public read, two-manager write, private file storage.
-- The studymate-files bucket intentionally remains private. Public downloads use a
-- short-lived signed URL issued only after resolving an existing course_materials row.

begin;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table if not exists private.studymate_manager_emails (
  email text primary key,
  created_at timestamptz not null default now(),
  constraint studymate_manager_emails_lowercase check (email = lower(btrim(email)))
);
alter table private.studymate_manager_emails enable row level security;
revoke all on table private.studymate_manager_emails from public, anon, authenticated;

delete from private.studymate_manager_emails
where email not in ('mviruss55@icloud.com', 'mohamedyaan99@gmail.com');
insert into private.studymate_manager_emails(email)
values ('mviruss55@icloud.com'), ('mohamedyaan99@gmail.com')
on conflict (email) do nothing;

create or replace function private.is_studymate_manager()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from auth.users u
    join private.studymate_manager_emails m
      on m.email = lower(u.email)
    where u.id = (select auth.uid())
      and u.confirmed_at is not null
  );
$function$;
revoke all on function private.is_studymate_manager() from public, anon;
grant execute on function private.is_studymate_manager() to authenticated;

create or replace function public.is_studymate_manager()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $function$
  select private.is_studymate_manager();
$function$;
revoke all on function public.is_studymate_manager() from public, anon;
grant execute on function public.is_studymate_manager() to authenticated;

create table if not exists private.studymate_public_api_limits (
  ip_hash text not null,
  endpoint text not null,
  window_start timestamptz not null,
  request_count integer not null default 0,
  primary key (ip_hash, endpoint, window_start)
);
alter table private.studymate_public_api_limits enable row level security;
revoke all on table private.studymate_public_api_limits from public, anon, authenticated, service_role;

create or replace function public.consume_studymate_public_quota(
  p_ip_hash text,
  p_endpoint text,
  p_window_seconds integer,
  p_max_requests integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_window_start timestamptz;
  v_count integer;
begin
  if p_ip_hash !~ '^[a-f0-9]{64}$'
     or p_endpoint not in ('ai_minute', 'ai_day', 'file_minute', 'file_day')
     or p_window_seconds not in (60, 86400)
     or p_max_requests < 1 or p_max_requests > 500 then
    return false;
  end if;

  v_window_start := to_timestamp(
    floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds
  );

  insert into private.studymate_public_api_limits(ip_hash, endpoint, window_start, request_count)
  values (p_ip_hash, p_endpoint, v_window_start, 1)
  on conflict (ip_hash, endpoint, window_start)
  do update set request_count = private.studymate_public_api_limits.request_count + 1
  returning request_count into v_count;

  delete from private.studymate_public_api_limits
  where window_start < now() - interval '3 days';

  return v_count <= p_max_requests;
end;
$function$;

revoke all on function public.consume_studymate_public_quota(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_studymate_public_quota(text, text, integer, integer) to service_role;

-- The public classroom exposes only shared course content. Personal profiles,
-- sync metadata, private tasks, OAuth connection credentials and personal notes
-- are deliberately excluded.
revoke all on table public.courses, public.course_materials, public.assignments,
  public.master_notes, public.tutorials from anon, authenticated;

grant select (id, moodle_course_id, course_code, title, description, source, last_synced_at, created_at, updated_at)
  on public.courses to anon, authenticated;

grant select (id, course_id, moodle_resource_id, title, material_type, week_label, source_url,
  content_text, modified_at_source, created_at, updated_at, processing_status, processing_error, detected_metadata)
  on public.course_materials to anon, authenticated;
grant select (content_hash) on public.course_materials to authenticated;

grant select (id, course_id, moodle_assignment_id, title, description, due_at, status,
  source_updated_at, created_at, updated_at, source_material_id)
  on public.assignments to anon, authenticated;

grant select (id, course_id, title, body, revision, created_at, updated_at)
  on public.master_notes to anon, authenticated;

grant select (id, course_id, moodle_module_id, title, week_label, instructions, due_at, status, created_at, updated_at)
  on public.tutorials to anon, authenticated;

-- Managers may write shared content. Inserts are stamped with the current manager's
-- own user ID; updates/deletes can maintain shared rows created by either manager.
grant insert (user_id, moodle_course_id, course_code, title, description, source, last_synced_at, created_at, updated_at),
      update (moodle_course_id, course_code, title, description, source, last_synced_at, updated_at),
      delete on public.courses to authenticated;

grant insert (user_id, course_id, moodle_resource_id, title, material_type, week_label, source_url,
  storage_path, content_text, content_hash, modified_at_source, created_at, updated_at,
  processing_status, processing_error, detected_metadata),
      update (course_id, moodle_resource_id, title, material_type, week_label, source_url,
  content_text, content_hash, modified_at_source, updated_at, processing_status, processing_error, detected_metadata),
      delete on public.course_materials to authenticated;

grant insert (user_id, course_id, moodle_assignment_id, title, description, due_at, status,
  source_updated_at, created_at, updated_at, source_material_id),
      update (course_id, moodle_assignment_id, title, description, due_at, status,
  source_updated_at, updated_at, source_material_id),
      delete on public.assignments to authenticated;

grant insert (user_id, course_id, title, body, revision, created_at, updated_at),
      update (course_id, title, body, revision, updated_at),
      delete on public.master_notes to authenticated;

grant insert (user_id, course_id, moodle_module_id, title, week_label, instructions, due_at, status, created_at, updated_at),
      update (course_id, moodle_module_id, title, week_label, instructions, due_at, status, updated_at),
      delete on public.tutorials to authenticated;

-- Replace owner-only content policies with public read and manager-only mutations.
drop policy if exists courses_owner_all on public.courses;
drop policy if exists courses_oauth_read_only on public.courses;
drop policy if exists course_materials_owner_all on public.course_materials;
drop policy if exists course_materials_oauth_read_only on public.course_materials;
drop policy if exists assignments_owner_all on public.assignments;
drop policy if exists assignments_oauth_read_only on public.assignments;
drop policy if exists master_notes_owner_all on public.master_notes;
drop policy if exists master_notes_oauth_read_only on public.master_notes;
drop policy if exists tutorials_owner_all on public.tutorials;

create policy courses_public_read on public.courses
  for select to anon, authenticated using (true);
create policy courses_manager_insert on public.courses
  for insert to authenticated
  with check ((select public.is_studymate_manager())
    and (auth.jwt() ->> 'client_id' is null)
    and user_id = (select auth.uid()));
create policy courses_manager_update on public.courses
  for update to authenticated
  using ((select public.is_studymate_manager()) and (auth.jwt() ->> 'client_id' is null))
  with check ((select public.is_studymate_manager()) and (auth.jwt() ->> 'client_id' is null));
create policy courses_manager_delete on public.courses
  for delete to authenticated
  using ((select public.is_studymate_manager()) and (auth.jwt() ->> 'client_id' is null));

create policy course_materials_public_read on public.course_materials
  for select to anon, authenticated using (true);
create policy course_materials_manager_insert on public.course_materials
  for insert to authenticated
  with check ((select public.is_studymate_manager())
    and (auth.jwt() ->> 'client_id' is null)
    and user_id = (select auth.uid()));
create policy course_materials_manager_update on public.course_materials
  for update to authenticated
  using ((select public.is_studymate_manager()) and (auth.jwt() ->> 'client_id' is null))
  with check ((select public.is_studymate_manager()) and (auth.jwt() ->> 'client_id' is null));
create policy course_materials_manager_delete on public.course_materials
  for delete to authenticated
  using ((select public.is_studymate_manager()) and (auth.jwt() ->> 'client_id' is null));

create policy assignments_public_read on public.assignments
  for select to anon, authenticated using (true);
create policy assignments_manager_insert on public.assignments
  for insert to authenticated
  with check ((select public.is_studymate_manager())
    and (auth.jwt() ->> 'client_id' is null)
    and user_id = (select auth.uid()));
create policy assignments_manager_update on public.assignments
  for update to authenticated
  using ((select public.is_studymate_manager()) and (auth.jwt() ->> 'client_id' is null))
  with check ((select public.is_studymate_manager()) and (auth.jwt() ->> 'client_id' is null));
create policy assignments_manager_delete on public.assignments
  for delete to authenticated
  using ((select public.is_studymate_manager()) and (auth.jwt() ->> 'client_id' is null));

create policy master_notes_public_read on public.master_notes
  for select to anon, authenticated using (true);
create policy master_notes_manager_insert on public.master_notes
  for insert to authenticated
  with check ((select public.is_studymate_manager())
    and (auth.jwt() ->> 'client_id' is null)
    and user_id = (select auth.uid()));
create policy master_notes_manager_update on public.master_notes
  for update to authenticated
  using ((select public.is_studymate_manager()) and (auth.jwt() ->> 'client_id' is null))
  with check ((select public.is_studymate_manager()) and (auth.jwt() ->> 'client_id' is null));
create policy master_notes_manager_delete on public.master_notes
  for delete to authenticated
  using ((select public.is_studymate_manager()) and (auth.jwt() ->> 'client_id' is null));

create policy tutorials_public_read on public.tutorials
  for select to anon, authenticated using (true);
create policy tutorials_manager_insert on public.tutorials
  for insert to authenticated
  with check ((select public.is_studymate_manager())
    and (auth.jwt() ->> 'client_id' is null)
    and user_id = (select auth.uid()));
create policy tutorials_manager_update on public.tutorials
  for update to authenticated
  using ((select public.is_studymate_manager()) and (auth.jwt() ->> 'client_id' is null))
  with check ((select public.is_studymate_manager()) and (auth.jwt() ->> 'client_id' is null));
create policy tutorials_manager_delete on public.tutorials
  for delete to authenticated
  using ((select public.is_studymate_manager()) and (auth.jwt() ->> 'client_id' is null));

commit;
