-- StudyMate shared classroom access model.
-- Only the two confirmed manager accounts can mutate shared content.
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
insert into private.studymate_manager_emails(email)
values ('mviruss55@icloud.com'), ('mohamedyaan99@gmail.com')
on conflict (email) do nothing;
delete from private.studymate_manager_emails where email not in ('mviruss55@icloud.com','mohamedyaan99@gmail.com');

create or replace function private.is_studymate_manager()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.users u
    join private.studymate_manager_emails m on m.email = lower(u.email)
    where u.id = (select auth.uid()) and u.confirmed_at is not null
  );
$$;
revoke all on function private.is_studymate_manager() from public, anon;
grant execute on function private.is_studymate_manager() to authenticated;
create or replace function public.is_studymate_manager()
returns boolean language sql stable security invoker set search_path = ''
as $$ select private.is_studymate_manager(); $$;
revoke all on function public.is_studymate_manager() from public, anon;
grant execute on function public.is_studymate_manager() to authenticated;

drop policy if exists courses_owner_all on public.courses;
drop policy if exists course_materials_owner_all on public.course_materials;
drop policy if exists assignments_owner_all on public.assignments;
drop policy if exists master_notes_owner_all on public.master_notes;

-- Each content table is public-read and manager-write.
do $$
declare t text;
begin
  foreach t in array array['courses','course_materials','assignments','master_notes'] loop
    execute format('drop policy if exists %I on public.%I', t || '_public_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_manager_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_authenticated_public_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_manager_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_manager_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_manager_delete', t);
    execute format('create policy %I on public.%I for select to anon using (true)', t || '_public_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (true)', t || '_authenticated_public_read', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select private.is_studymate_manager()) and (auth.jwt() ->> ''client_id'') is null)', t || '_manager_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select private.is_studymate_manager()) and (auth.jwt() ->> ''client_id'') is null)', t || '_manager_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select private.is_studymate_manager()) and (auth.jwt() ->> ''client_id'') is null) with check ((select private.is_studymate_manager()) and (auth.jwt() ->> ''client_id'') is null)', t || '_manager_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select private.is_studymate_manager()) and (auth.jwt() ->> ''client_id'') is null)', t || '_manager_delete', t);
  end loop;
end $$;

drop policy if exists tutorials_public_read on public.tutorials;
drop policy if exists tutorials_manager_read on public.tutorials;
drop policy if exists tutorials_authenticated_public_read on public.tutorials;
create policy tutorials_public_read on public.tutorials for select to anon using (true);
create policy tutorials_authenticated_public_read on public.tutorials for select to authenticated using (true);
create policy tutorials_manager_read on public.tutorials for select to authenticated using ((select private.is_studymate_manager()) and (auth.jwt() ->> 'client_id') is null);

grant select on public.courses, public.course_materials, public.assignments, public.master_notes to anon;
revoke all on public.assignments from anon;
grant select (id,course_id,moodle_assignment_id,title,description,due_at,status,source_updated_at,created_at,updated_at,source_material_id) on public.assignments to anon;
revoke all on public.course_materials from anon;
grant select (id,course_id,moodle_resource_id,title,material_type,week_label,source_url,content_text,modified_at_source,created_at,updated_at,processing_status) on public.course_materials to anon;
revoke all on public.courses from anon;
grant select (id,moodle_course_id,course_code,title,description,source,last_synced_at,created_at,updated_at) on public.courses to anon;
revoke all on public.master_notes from anon;
grant select (id,course_id,title,body,revision,created_at,updated_at) on public.master_notes to anon;
grant select (id,course_id,moodle_module_id,title,week_label,instructions,due_at,status,created_at,updated_at) on public.tutorials to anon;

revoke select on public.assignments from authenticated;
grant select (id,user_id,course_id,moodle_assignment_id,title,description,due_at,status,source_updated_at,created_at,updated_at,source_material_id) on public.assignments to authenticated;
revoke select on public.course_materials from authenticated;
grant select (id,user_id,course_id,moodle_resource_id,title,material_type,week_label,source_url,content_text,content_hash,modified_at_source,created_at,updated_at,processing_status,processing_error,detected_metadata) on public.course_materials to authenticated;
revoke select on public.courses from authenticated;
grant select (id,user_id,moodle_course_id,course_code,title,description,source,last_synced_at,created_at,updated_at) on public.courses to authenticated;
revoke select on public.master_notes from authenticated;
grant select (id,user_id,course_id,title,body,revision,created_at,updated_at) on public.master_notes to authenticated;
revoke select on public.tutorials from authenticated;
grant select (id,user_id,course_id,moodle_module_id,title,week_label,instructions,due_at,status,created_at,updated_at) on public.tutorials to authenticated;

create table if not exists private.studymate_public_rate_limits (
  fingerprint text primary key, window_started_at timestamptz not null,
  request_count integer not null check (request_count >= 0)
);
alter table private.studymate_public_rate_limits enable row level security;
revoke all on private.studymate_public_rate_limits from public, anon, authenticated;
create or replace function public.consume_studymate_public_quota(
  p_fingerprint text, p_limit integer default 12, p_window_seconds integer default 3600
)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare allowed boolean;
begin
  if p_fingerprint !~ '^[a-f0-9]{64}$' or p_limit < 1 or p_limit > 200
     or p_window_seconds < 60 or p_window_seconds > 86400 then return false; end if;
  delete from private.studymate_public_rate_limits where window_started_at < now() - interval '2 days';
  insert into private.studymate_public_rate_limits(fingerprint,window_started_at,request_count)
    values (p_fingerprint,now(),1)
  on conflict (fingerprint) do update
    set window_started_at = case when private.studymate_public_rate_limits.window_started_at
      < now() - make_interval(secs => p_window_seconds) then now()
      else private.studymate_public_rate_limits.window_started_at end,
    request_count = case when private.studymate_public_rate_limits.window_started_at
      < now() - make_interval(secs => p_window_seconds) then 1
      else private.studymate_public_rate_limits.request_count + 1 end;
  select request_count <= p_limit into allowed from private.studymate_public_rate_limits
    where fingerprint = p_fingerprint;
  return coalesce(allowed,false);
end;
$$;
revoke all on function public.consume_studymate_public_quota(text,integer,integer) from public;
grant execute on function public.consume_studymate_public_quota(text,integer,integer) to anon, authenticated;
