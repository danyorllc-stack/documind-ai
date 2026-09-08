
-- Restrict privileged functions to service_role only
REVOKE ALL ON FUNCTION public.check_widget_rate_limit(text, text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_widget_rate_limit(text, text, integer, integer) TO service_role;

REVOKE ALL ON FUNCTION public.upsert_widget_lead(text, uuid, text, text, text, text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_widget_lead(text, uuid, text, text, text, text, text, integer) TO service_role;

REVOKE ALL ON FUNCTION public.mark_lead_webhook(uuid, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_lead_webhook(uuid, boolean, text) TO service_role;

-- log_visitor_chat and get_widget_context are called by the public widget endpoint via service_role
REVOKE ALL ON FUNCTION public.log_visitor_chat(text, text, text, jsonb, uuid, boolean, float) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_visitor_chat(text, text, text, jsonb, uuid, boolean, float) TO service_role;
