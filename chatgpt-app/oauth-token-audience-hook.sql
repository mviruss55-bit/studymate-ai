-- OAuth access-token audience hook for the StudyMate MCP resource.
-- This function is inert until selected as the Custom Access Token Hook in
-- Supabase Auth > Hooks. It preserves normal browser tokens unchanged.
-- Supabase OAuth-server tokens include a client_id claim; for those tokens,
-- set aud to the exact protected MCP resource URI required by ChatGPT.

create or replace function public.studymate_oauth_access_token_hook(event jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $
declare
  claims jsonb;
begin
  claims := event -> 'claims';

  if claims is null or jsonb_typeof(claims) <> 'object' then
    raise exception 'Custom access token hook received invalid claims';
  end if;

  if claims ? 'client_id' then
    claims := jsonb_set(
      claims,
      '{aud}',
      to_jsonb('https://jjauutcqysriuqgjtdjt.supabase.co/functions/v1/mcp'::text),
      true
    );
  end if;

  return jsonb_build_object('claims', claims);
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.studymate_oauth_access_token_hook(jsonb) to supabase_auth_admin;
revoke all on function public.studymate_oauth_access_token_hook(jsonb) from public, anon, authenticated;
