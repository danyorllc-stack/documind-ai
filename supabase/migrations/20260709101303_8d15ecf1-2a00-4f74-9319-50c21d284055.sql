-- Defensive hard-lock: strip any direct table privileges from anon/authenticated
-- so future default-grant changes cannot expose these internal tables.
-- All legitimate access flows through SECURITY DEFINER RPCs owned by service_role.

REVOKE ALL ON public.rate_limit_buckets FROM anon, authenticated, PUBLIC;
GRANT ALL ON public.rate_limit_buckets TO service_role;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.widget_action_events FROM anon, authenticated, PUBLIC;
GRANT ALL ON public.widget_action_events TO service_role;