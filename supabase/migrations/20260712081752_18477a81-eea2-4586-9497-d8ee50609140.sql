
-- N-1: Escalation dedup keyed on client IP + reason as well as session_id.
-- Attacker can rotate session_id (client-random UUID) to defeat the existing
-- 60s dedup; adding IP-scoped dedup closes that loophole.
CREATE OR REPLACE FUNCTION public.create_escalation(
  _widget_key text,
  _session_id uuid,
  _reason text,
  _sentiment double precision,
  _transcript_excerpt text,
  _visitor_name text DEFAULT NULL::text,
  _visitor_email text DEFAULT NULL::text,
  _client_ip text DEFAULT NULL::text
)
RETURNS TABLE(id uuid, workspace_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  ws_id uuid;
  new_id uuid;
  existing_id uuid;
  safe_reason text := LEFT(COALESCE(_reason,''), 500);
  safe_ip text := NULLIF(LEFT(COALESCE(_client_ip,''), 64), '');
BEGIN
  SELECT w.id INTO ws_id FROM public.workspaces w WHERE w.widget_key = _widget_key;
  IF ws_id IS NULL THEN RETURN; END IF;

  -- Dedup by session_id
  IF _session_id IS NOT NULL THEN
    SELECT e.id INTO existing_id
      FROM public.escalation_alerts e
     WHERE e.workspace_id = ws_id
       AND e.session_id = _session_id
       AND e.reason = safe_reason
       AND e.created_at > now() - interval '60 seconds'
     ORDER BY e.created_at DESC
     LIMIT 1;
    IF existing_id IS NOT NULL THEN
      RETURN QUERY SELECT existing_id, ws_id;
      RETURN;
    END IF;
  END IF;

  -- N-1: Dedup by client IP + reason (defeats session_id rotation attack).
  -- 60s window per (workspace, ip, reason).
  IF safe_ip IS NOT NULL THEN
    SELECT e.id INTO existing_id
      FROM public.escalation_alerts e
     WHERE e.workspace_id = ws_id
       AND e.client_ip = safe_ip
       AND e.reason = safe_reason
       AND e.created_at > now() - interval '60 seconds'
     ORDER BY e.created_at DESC
     LIMIT 1;
    IF existing_id IS NOT NULL THEN
      RETURN QUERY SELECT existing_id, ws_id;
      RETURN;
    END IF;
  END IF;

  INSERT INTO public.escalation_alerts (
    workspace_id, session_id, reason, sentiment, transcript_excerpt,
    visitor_name, visitor_email, client_ip
  )
  VALUES (
    ws_id, _session_id, safe_reason, _sentiment,
    LEFT(COALESCE(_transcript_excerpt,''), 8000),
    LEFT(COALESCE(_visitor_name,''), 200),
    LEFT(COALESCE(_visitor_email,''), 320),
    safe_ip
  )
  RETURNING escalation_alerts.id INTO new_id;
  RETURN QUERY SELECT new_id, ws_id;
END;
$function$;

-- Add client_ip column if not present (safe idempotent add).
ALTER TABLE public.escalation_alerts
  ADD COLUMN IF NOT EXISTS client_ip text;

-- Index accelerates the new IP+reason dedup lookup window.
CREATE INDEX IF NOT EXISTS escalation_alerts_ip_dedup_idx
  ON public.escalation_alerts (workspace_id, client_ip, reason, created_at DESC);
