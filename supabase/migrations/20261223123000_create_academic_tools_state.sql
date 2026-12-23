-- Per-browser StudyMate academic workspace state.
-- This table stores personal practice data and drafts without exposing them
-- through the public Supabase Data API. Reads/writes go through the service
-- role inside studymate-academic-tools after validating the opaque client UUID.
create table if not exists public.studymate_academic_tool_state (
  client_id uuid not null,
  tool_key text not null check (tool_key in ('companion', 'quiz', 'planner', 'writing')),
  scope_key text not null default 'global',
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (client_id, tool_key, scope_key),
  constraint studymate_academic_tool_payload_size
    check (pg_column_size(payload) <= 200000)
);

alter table public.studymate_academic_tool_state enable row level security;

drop policy if exists studymate_academic_tool_state_service_only
  on public.studymate_academic_tool_state;

create policy studymate_academic_tool_state_service_only
  on public.studymate_academic_tool_state
  for all to anon, authenticated
  using (false)
  with check (false);

revoke all on public.studymate_academic_tool_state from public, anon, authenticated;
grant all on public.studymate_academic_tool_state to service_role;

comment on table public.studymate_academic_tool_state is
  'Per-browser private StudyMate learning tool state: quiz attempts, study plans, companion history and writing drafts. Access only via the academic tools Edge Function.';
