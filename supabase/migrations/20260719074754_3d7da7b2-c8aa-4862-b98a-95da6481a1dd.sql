
-- Restrict widget_settings secret columns from regular members.
-- Column-level privilege revoke: RLS row policy still lets members read their workspace row,
-- but PostgREST will error/omit these secret columns when the caller is not admin.
-- Admin-facing server functions use the service role client, which bypasses these grants.

REVOKE SELECT (widget_signing_secret, lead_webhook_secret, slack_webhook_url)
  ON public.widget_settings FROM authenticated;

REVOKE SELECT (widget_signing_secret, lead_webhook_secret, slack_webhook_url)
  ON public.widget_settings FROM anon;
