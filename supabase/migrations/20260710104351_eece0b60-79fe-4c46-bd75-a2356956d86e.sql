ALTER TABLE public.widget_settings
  ADD COLUMN IF NOT EXISTS allowed_webhook_domains text[] NOT NULL DEFAULT '{}';

DROP FUNCTION IF EXISTS public.get_widget_context(text);

CREATE FUNCTION public.get_widget_context(_widget_key text)
 RETURNS TABLE(workspace_id uuid, bot_name text, greeting_message text, primary_color text, ai_system_prompt text, lead_capture_enabled boolean, lead_webhook_url text, lead_webhook_secret text, qualification_prompt text, allowed_origins text[], unanswered_threshold double precision, slack_webhook_url text, escalation_email text, escalation_enabled boolean, sentiment_threshold double precision, voice_enabled boolean, voice_id text, answer_cache_enabled boolean, cache_threshold double precision, allowed_webhook_domains text[])
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT w.id, s.bot_name, s.greeting_message, s.primary_color, s.ai_system_prompt,
         s.lead_capture_enabled, s.lead_webhook_url, s.lead_webhook_secret,
         s.qualification_prompt, s.allowed_origins, s.unanswered_threshold,
         s.slack_webhook_url, s.escalation_email, s.escalation_enabled,
         s.sentiment_threshold, s.voice_enabled, s.voice_id,
         s.answer_cache_enabled, s.cache_threshold, s.allowed_webhook_domains
  FROM public.workspaces w
  JOIN public.widget_settings s ON s.workspace_id = w.id
  WHERE w.widget_key = _widget_key;
$function$;