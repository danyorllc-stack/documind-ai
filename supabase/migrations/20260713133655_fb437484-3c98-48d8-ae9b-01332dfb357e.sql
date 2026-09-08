
-- H-1
DROP POLICY IF EXISTS "admins read approvals" ON public.admin_approval_requests;
CREATE POLICY "admins read approvals" ON public.admin_approval_requests
  FOR SELECT TO authenticated
  USING (public.has_admin_tier(auth.uid(), 'support_admin'::admin_tier));

-- M-1
REVOKE EXECUTE ON FUNCTION public.set_account_state(uuid, text, text, timestamptz, timestamptz, timestamptz, uuid, admin_tier, text) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.set_account_state(uuid, text, text, timestamptz, timestamptz, timestamptz, uuid, admin_tier, text) TO service_role;

REVOKE EXECUTE ON FUNCTION public.trigger_emergency_lock(uuid, text, security_severity, integer) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.trigger_emergency_lock(uuid, text, security_severity, integer) TO service_role;

REVOKE EXECUTE ON FUNCTION public.lift_emergency_lock(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.lift_emergency_lock(uuid, text) TO service_role;

REVOKE EXECUTE ON FUNCTION public.log_admin_action(uuid, text, admin_tier, admin_mode, text, text, text, text, text, text, text, jsonb, jsonb, admin_audit_status, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.log_admin_action(uuid, text, admin_tier, admin_mode, text, text, text, text, text, text, text, jsonb, jsonb, admin_audit_status, text, jsonb) TO service_role;

REVOKE EXECUTE ON FUNCTION public.record_login_event(uuid, text, text, text, text, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.record_login_event(uuid, text, text, text, text, text, text, text, jsonb) TO service_role;

REVOKE EXECUTE ON FUNCTION public.record_security_event(security_event_type, security_severity, uuid, inet, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.record_security_event(security_event_type, security_severity, uuid, inet, text, jsonb) TO service_role;

REVOKE EXECUTE ON FUNCTION public.evaluate_failed_login_rules() FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.evaluate_failed_login_rules() TO service_role;

-- M-2
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'admin_action_tokens','admin_device_history','admin_risk_events',
    'admin_security_profile','admin_verification_sessions',
    'rate_limit_buckets','signup_attempts','turnstile_tokens_seen'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "deny all client access" ON public.%I', t);
    EXECUTE format('CREATE POLICY "deny all client access" ON public.%I FOR ALL TO anon, authenticated USING (false) WITH CHECK (false)', t);
  END LOOP;
END$$;

-- M-3
ALTER FUNCTION public.enqueue_email(text, jsonb)               SET search_path = pgmq, public;
ALTER FUNCTION public.delete_email(text, bigint)               SET search_path = pgmq, public;
ALTER FUNCTION public.read_email_batch(text, integer, integer) SET search_path = pgmq, public;
ALTER FUNCTION public.move_to_dlq(text, text, bigint, jsonb)   SET search_path = pgmq, public;
