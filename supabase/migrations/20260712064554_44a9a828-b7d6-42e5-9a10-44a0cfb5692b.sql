-- =========================================================
-- F-linter hardening: least-privilege EXECUTE on SECURITY DEFINER functions
-- =========================================================

-- 1) Service-role / internal-only helpers (revoke from all app callers)
DO $$
DECLARE fn TEXT;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'public.write_audit_log(uuid, uuid, text, text, text, text, text, text, jsonb)',
    'public.bump_workspace_usage(uuid, integer, integer, bigint, bigint, integer, integer)',
    'public.bump_cache_hit(uuid)',
    'public.cache_answer(uuid, text, vector, text, jsonb)',
    'public.mark_lead_webhook(uuid, boolean, text)',
    'public.mark_escalation_email(uuid, boolean, text)',
    'public.mark_escalation_slack(uuid, boolean, text)',
    'public.mark_action_event_delivery(uuid, boolean, text)',
    'public.check_workspace_usage_allowed(uuid)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
  END LOOP;
END $$;

-- 2) Authenticated-only reporting / user-scoped helpers (revoke anon)
DO $$
DECLARE fn TEXT;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'public.workspace_analytics_summary(uuid, integer)',
    'public.answer_cache_stats(uuid)',
    'public.experiment_stats(uuid)',
    'public.list_unanswered_clusters(uuid)',
    'public.gdpr_export_subject(uuid, text)',
    'public.gdpr_delete_subject(uuid, text)',
    'public.accept_all_pending_documents(text, text)',
    'public.list_pending_documents()',
    'public.user_has_accepted_all()'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', fn);
  END LOOP;
END $$;

-- 3) Widget/public RPCs remain callable by anon (explicit, intentional)
DO $$
DECLARE fn TEXT;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'public.get_widget_public_context(text)',
    'public.get_widget_context(text)',
    'public.list_widget_actions_public(text)',
    'public.list_agents_for_router(text)',
    'public.list_required_documents()',
    'public.match_chunks_by_widget_key(text, vector, integer)',
    'public.match_cached_answer(uuid, vector, double precision)',
    'public.log_visitor_chat(text, text, text, jsonb, uuid, boolean, double precision, double precision, boolean)',
    'public.log_action_event(text, uuid, uuid, text, jsonb)',
    'public.upsert_widget_lead(text, uuid, text, text, text, text, text, integer)',
    'public.create_escalation(text, uuid, text, double precision, text, text, text)',
    'public.assign_experiment_variant(text, uuid, text)',
    'public.record_experiment_event(text, uuid, uuid, text, numeric)',
    'public.check_widget_rate_limit(text, text, integer, integer)',
    'public.check_signup_rate_limit(text, text)'
  ] LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon, authenticated, service_role', fn);
  END LOOP;
END $$;
