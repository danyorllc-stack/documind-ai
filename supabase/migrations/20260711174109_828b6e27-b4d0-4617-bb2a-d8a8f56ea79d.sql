REVOKE ALL ON FUNCTION public.check_workspace_usage_allowed(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_workspace_usage_allowed(uuid) TO service_role;