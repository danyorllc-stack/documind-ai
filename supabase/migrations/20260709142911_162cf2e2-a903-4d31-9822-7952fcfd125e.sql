ALTER TABLE public.escalation_alerts
  ADD COLUMN IF NOT EXISTS email_delivered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS email_error TEXT;

CREATE OR REPLACE FUNCTION public.mark_escalation_email(_id uuid, _success boolean, _error text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.escalation_alerts
  SET email_delivered_at = CASE WHEN _success THEN now() ELSE email_delivered_at END,
      email_error = CASE WHEN _success THEN NULL ELSE _error END
  WHERE id = _id;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_escalation_email(uuid, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_escalation_email(uuid, boolean, text) TO service_role;