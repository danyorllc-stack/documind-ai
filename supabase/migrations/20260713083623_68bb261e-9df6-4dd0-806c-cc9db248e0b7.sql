
-- 1) Pin search_path on the 4 remaining SECURITY DEFINER helpers
ALTER FUNCTION public.delete_email(text, bigint) SET search_path = pgmq, public;
ALTER FUNCTION public.enqueue_email(text, jsonb) SET search_path = pgmq, public;
ALTER FUNCTION public.move_to_dlq(text, text, bigint, jsonb) SET search_path = pgmq, public;
ALTER FUNCTION public.read_email_batch(text, integer, integer) SET search_path = pgmq, public;

-- 2) Column-level revoke on secret columns.
-- Any read/write of these columns must go through server-side admin code.
REVOKE SELECT (webhook_secret), INSERT (webhook_secret), UPDATE (webhook_secret)
  ON public.widget_actions FROM anon, authenticated;

REVOKE SELECT (lead_webhook_secret, slack_webhook_url),
       INSERT (lead_webhook_secret, slack_webhook_url),
       UPDATE (lead_webhook_secret, slack_webhook_url)
  ON public.widget_settings FROM anon, authenticated;

-- service_role keeps full access implicitly (BYPASSRLS + column privileges)
GRANT SELECT (webhook_secret), INSERT (webhook_secret), UPDATE (webhook_secret)
  ON public.widget_actions TO service_role;
GRANT SELECT (lead_webhook_secret, slack_webhook_url),
      INSERT (lead_webhook_secret, slack_webhook_url),
      UPDATE (lead_webhook_secret, slack_webhook_url)
  ON public.widget_settings TO service_role;
