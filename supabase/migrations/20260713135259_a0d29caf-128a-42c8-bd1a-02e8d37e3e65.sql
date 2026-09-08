-- Retention policy: automatic cleanup for privacy-minimization.
-- Removes visitor chats, escalation excerpts, and answer-cache entries older
-- than the configured window. Runs nightly via pg_cron (already in use for
-- the email queue). All deletes are idempotent and cascade-safe.

CREATE OR REPLACE FUNCTION public.enforce_data_retention()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Visitor chat transcripts: 90 days
  DELETE FROM public.visitor_chats
   WHERE created_at < now() - interval '90 days';

  -- Widget action events: 180 days
  DELETE FROM public.widget_action_events
   WHERE created_at < now() - interval '180 days';

  -- Escalation alerts already delivered: 180 days
  DELETE FROM public.escalation_alerts
   WHERE created_at < now() - interval '180 days'
     AND (email_delivered_at IS NOT NULL OR slack_delivered_at IS NOT NULL);

  -- Answer cache: expire entries not hit for 60 days
  DELETE FROM public.answer_cache
   WHERE COALESCE(last_hit_at, created_at) < now() - interval '60 days';

  -- Signup attempts (rate-limit ledger): 30 days
  DELETE FROM public.signup_attempts
   WHERE created_at < now() - interval '30 days';

  -- Login events: 365 days (needed for audit / anomaly)
  DELETE FROM public.user_login_events
   WHERE created_at < now() - interval '365 days';

  -- Turnstile replay guard: 1 day (Turnstile TTL ~5min)
  DELETE FROM public.turnstile_tokens_seen
   WHERE seen_at < now() - interval '1 day';

  -- Rate-limit buckets: 1 day
  DELETE FROM public.rate_limit_buckets
   WHERE created_at < now() - interval '1 day';
END;
$$;

REVOKE EXECUTE ON FUNCTION public.enforce_data_retention() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enforce_data_retention() TO service_role;

-- Schedule nightly at 03:15 UTC. Unschedule any prior run first for idempotency.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'enforce-data-retention') THEN
    PERFORM cron.unschedule('enforce-data-retention');
  END IF;
  PERFORM cron.schedule('enforce-data-retention', '15 3 * * *', $cron$SELECT public.enforce_data_retention();$cron$);
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Could not schedule retention job: %', SQLERRM;
END $$;