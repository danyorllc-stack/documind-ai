-- Fix 1: Revoke sensitive get_widget_context from anon/authenticated (was leaking slack_webhook_url, lead_webhook_secret, ai_system_prompt)
REVOKE EXECUTE ON FUNCTION public.get_widget_context(text) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.get_widget_context(text) TO service_role;

-- Fix 2: Also lock down other server-only RPCs that shouldn't be anon-callable
REVOKE EXECUTE ON FUNCTION public.log_visitor_chat(text, text, text, jsonb, uuid, boolean, double precision, double precision, boolean) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.log_visitor_chat(text, text, text, jsonb, uuid, boolean, double precision, double precision, boolean) TO service_role;

REVOKE EXECUTE ON FUNCTION public.cache_answer(uuid, text, vector, text, jsonb) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.cache_answer(uuid, text, vector, text, jsonb) TO service_role;

REVOKE EXECUTE ON FUNCTION public.bump_cache_hit(uuid) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.bump_cache_hit(uuid) TO service_role;

REVOKE EXECUTE ON FUNCTION public.match_cached_answer(uuid, vector, double precision) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.match_cached_answer(uuid, vector, double precision) TO service_role;

REVOKE EXECUTE ON FUNCTION public.create_escalation(text, uuid, text, double precision, text, text, text) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.create_escalation(text, uuid, text, double precision, text, text, text) TO service_role;

REVOKE EXECUTE ON FUNCTION public.log_action_event(text, uuid, uuid, text, jsonb) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.log_action_event(text, uuid, uuid, text, jsonb) TO service_role;

REVOKE EXECUTE ON FUNCTION public.mark_escalation_slack(uuid, boolean, text) FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.mark_escalation_email(uuid, boolean, text) FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.mark_action_event_delivery(uuid, boolean, text) FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.mark_lead_webhook(uuid, boolean, text) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.mark_escalation_slack(uuid, boolean, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.mark_escalation_email(uuid, boolean, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.mark_action_event_delivery(uuid, boolean, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.mark_lead_webhook(uuid, boolean, text) TO service_role;

REVOKE EXECUTE ON FUNCTION public.check_widget_rate_limit(text, text, integer, integer) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.check_widget_rate_limit(text, text, integer, integer) TO service_role;

REVOKE EXECUTE ON FUNCTION public.upsert_widget_lead(text, uuid, text, text, text, text, text, integer) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.upsert_widget_lead(text, uuid, text, text, text, text, text, integer) TO service_role;

-- Fix 3: Public-widget RPCs stay callable by anon (widget needs them without login) - explicit
GRANT EXECUTE ON FUNCTION public.get_widget_public_context(text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_widget_actions_public(text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_widget_nudges_public(text) TO anon, authenticated, service_role;