REVOKE EXECUTE ON FUNCTION public.get_widget_context(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_widget_context(text) TO service_role;