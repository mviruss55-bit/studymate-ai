-- Retain active push endpoints up to 180 days after last sync and delivery history 90 days.
DO $$
DECLARE existing_job_id bigint;
BEGIN
  SELECT jobid INTO existing_job_id
  FROM cron.job
  WHERE jobname = 'studymate-push-retention-cleanup';

  IF existing_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(existing_job_id);
  END IF;

  PERFORM cron.schedule(
    'studymate-push-retention-cleanup',
    '15 3 * * *',
    $cleanup$
      DO $retention$
      BEGIN
        DELETE FROM public.studymate_push_subscriptions
        WHERE last_seen_at < now() - interval '180 days';

        DELETE FROM public.studymate_push_deliveries
        WHERE sent_at < now() - interval '90 days';
      END
      $retention$;
    $cleanup$
  );
END
$$;