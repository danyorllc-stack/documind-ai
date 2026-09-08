
DROP FUNCTION IF EXISTS public.get_widget_context(text);

ALTER TABLE public.widget_settings
  ADD COLUMN IF NOT EXISTS slack_webhook_url text,
  ADD COLUMN IF NOT EXISTS escalation_email text,
  ADD COLUMN IF NOT EXISTS escalation_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sentiment_threshold float NOT NULL DEFAULT -0.3,
  ADD COLUMN IF NOT EXISTS voice_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS voice_id text NOT NULL DEFAULT 'alloy';

ALTER TABLE public.visitor_chats
  ADD COLUMN IF NOT EXISTS sentiment float,
  ADD COLUMN IF NOT EXISTS escalated boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.widget_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('booking','link','webhook','form')),
  label text NOT NULL,
  description text,
  url text,
  webhook_url text,
  webhook_secret text,
  fields jsonb NOT NULL DEFAULT '[]'::jsonb,
  trigger_phrases text[] NOT NULL DEFAULT ARRAY[]::text[],
  always_show boolean NOT NULL DEFAULT false,
  priority integer NOT NULL DEFAULT 0,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.widget_actions TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.widget_actions TO authenticated;
GRANT ALL ON public.widget_actions TO service_role;

ALTER TABLE public.widget_actions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read enabled actions"
  ON public.widget_actions FOR SELECT TO anon, authenticated
  USING (enabled = true);

CREATE POLICY "Members manage actions"
  ON public.widget_actions FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.workspace_members m WHERE m.workspace_id = widget_actions.workspace_id AND m.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.workspace_members m WHERE m.workspace_id = widget_actions.workspace_id AND m.user_id = auth.uid()));

CREATE INDEX IF NOT EXISTS idx_widget_actions_ws ON public.widget_actions(workspace_id, enabled, priority DESC);

CREATE TRIGGER widget_actions_updated_at
  BEFORE UPDATE ON public.widget_actions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.widget_action_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  action_id uuid REFERENCES public.widget_actions(id) ON DELETE SET NULL,
  session_id uuid,
  kind text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  webhook_delivered_at timestamptz,
  webhook_error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.widget_action_events TO authenticated;
GRANT ALL ON public.widget_action_events TO service_role;
ALTER TABLE public.widget_action_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members read action events"
  ON public.widget_action_events FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.workspace_members m WHERE m.workspace_id = widget_action_events.workspace_id AND m.user_id = auth.uid()));

CREATE INDEX IF NOT EXISTS idx_action_events_ws ON public.widget_action_events(workspace_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.escalation_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  session_id uuid,
  reason text NOT NULL,
  sentiment float,
  transcript_excerpt text,
  visitor_email text,
  visitor_name text,
  slack_delivered_at timestamptz,
  slack_error text,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, UPDATE ON public.escalation_alerts TO authenticated;
GRANT ALL ON public.escalation_alerts TO service_role;
ALTER TABLE public.escalation_alerts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members read escalations"
  ON public.escalation_alerts FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.workspace_members m WHERE m.workspace_id = escalation_alerts.workspace_id AND m.user_id = auth.uid()));

CREATE POLICY "Members resolve escalations"
  ON public.escalation_alerts FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.workspace_members m WHERE m.workspace_id = escalation_alerts.workspace_id AND m.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.workspace_members m WHERE m.workspace_id = escalation_alerts.workspace_id AND m.user_id = auth.uid()));

