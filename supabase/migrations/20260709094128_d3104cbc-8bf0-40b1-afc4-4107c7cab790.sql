
-- C-01: Restrict proactive_nudges public read
DROP POLICY IF EXISTS "Public can read enabled nudges" ON public.proactive_nudges;

CREATE OR REPLACE FUNCTION public.list_widget_nudges_public(_widget_key text)
RETURNS TABLE(id uuid, title text, message text, trigger_type text, trigger_value integer, url_pattern text, cta_label text, cta_url text, priority integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT n.id, n.title, n.message, n.trigger_type::text, n.trigger_value, n.url_pattern,
         n.cta_label,
         CASE WHEN n.cta_url IS NULL THEN NULL
              WHEN n.cta_url ~* '^https?://' THEN n.cta_url
              ELSE NULL END,
         n.priority
  FROM public.proactive_nudges n
  JOIN public.workspaces w ON w.id = n.workspace_id
  WHERE w.widget_key = _widget_key AND n.enabled = true
  ORDER BY n.priority DESC;
$$;
REVOKE ALL ON FUNCTION public.list_widget_nudges_public(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_widget_nudges_public(text) TO anon, authenticated, service_role;

-- H-01: documents UPDATE needs WITH CHECK to prevent workspace hop
DROP POLICY IF EXISTS "members update documents" ON public.documents;
CREATE POLICY "members update documents" ON public.documents
  FOR UPDATE TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));

-- H-02: cap transcript size in create_escalation
CREATE OR REPLACE FUNCTION public.create_escalation(_widget_key text, _session_id uuid, _reason text, _sentiment double precision, _transcript_excerpt text, _visitor_name text DEFAULT NULL::text, _visitor_email text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, workspace_id uuid)
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE ws_id uuid; new_id uuid;
BEGIN
  SELECT w.id INTO ws_id FROM public.workspaces w WHERE w.widget_key = _widget_key;
  IF ws_id IS NULL THEN RETURN; END IF;
  INSERT INTO public.escalation_alerts (workspace_id, session_id, reason, sentiment, transcript_excerpt, visitor_name, visitor_email)
  VALUES (ws_id, _session_id, LEFT(COALESCE(_reason,''), 500), _sentiment,
          LEFT(COALESCE(_transcript_excerpt,''), 8000),
          LEFT(COALESCE(_visitor_name,''), 200),
          LEFT(COALESCE(_visitor_email,''), 320))
  RETURNING escalation_alerts.id INTO new_id;
  RETURN QUERY SELECT new_id, ws_id;
END;
$function$;

-- H-03: match_chunks_by_widget_key server-only (called via supabaseAdmin)
REVOKE EXECUTE ON FUNCTION public.match_chunks_by_widget_key(text, vector, integer) FROM anon, authenticated, PUBLIC;
GRANT EXECUTE ON FUNCTION public.match_chunks_by_widget_key(text, vector, integer) TO service_role;

-- get_widget_context already server-only. Ensure log_visitor_chat / create_escalation / upsert_widget_lead / mark_* server-only too (called from server routes via admin client).
REVOKE EXECUTE ON FUNCTION public.log_visitor_chat(text, text, text, jsonb, uuid, boolean, double precision, double precision, boolean) FROM anon, authenticated, PUBLIC;
GRANT EXECUTE ON FUNCTION public.log_visitor_chat(text, text, text, jsonb, uuid, boolean, double precision, double precision, boolean) TO service_role;
REVOKE EXECUTE ON FUNCTION public.create_escalation(text, uuid, text, double precision, text, text, text) FROM anon, authenticated, PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_escalation(text, uuid, text, double precision, text, text, text) TO service_role;
REVOKE EXECUTE ON FUNCTION public.upsert_widget_lead(text, uuid, text, text, text, text, text, integer) FROM anon, authenticated, PUBLIC;
GRANT EXECUTE ON FUNCTION public.upsert_widget_lead(text, uuid, text, text, text, text, text, integer) TO service_role;
REVOKE EXECUTE ON FUNCTION public.mark_lead_webhook(uuid, boolean, text) FROM anon, authenticated, PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_lead_webhook(uuid, boolean, text) TO service_role;
REVOKE EXECUTE ON FUNCTION public.mark_escalation_slack(uuid, boolean, text) FROM anon, authenticated, PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_escalation_slack(uuid, boolean, text) TO service_role;
REVOKE EXECUTE ON FUNCTION public.log_action_event(text, uuid, uuid, text, jsonb) FROM anon, authenticated, PUBLIC;
GRANT EXECUTE ON FUNCTION public.log_action_event(text, uuid, uuid, text, jsonb) TO service_role;
REVOKE EXECUTE ON FUNCTION public.mark_action_event_delivery(uuid, boolean, text) FROM anon, authenticated, PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_action_event_delivery(uuid, boolean, text) TO service_role;
REVOKE EXECUTE ON FUNCTION public.check_widget_rate_limit(text, text, integer, integer) FROM anon, authenticated, PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_widget_rate_limit(text, text, integer, integer) TO service_role;
