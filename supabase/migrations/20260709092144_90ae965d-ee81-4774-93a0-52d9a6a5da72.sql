
-- C1: Remove privilege escalation path on workspace_members
DROP POLICY IF EXISTS "admins can add members" ON public.workspace_members;
CREATE POLICY "admins add members" ON public.workspace_members
  FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_admin(workspace_id, auth.uid()));

-- C2: Remove anon read of widget_actions (leaks webhook_url/webhook_secret)
DROP POLICY IF EXISTS "Public read enabled actions" ON public.widget_actions;

-- Safe public listing RPC for widget actions
CREATE OR REPLACE FUNCTION public.list_widget_actions_public(_widget_key text)
RETURNS TABLE (
  id uuid, kind text, label text, description text, url text,
  fields jsonb, trigger_phrases text[], always_show boolean, priority int
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT a.id, a.kind::text, a.label, a.description, a.url,
         a.fields, a.trigger_phrases, a.always_show, a.priority
  FROM public.widget_actions a
  JOIN public.workspaces w ON w.id = a.workspace_id
  WHERE w.widget_key = _widget_key AND a.enabled = true
  ORDER BY a.priority DESC;
$$;
REVOKE ALL ON FUNCTION public.list_widget_actions_public(text) FROM public;
GRANT EXECUTE ON FUNCTION public.list_widget_actions_public(text) TO anon, authenticated;

-- C3: Split widget context — safe public subset + lock full one to server only
CREATE OR REPLACE FUNCTION public.get_widget_public_context(_widget_key text)
RETURNS TABLE (
  workspace_id uuid, bot_name text, greeting_message text, primary_color text,
  voice_enabled boolean, voice_id text, escalation_enabled boolean,
  lead_capture_enabled boolean, allowed_origins text[]
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT w.id, s.bot_name, s.greeting_message, s.primary_color,
         s.voice_enabled, s.voice_id, s.escalation_enabled,
         s.lead_capture_enabled, s.allowed_origins
  FROM public.workspaces w
  JOIN public.widget_settings s ON s.workspace_id = w.id
  WHERE w.widget_key = _widget_key;
$$;
REVOKE ALL ON FUNCTION public.get_widget_public_context(text) FROM public;
GRANT EXECUTE ON FUNCTION public.get_widget_public_context(text) TO anon, authenticated;

-- Lock down the sensitive one so only service_role (server routes) can call it
REVOKE EXECUTE ON FUNCTION public.get_widget_context(text) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.get_widget_context(text) TO service_role;
