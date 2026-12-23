BEGIN;

-- Background Web Push subscription registry. Private endpoints/keys are
-- accessible only to the trusted server-side service role.
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS public.studymate_push_subscriptions (
  endpoint_hash text PRIMARY KEY CHECK (endpoint_hash ~ '^[a-f0-9]{64}$'),
  device_id_hash text NOT NULL CHECK (device_id_hash ~ '^[a-f0-9]{64}$'),
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS studymate_push_subscriptions_device_idx
  ON public.studymate_push_subscriptions(device_id_hash);
ALTER TABLE public.studymate_push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.studymate_push_subscriptions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.studymate_push_subscriptions TO service_role;

CREATE TABLE IF NOT EXISTS public.studymate_push_deliveries (
  assignment_id uuid NOT NULL REFERENCES public.assignments(id) ON DELETE CASCADE,
  endpoint_hash text NOT NULL REFERENCES public.studymate_push_subscriptions(endpoint_hash) ON DELETE CASCADE,
  due_at timestamptz NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (assignment_id, endpoint_hash, due_at)
);
ALTER TABLE public.studymate_push_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.studymate_push_deliveries FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.studymate_push_deliveries TO service_role;

-- Only the service role may read the encrypted VAPID and cron secrets from Vault.
CREATE OR REPLACE FUNCTION public.studymate_get_push_config()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'vapid_private_key',
    (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'studymate_push_vapid_private_key' LIMIT 1),
    'cron_secret',
    (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'studymate_push_cron_secret' LIMIT 1)
  );
$$;
REVOKE ALL ON FUNCTION public.studymate_get_push_config() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.studymate_get_push_config() TO service_role;

-- Run once an hour. HMAC is calculated inside Postgres from the Vault secret;
-- the secret itself is never placed in pg_net's HTTP request queue.
DO $$
DECLARE
  existing_job_id bigint;
BEGIN
  SELECT jobid INTO existing_job_id
  FROM cron.job
  WHERE jobname = 'studymate-push-dispatch';

  IF existing_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(existing_job_id);
  END IF;

  PERFORM cron.schedule(
    'studymate-push-dispatch',
    '0 * * * *',
    $job$
      WITH request AS (
        SELECT
          '{"action": "dispatch"}'::jsonb AS body,
          extract(epoch FROM clock_timestamp())::bigint::text AS request_timestamp,
          (SELECT decrypted_secret FROM vault.decrypted_secrets
           WHERE name = 'studymate_push_cron_secret' LIMIT 1) AS signing_secret
      )
      SELECT net.http_post(
        url := 'https://jjauutcqysriuqgjtdjt.supabase.co/functions/v1/studymate-push',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'apikey', 'sb_publishable_rpAiWZn_-ZUfC69LLekbqw_lGuZpb7u',
          'x-studymate-timestamp', request_timestamp,
          'x-studymate-signature',
            encode(
              extensions.hmac(
                convert_to(request_timestamp || '.' || body::text, 'UTF8'),
                convert_to(signing_secret, 'UTF8'),
                'sha256'
              ),
              'hex'
            )
        ),
        body := body,
        timeout_milliseconds := 20000
      )
      FROM request
      WHERE signing_secret IS NOT NULL
    $job$
  );
END
$$;

COMMIT;
