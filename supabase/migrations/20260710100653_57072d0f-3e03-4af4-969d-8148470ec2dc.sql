-- Lock down remaining SECURITY DEFINER functions. All are only called from server-side
-- code (supabaseAdmin). Revoking from anon/authenticated closes the linter warnings
-- and prevents any direct RPC call from browsers.

REVOKE EXECUTE ON FUNCTION public.get_widget_public_context(text) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.get_widget_public_context(text) TO service_role;

REVOKE EXECUTE ON FUNCTION public.list_widget_actions_public(text) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.list_widget_actions_public(text) TO service_role;

REVOKE EXECUTE ON FUNCTION public.list_widget_nudges_public(text) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.list_widget_nudges_public(text) TO service_role;

REVOKE EXECUTE ON FUNCTION public.match_chunks_by_widget_key(text, vector, integer) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.match_chunks_by_widget_key(text, vector, integer) TO service_role;

REVOKE EXECUTE ON FUNCTION public.answer_cache_stats(uuid) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.answer_cache_stats(uuid) TO service_role;

REVOKE EXECUTE ON FUNCTION public.bump_cache_hit(uuid) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.bump_cache_hit(uuid) TO service_role;

REVOKE EXECUTE ON FUNCTION public.mark_lead_webhook(uuid, boolean, text) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.mark_lead_webhook(uuid, boolean, text) TO service_role;

REVOKE EXECUTE ON FUNCTION public.mark_action_event_delivery(uuid, boolean, text) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.mark_action_event_delivery(uuid, boolean, text) TO service_role;

REVOKE EXECUTE ON FUNCTION public.mark_escalation_slack(uuid, boolean, text) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.mark_escalation_slack(uuid, boolean, text) TO service_role;

REVOKE EXECUTE ON FUNCTION public.mark_escalation_email(uuid, boolean, text) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.mark_escalation_email(uuid, boolean, text) TO service_role;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated, public;
-- handle_new_user is a trigger; only service_role/postgres should execute it directly.

REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM anon, authenticated, public;