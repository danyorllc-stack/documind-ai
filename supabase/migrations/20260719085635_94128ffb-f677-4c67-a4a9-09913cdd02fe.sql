-- Security hardening: revoke unnecessary EXECUTE grants on SECURITY DEFINER
-- functions. Trigger functions do not need any grants (they run under the
-- table owner via the trigger). Internal queue and audit helpers should not
-- be callable from the Data API. User-scoped helpers keep authenticated
-- access but drop anon.

-- 1. Trigger-only functions: no grants needed.
DO $$
DECLARE fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'public.audit_emergency_lock()',
    'public.block_mutation_account_history()',
    'public.block_mutation_login_events()',
    'public.enforce_widget_domain_cap()',
    'public.guard_escalation_alert_columns()',
    'public.trg_state_writes_history()',
    'public.invalidate_answer_cache_for_workspace()',
    'public.set_updated_at_column()',
    'public.set_updated_at_pro_access()',
    'public.update_updated_at_column()'
  ] LOOP
    BEGIN
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', fn);
    EXCEPTION WHEN undefined_function THEN NULL;
    END;
  END LOOP;
END $$;

-- 2. Email queue internals: service_role only.
REVOKE ALL ON FUNCTION public.delete_email(text, bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.email_queue_dispatch() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.email_queue_wake() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enqueue_email(text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.move_to_dlq(text, text, bigint, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.read_email_batch(text, integer, integer) FROM PUBLIC, anon, authenticated;

-- 3. Signup rate limiter is only used by server-side signup audit path.
REVOKE ALL ON FUNCTION public.check_signup_rate_limit(text, text) FROM PUBLIC, anon, authenticated;

-- 4. User-scoped helpers: authenticated only (anon has no business calling).
REVOKE EXECUTE ON FUNCTION public.accept_all_pending_documents(text, text) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_my_admin_info() FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_my_pending_invites() FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_user_full_profile(uuid) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_workspace_usage(uuid) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.experiment_stats(uuid) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.gdpr_export_subject(uuid, text) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.rotate_widget_key(uuid) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.rotate_widget_signing_secret(uuid) FROM anon, PUBLIC;

-- 5. RLS helpers used inside policies: keep authenticated (policies evaluate
-- as the querying role), drop anon so unauthenticated users can't probe.
REVOKE EXECUTE ON FUNCTION public.has_admin_tier(uuid, admin_tier) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_super_admin_user(uuid, text) FROM anon, PUBLIC;

-- 6. Internal helpers: not part of any public flow.
REVOKE ALL ON FUNCTION public.redact_pii(text) FROM PUBLIC, anon, authenticated;