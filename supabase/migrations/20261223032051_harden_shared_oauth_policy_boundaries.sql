BEGIN;

-- Cache JWT claims once per statement instead of re-evaluating auth.jwt()
-- for every row checked by the RLS policy.
DO $wrap_auth_jwt$
DECLARE
  policy_row record;
  alter_sql text;
BEGIN
  FOR policy_row IN
    SELECT schemaname, tablename, policyname, qual, with_check
    FROM pg_policies
    WHERE schemaname IN ('public', 'storage')
      AND (
        COALESCE(qual, '') LIKE '%auth.jwt()%'
        OR COALESCE(with_check, '') LIKE '%auth.jwt()%'
      )
  LOOP
    alter_sql := format('ALTER POLICY %I ON %I.%I', policy_row.policyname, policy_row.schemaname, policy_row.tablename);
    IF policy_row.qual IS NOT NULL THEN
      alter_sql := alter_sql || format(' USING (%s)', replace(policy_row.qual, 'auth.jwt()', '(SELECT auth.jwt())'));
    END IF;
    IF policy_row.with_check IS NOT NULL THEN
      alter_sql := alter_sql || format(' WITH CHECK (%s)', replace(policy_row.with_check, 'auth.jwt()', '(SELECT auth.jwt())'));
    END IF;
    EXECUTE alter_sql;
  END LOOP;
END
$wrap_auth_jwt$;

-- Shared classroom rows remain readable to ordinary signed-in users.
-- OAuth access tokens (which carry client_id) are limited to rows owned
-- by the authenticated StudyMate account. Anonymous classroom reads remain
-- governed by the existing anon policies.
DO $shared_read_policies$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['assignments', 'course_materials', 'courses', 'master_notes']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', table_name || '_authenticated_public_read', table_name);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', table_name || '_manager_read', table_name);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', table_name || '_oauth_read_only', table_name);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING ((SELECT auth.jwt() ->> ''client_id'') IS NULL OR (SELECT auth.uid()) = user_id)',
      table_name || '_authenticated_read',
      table_name
    );
  END LOOP;

  DROP POLICY IF EXISTS tutorials_authenticated_public_read ON public.tutorials;
  DROP POLICY IF EXISTS tutorials_manager_read ON public.tutorials;
  DROP POLICY IF EXISTS tutorials_owner_all ON public.tutorials;
  CREATE POLICY tutorials_authenticated_read ON public.tutorials
    FOR SELECT TO authenticated
    USING ((SELECT auth.jwt() ->> 'client_id') IS NULL OR (SELECT auth.uid()) = user_id);
  CREATE POLICY tutorials_owner_insert ON public.tutorials
    FOR INSERT TO authenticated
    WITH CHECK ((SELECT auth.uid()) = user_id AND (SELECT auth.jwt() ->> 'client_id') IS NULL);
  CREATE POLICY tutorials_owner_update ON public.tutorials
    FOR UPDATE TO authenticated
    USING ((SELECT auth.uid()) = user_id AND (SELECT auth.jwt() ->> 'client_id') IS NULL)
    WITH CHECK ((SELECT auth.uid()) = user_id AND (SELECT auth.jwt() ->> 'client_id') IS NULL);
  CREATE POLICY tutorials_owner_delete ON public.tutorials
    FOR DELETE TO authenticated
    USING ((SELECT auth.uid()) = user_id AND (SELECT auth.jwt() ->> 'client_id') IS NULL);

  DROP POLICY IF EXISTS profiles_oauth_read_only ON public.profiles;
  DROP POLICY IF EXISTS profiles_owner_all ON public.profiles;
  CREATE POLICY profiles_authenticated_owner_read ON public.profiles
    FOR SELECT TO authenticated
    USING ((SELECT auth.uid()) = id);
  CREATE POLICY profiles_owner_insert ON public.profiles
    FOR INSERT TO authenticated
    WITH CHECK ((SELECT auth.uid()) = id AND (SELECT auth.jwt() ->> 'client_id') IS NULL);
  CREATE POLICY profiles_owner_update ON public.profiles
    FOR UPDATE TO authenticated
    USING ((SELECT auth.uid()) = id AND (SELECT auth.jwt() ->> 'client_id') IS NULL)
    WITH CHECK ((SELECT auth.uid()) = id AND (SELECT auth.jwt() ->> 'client_id') IS NULL);
  CREATE POLICY profiles_owner_delete ON public.profiles
    FOR DELETE TO authenticated
    USING ((SELECT auth.uid()) = id AND (SELECT auth.jwt() ->> 'client_id') IS NULL);
END
$shared_read_policies$;

-- This trigger function should not be a public RPC endpoint.
REVOKE EXECUTE ON FUNCTION public.sync_studymate_course_material_chunks() FROM PUBLIC, anon, authenticated;

CREATE INDEX IF NOT EXISTS studymate_course_chunks_user_id_idx
  ON public.studymate_course_chunks(user_id);

COMMIT;
