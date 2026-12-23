BEGIN;

ALTER POLICY assignments_authenticated_read ON public.assignments
  USING (((SELECT auth.jwt()) ->> 'client_id') IS NULL OR (SELECT auth.uid()) = user_id);
ALTER POLICY course_materials_authenticated_read ON public.course_materials
  USING (((SELECT auth.jwt()) ->> 'client_id') IS NULL OR (SELECT auth.uid()) = user_id);
ALTER POLICY courses_authenticated_read ON public.courses
  USING (((SELECT auth.jwt()) ->> 'client_id') IS NULL OR (SELECT auth.uid()) = user_id);
ALTER POLICY master_notes_authenticated_read ON public.master_notes
  USING (((SELECT auth.jwt()) ->> 'client_id') IS NULL OR (SELECT auth.uid()) = user_id);
ALTER POLICY tutorials_authenticated_read ON public.tutorials
  USING (((SELECT auth.jwt()) ->> 'client_id') IS NULL OR (SELECT auth.uid()) = user_id);

ALTER POLICY profiles_owner_insert ON public.profiles
  WITH CHECK ((SELECT auth.uid()) = id AND ((SELECT auth.jwt()) ->> 'client_id') IS NULL);
ALTER POLICY profiles_owner_update ON public.profiles
  USING ((SELECT auth.uid()) = id AND ((SELECT auth.jwt()) ->> 'client_id') IS NULL)
  WITH CHECK ((SELECT auth.uid()) = id AND ((SELECT auth.jwt()) ->> 'client_id') IS NULL);
ALTER POLICY profiles_owner_delete ON public.profiles
  USING ((SELECT auth.uid()) = id AND ((SELECT auth.jwt()) ->> 'client_id') IS NULL);

ALTER POLICY tutorials_owner_insert ON public.tutorials
  WITH CHECK ((SELECT auth.uid()) = user_id AND ((SELECT auth.jwt()) ->> 'client_id') IS NULL);
ALTER POLICY tutorials_owner_update ON public.tutorials
  USING ((SELECT auth.uid()) = user_id AND ((SELECT auth.jwt()) ->> 'client_id') IS NULL)
  WITH CHECK ((SELECT auth.uid()) = user_id AND ((SELECT auth.jwt()) ->> 'client_id') IS NULL);
ALTER POLICY tutorials_owner_delete ON public.tutorials
  USING ((SELECT auth.uid()) = user_id AND ((SELECT auth.jwt()) ->> 'client_id') IS NULL);

COMMIT;
