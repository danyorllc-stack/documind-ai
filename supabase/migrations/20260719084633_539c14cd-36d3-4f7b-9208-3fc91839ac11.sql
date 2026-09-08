-- Remove legacy broad table grants from sensitive account-control tables.
REVOKE ALL ON public.user_account_state FROM anon, authenticated;
REVOKE ALL ON public.user_account_history FROM anon, authenticated;

-- Restore only the minimum intended access.
GRANT SELECT ON public.user_account_state TO authenticated;
GRANT SELECT ON public.user_account_history TO authenticated;
GRANT ALL ON public.user_account_state TO service_role;
GRANT ALL ON public.user_account_history TO service_role;