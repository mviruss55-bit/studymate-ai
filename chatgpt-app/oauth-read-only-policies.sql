-- StudyMate AI ChatGPT OAuth access boundary
-- Direct StudyMate browser sessions have no OAuth client_id and retain their
-- existing owner-scoped permissions. Supabase OAuth tokens carry client_id.
-- OAuth clients may SELECT only the tables used by the ChatGPT MCP tools.
-- They cannot write rows, access Moodle connection secrets, internal note
-- updates, study tasks, tutorials, sync events, or private Storage objects.

begin;

-- Keep existing direct-session access, but block OAuth-client writes.
alter policy assignments_owner_all on public.assignments
  using ((select auth.uid()) = user_id and (auth.jwt() ->> 'client_id') is null)
  with check ((select auth.uid()) = user_id and (auth.jwt() ->> 'client_id') is null);

alter policy course_materials_owner_all on public.course_materials
  using ((select auth.uid()) = user_id and (auth.jwt() ->> 'client_id') is null)
  with check ((select auth.uid()) = user_id and (auth.jwt() ->> 'client_id') is null);

alter policy courses_owner_all on public.courses
  using ((select auth.uid()) = user_id and (auth.jwt() ->> 'client_id') is null)
  with check ((select auth.uid()) = user_id and (auth.jwt() ->> 'client_id') is null);

alter policy master_notes_owner_all on public.master_notes
  using ((select auth.uid()) = user_id and (auth.jwt() ->> 'client_id') is null)
  with check ((select auth.uid()) = user_id and (auth.jwt() ->> 'client_id') is null);

alter policy profiles_owner_all on public.profiles
  using ((select auth.uid()) = id and (auth.jwt() ->> 'client_id') is null)
  with check ((select auth.uid()) = id and (auth.jwt() ->> 'client_id') is null);

alter policy moodle_connections_owner_all on public.moodle_connections
  using ((select auth.uid()) = user_id and (auth.jwt() ->> 'client_id') is null)
  with check ((select auth.uid()) = user_id and (auth.jwt() ->> 'client_id') is null);

alter policy note_updates_owner_all on public.note_updates
  using ((select auth.uid()) = user_id and (auth.jwt() ->> 'client_id') is null)
  with check ((select auth.uid()) = user_id and (auth.jwt() ->> 'client_id') is null);

alter policy study_tasks_owner_all on public.study_tasks
  using ((select auth.uid()) = user_id and (auth.jwt() ->> 'client_id') is null)
  with check ((select auth.uid()) = user_id and (auth.jwt() ->> 'client_id') is null);

alter policy sync_events_owner_all on public.sync_events
  using ((select auth.uid()) = user_id and (auth.jwt() ->> 'client_id') is null)
  with check ((select auth.uid()) = user_id and (auth.jwt() ->> 'client_id') is null);

alter policy tutorials_owner_all on public.tutorials
  using ((select auth.uid()) = user_id and (auth.jwt() ->> 'client_id') is null)
  with check ((select auth.uid()) = user_id and (auth.jwt() ->> 'client_id') is null);

-- Explicit read-only OAuth access to only the five MCP data sources.
create policy assignments_oauth_read_only on public.assignments
  for select to authenticated
  using ((select auth.uid()) = user_id and (auth.jwt() ->> 'client_id') is not null);

create policy course_materials_oauth_read_only on public.course_materials
  for select to authenticated
  using ((select auth.uid()) = user_id and (auth.jwt() ->> 'client_id') is not null);

create policy courses_oauth_read_only on public.courses
  for select to authenticated
  using ((select auth.uid()) = user_id and (auth.jwt() ->> 'client_id') is not null);

create policy master_notes_oauth_read_only on public.master_notes
  for select to authenticated
  using ((select auth.uid()) = user_id and (auth.jwt() ->> 'client_id') is not null);

create policy profiles_oauth_read_only on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id and (auth.jwt() ->> 'client_id') is not null);

-- MCP exposes extracted lecture text, not original uploaded files.
-- Keep all Storage object access exclusive to direct StudyMate sessions.
alter policy "StudyMate users can view their own files" on storage.objects
  using (
    bucket_id = 'studymate-files'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
    and (auth.jwt() ->> 'client_id') is null
  );

alter policy "StudyMate users can upload their own files" on storage.objects
  with check (
    bucket_id = 'studymate-files'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
    and (auth.jwt() ->> 'client_id') is null
  );

alter policy "StudyMate users can update their own files" on storage.objects
  using (
    bucket_id = 'studymate-files'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
    and (auth.jwt() ->> 'client_id') is null
  )
  with check (
    bucket_id = 'studymate-files'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
    and (auth.jwt() ->> 'client_id') is null
  );

alter policy "StudyMate users can delete their own files" on storage.objects
  using (
    bucket_id = 'studymate-files'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
    and (auth.jwt() ->> 'client_id') is null
  );

commit;