CREATE INDEX IF NOT EXISTS idx_escalations_ws ON public.escalation_alerts(workspace_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.get_widget_context(_widget_key text)
RETURNS TABLE(
  workspace_id uuid, bot_name text, greeting_message text, primary_color text, ai_system_prompt text,
  lead_capture_enabled boolean, lead_webhook_url text, lead_webhook_secret text, qualification_prompt text,
  allowed_origins text[], unanswered_threshold float,
  slack_webhook_url text, escalation_email text, escalation_enabled boolean, sentiment_threshold float,
  voice_enabled boolean, voice_id text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT w.id, s.bot_name, s.greeting_message, s.primary_color, s.ai_system_prompt,
         s.lead_capture_enabled, s.lead_webhook_url, s.lead_webhook_secret,
         s.qualification_prompt, s.allowed_origins, s.unanswered_threshold,
         s.slack_webhook_url, s.escalation_email, s.escalation_enabled,
         s.sentiment_threshold, s.voice_enabled, s.voice_id
  FROM public.workspaces w
  JOIN public.widget_settings s ON s.workspace_id = w.id
  WHERE w.widget_key = _widget_key;
$$;

REVOKE ALL ON FUNCTION public.get_widget_context(text) FROM PUBLIC, authenticated;
GRANT EXECUTE ON FUNCTION public.get_widget_context(text) TO anon, service_role;

DROP FUNCTION IF EXISTS public.log_visitor_chat(text, text, text, jsonb, uuid, boolean, float);

CREATE OR REPLACE FUNCTION public.log_visitor_chat(
  _widget_key text, _visitor_message text, _ai_response text, _citations jsonb,
  _session_id uuid DEFAULT NULL, _was_unanswered boolean DEFAULT false, _confidence float DEFAULT NULL,
  _sentiment float DEFAULT NULL, _escalated boolean DEFAULT false
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE ws_id UUID;
BEGIN
  SELECT id INTO ws_id FROM public.workspaces WHERE widget_key = _widget_key;
  IF ws_id IS NULL THEN RETURN; END IF;
  INSERT INTO public.visitor_chats (workspace_id, visitor_message, ai_response, citations, session_id, was_unanswered, confidence, sentiment, escalated)
  VALUES (ws_id, _visitor_message, _ai_response, _citations, _session_id, _was_unanswered, _confidence, _sentiment, _escalated);
END;
$$;

REVOKE ALL ON FUNCTION public.log_visitor_chat(text, text, text, jsonb, uuid, boolean, float, float, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_visitor_chat(text, text, text, jsonb, uuid, boolean, float, float, boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.create_escalation(
  _widget_key text, _session_id uuid, _reason text, _sentiment float, _transcript_excerpt text,
  _visitor_name text DEFAULT NULL, _visitor_email text DEFAULT NULL
) RETURNS TABLE(id uuid, workspace_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE ws_id uuid; new_id uuid;
BEGIN
  SELECT w.id INTO ws_id FROM public.workspaces w WHERE w.widget_key = _widget_key;
  IF ws_id IS NULL THEN RETURN; END IF;
  INSERT INTO public.escalation_alerts (workspace_id, session_id, reason, sentiment, transcript_excerpt, visitor_name, visitor_email)
  VALUES (ws_id, _session_id, _reason, _sentiment, _transcript_excerpt, _visitor_name, _visitor_email)
  RETURNING escalation_alerts.id INTO new_id;
  RETURN QUERY SELECT new_id, ws_id;
END;
$$;
REVOKE ALL ON FUNCTION public.create_escalation(text, uuid, text, float, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_escalation(text, uuid, text, float, text, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.mark_escalation_slack(_id uuid, _success boolean, _error text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  UPDATE public.escalation_alerts
  SET slack_delivered_at = CASE WHEN _success THEN now() ELSE slack_delivered_at END,
      slack_error = CASE WHEN _success THEN NULL ELSE _error END
  WHERE id = _id;
END;
$$;
REVOKE ALL ON FUNCTION public.mark_escalation_slack(uuid, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_escalation_slack(uuid, boolean, text) TO service_role;

CREATE OR REPLACE FUNCTION public.log_action_event(
  _widget_key text, _action_id uuid, _session_id uuid, _kind text, _payload jsonb
) RETURNS TABLE(id uuid, workspace_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE ws_id uuid; new_id uuid;
BEGIN
  SELECT w.id INTO ws_id FROM public.workspaces w WHERE w.widget_key = _widget_key;
  IF ws_id IS NULL THEN RETURN; END IF;
  INSERT INTO public.widget_action_events (workspace_id, action_id, session_id, kind, payload)
  VALUES (ws_id, _action_id, _session_id, _kind, _payload)
  RETURNING widget_action_events.id INTO new_id;
  RETURN QUERY SELECT new_id, ws_id;
END;
$$;
REVOKE ALL ON FUNCTION public.log_action_event(text, uuid, uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_action_event(text, uuid, uuid, text, jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.mark_action_event_delivery(_id uuid, _success boolean, _error text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  UPDATE public.widget_action_events
  SET webhook_delivered_at = CASE WHEN _success THEN now() ELSE webhook_delivered_at END,
      webhook_error = CASE WHEN _success THEN NULL ELSE _error END
  WHERE id = _id;
END;
$$;
REVOKE ALL ON FUNCTION public.mark_action_event_delivery(uuid, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_action_event_delivery(uuid, boolean, text) TO service_role;
