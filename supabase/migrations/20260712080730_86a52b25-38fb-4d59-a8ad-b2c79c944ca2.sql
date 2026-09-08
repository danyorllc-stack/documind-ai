-- F-3: Escalation dedup — within 60s, same widget + session_id + reason returns existing row instead of a new insert
CREATE OR REPLACE FUNCTION public.create_escalation(
  _widget_key text,
  _session_id uuid,
  _reason text,
  _sentiment double precision,
  _transcript_excerpt text,
  _visitor_name text DEFAULT NULL::text,
  _visitor_email text DEFAULT NULL::text
) RETURNS TABLE(id uuid, workspace_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  ws_id uuid;
  new_id uuid;
  existing_id uuid;
  safe_reason text := LEFT(COALESCE(_reason,''), 500);
BEGIN
  SELECT w.id INTO ws_id FROM public.workspaces w WHERE w.widget_key = _widget_key;
  IF ws_id IS NULL THEN RETURN; END IF;

  -- Dedup: same workspace + session_id + reason within last 60 seconds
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

  INSERT INTO public.escalation_alerts (workspace_id, session_id, reason, sentiment, transcript_excerpt, visitor_name, visitor_email)
  VALUES (ws_id, _session_id, safe_reason, _sentiment,
          LEFT(COALESCE(_transcript_excerpt,''), 8000),
          LEFT(COALESCE(_visitor_name,''), 200),
          LEFT(COALESCE(_visitor_email,''), 320))
  RETURNING escalation_alerts.id INTO new_id;
  RETURN QUERY SELECT new_id, ws_id;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.create_escalation(text, uuid, text, double precision, text, text, text) FROM anon, authenticated, PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_escalation(text, uuid, text, double precision, text, text, text) TO service_role;

-- Helpful index for dedup lookup
CREATE INDEX IF NOT EXISTS idx_escalations_session_dedup
  ON public.escalation_alerts(workspace_id, session_id, created_at DESC);