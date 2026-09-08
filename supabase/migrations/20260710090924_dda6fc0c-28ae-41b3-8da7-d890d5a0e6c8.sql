
ALTER TABLE public.widget_settings
  ADD COLUMN IF NOT EXISTS hide_branding boolean NOT NULL DEFAULT false;

DROP FUNCTION IF EXISTS public.get_widget_public_context(text);

CREATE OR REPLACE FUNCTION public.get_widget_public_context(_widget_key text)
RETURNS TABLE (
  workspace_id uuid, bot_name text, greeting_message text, primary_color text,
  voice_enabled boolean, voice_id text, escalation_enabled boolean,
  lead_capture_enabled boolean, allowed_origins text[], hide_branding boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT w.id, s.bot_name, s.greeting_message, s.primary_color,
         s.voice_enabled, s.voice_id, s.escalation_enabled,
         s.lead_capture_enabled, s.allowed_origins, s.hide_branding
  FROM public.workspaces w
  JOIN public.widget_settings s ON s.workspace_id = w.id
  WHERE w.widget_key = _widget_key;
$$;
REVOKE ALL ON FUNCTION public.get_widget_public_context(text) FROM public;
GRANT EXECUTE ON FUNCTION public.get_widget_public_context(text) TO anon, authenticated;
