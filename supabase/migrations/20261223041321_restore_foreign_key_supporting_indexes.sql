-- PostgreSQL does not count internal foreign-key enforcement probes in
-- pg_stat_user_indexes. Preserve indexes on referencing columns to avoid
-- sequential scans when parent rows are updated or deleted.
create index if not exists note_updates_course_id_idx
  on public.note_updates using btree (course_id);
create index if not exists note_updates_master_notes_id_idx
  on public.note_updates using btree (master_notes_id);
create index if not exists note_updates_source_material_id_idx
  on public.note_updates using btree (source_material_id);
create index if not exists study_tasks_course_id_idx
  on public.study_tasks using btree (course_id);
create index if not exists tasks_user_due_idx
  on public.study_tasks using btree (user_id, due_at);
create index if not exists sync_events_course_id_idx
  on public.sync_events using btree (course_id);
create index if not exists sync_events_user_created_idx
  on public.sync_events using btree (user_id, created_at desc);
