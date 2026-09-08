-- Minimum grants for hardened account suspension controls.
GRANT SELECT ON public.user_account_state TO authenticated;
GRANT ALL ON public.user_account_state TO service_role;
GRANT SELECT ON public.user_account_history TO authenticated;
GRANT ALL ON public.user_account_history TO service_role;

-- Make the service-role-only function permission explicit for the current signature.
REVOKE EXECUTE ON FUNCTION public.set_account_state(uuid, text, text, timestamptz, timestamptz, timestamptz, uuid, admin_tier, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_account_state(uuid, text, text, timestamptz, timestamptz, timestamptz, uuid, admin_tier, text) TO service_role;