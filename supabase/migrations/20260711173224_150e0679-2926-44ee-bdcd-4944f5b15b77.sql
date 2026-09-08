
-- =====================================================
-- Feature 2: A/B Testing Framework
-- =====================================================
CREATE TABLE public.experiments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','running','paused','completed')),
  variant_a JSONB NOT NULL DEFAULT '{}'::jsonb,
  variant_b JSONB NOT NULL DEFAULT '{}'::jsonb,
  traffic_split INTEGER NOT NULL DEFAULT 50 CHECK (traffic_split BETWEEN 0 AND 100),
  primary_metric TEXT NOT NULL DEFAULT 'lead_capture' CHECK (primary_metric IN ('lead_capture','engagement','satisfaction','conversion')),
  winner TEXT CHECK (winner IN ('a','b','inconclusive')),
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.experiments TO authenticated;
GRANT ALL ON public.experiments TO service_role;
ALTER TABLE public.experiments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "workspace members manage experiments" ON public.experiments FOR ALL TO authenticated
  USING (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid()))
  WITH CHECK (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid()));
CREATE INDEX idx_experiments_ws_status ON public.experiments(workspace_id, status);

CREATE TABLE public.experiment_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  experiment_id UUID NOT NULL REFERENCES public.experiments(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  session_id UUID NOT NULL,
  variant TEXT NOT NULL CHECK (variant IN ('a','b')),
  visitor_fingerprint TEXT NOT NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (experiment_id, session_id)
);
GRANT SELECT ON public.experiment_assignments TO authenticated;
GRANT ALL ON public.experiment_assignments TO service_role;
ALTER TABLE public.experiment_assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "workspace members read assignments" ON public.experiment_assignments FOR SELECT TO authenticated
  USING (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid()));
CREATE INDEX idx_exp_assign_exp ON public.experiment_assignments(experiment_id, variant);

CREATE TABLE public.experiment_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  experiment_id UUID NOT NULL REFERENCES public.experiments(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  session_id UUID NOT NULL,
  variant TEXT NOT NULL CHECK (variant IN ('a','b')),
  event_type TEXT NOT NULL CHECK (event_type IN ('impression','engagement','lead','conversion','satisfaction')),
  value NUMERIC,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.experiment_events TO authenticated;
GRANT ALL ON public.experiment_events TO service_role;
ALTER TABLE public.experiment_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "workspace members read exp events" ON public.experiment_events FOR SELECT TO authenticated
  USING (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid()));
CREATE INDEX idx_exp_events_exp_variant ON public.experiment_events(experiment_id, variant, event_type);

-- =====================================================
-- Feature 3: Auto-Improve Loop
-- =====================================================
CREATE TABLE public.unanswered_clusters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  representative_question TEXT NOT NULL,
  question_count INTEGER NOT NULL DEFAULT 1,
  sample_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  draft_answer TEXT,
  draft_sources JSONB DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','draft_ready','approved','rejected','archived')),
  approved_document_id UUID REFERENCES public.documents(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.unanswered_clusters TO authenticated;
GRANT ALL ON public.unanswered_clusters TO service_role;
ALTER TABLE public.unanswered_clusters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "workspace members manage clusters" ON public.unanswered_clusters FOR ALL TO authenticated
  USING (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid()))
  WITH CHECK (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid()));
CREATE INDEX idx_clusters_ws_status ON public.unanswered_clusters(workspace_id, status);

-- =====================================================
-- Feature 5: Usage Limits + Abuse Hardening
-- =====================================================
CREATE TABLE public.workspace_usage_limits (
  workspace_id UUID PRIMARY KEY REFERENCES public.workspaces(id) ON DELETE CASCADE,
  daily_message_cap INTEGER NOT NULL DEFAULT 5000 CHECK (daily_message_cap > 0),
  daily_cost_cap_cents INTEGER NOT NULL DEFAULT 5000 CHECK (daily_cost_cap_cents > 0),
  monthly_cost_cap_cents INTEGER NOT NULL DEFAULT 50000 CHECK (monthly_cost_cap_cents > 0),
  auto_suspend_on_abuse BOOLEAN NOT NULL DEFAULT true,
  suspended BOOLEAN NOT NULL DEFAULT false,
  suspended_reason TEXT,
  suspended_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.workspace_usage_limits TO authenticated;
GRANT ALL ON public.workspace_usage_limits TO service_role;
ALTER TABLE public.workspace_usage_limits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "workspace members read limits" ON public.workspace_usage_limits FOR SELECT TO authenticated
  USING (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid()));
CREATE POLICY "workspace owners update limits" ON public.workspace_usage_limits FOR UPDATE TO authenticated
  USING (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid() AND role IN ('owner','admin')))
  WITH CHECK (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid() AND role IN ('owner','admin')));

CREATE TABLE public.workspace_usage_counters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  day DATE NOT NULL DEFAULT CURRENT_DATE,
  message_count INTEGER NOT NULL DEFAULT 0,
  cost_cents INTEGER NOT NULL DEFAULT 0,
  input_tokens BIGINT NOT NULL DEFAULT 0,
  output_tokens BIGINT NOT NULL DEFAULT 0,
  cached_responses INTEGER NOT NULL DEFAULT 0,
  leads_captured INTEGER NOT NULL DEFAULT 0,
  UNIQUE (workspace_id, day)
);
GRANT SELECT ON public.workspace_usage_counters TO authenticated;
GRANT ALL ON public.workspace_usage_counters TO service_role;
ALTER TABLE public.workspace_usage_counters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "workspace members read counters" ON public.workspace_usage_counters FOR SELECT TO authenticated
  USING (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid()));
CREATE INDEX idx_usage_counters_ws_day ON public.workspace_usage_counters(workspace_id, day DESC);

-- =====================================================
-- Feature 1: GDPR / Compliance
-- =====================================================
CREATE TABLE public.gdpr_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  requested_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_type TEXT NOT NULL CHECK (request_type IN ('export','delete')),
  subject_identifier TEXT NOT NULL, -- email or visitor session id
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','completed','failed')),
  result_summary JSONB,
  error TEXT,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.gdpr_requests TO authenticated;
GRANT ALL ON public.gdpr_requests TO service_role;
ALTER TABLE public.gdpr_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "workspace admins manage gdpr" ON public.gdpr_requests FOR ALL TO authenticated
  USING (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid() AND role IN ('owner','admin')))
  WITH CHECK (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid() AND role IN ('owner','admin')));

-- =====================================================
-- Shared: updated_at trigger
-- =====================================================
CREATE TRIGGER trg_experiments_updated BEFORE UPDATE ON public.experiments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_clusters_updated BEFORE UPDATE ON public.unanswered_clusters FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_usage_limits_updated BEFORE UPDATE ON public.workspace_usage_limits FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =====================================================
-- RPCs (SECURITY DEFINER, locked down)
-- =====================================================

-- PII redaction helper (masks emails, phones, credit cards, SSN-like patterns)
CREATE OR REPLACE FUNCTION public.redact_pii(_text TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE result TEXT := COALESCE(_text, '');
BEGIN
  -- Emails
  result := regexp_replace(result, '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[EMAIL_REDACTED]', 'g');
  -- Credit cards (13-19 digits with optional separators)
  result := regexp_replace(result, '\b(?:\d[ -]*?){13,19}\b', '[CC_REDACTED]', 'g');
  -- SSN-like (US)
  result := regexp_replace(result, '\b\d{3}-\d{2}-\d{4}\b', '[SSN_REDACTED]', 'g');
  -- Phone numbers (loose international)
  result := regexp_replace(result, '\+?\d[\d\s().-]{8,}\d', '[PHONE_REDACTED]', 'g');
  RETURN result;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.redact_pii(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redact_pii(TEXT) TO authenticated, service_role;

-- Deterministic experiment assignment (public widget calls this)
CREATE OR REPLACE FUNCTION public.assign_experiment_variant(_widget_key TEXT, _session_id UUID, _fingerprint TEXT)
RETURNS TABLE(experiment_id UUID, variant TEXT, variant_config JSONB)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  ws_id UUID;
  exp RECORD;
  chosen TEXT;
  hash_val INTEGER;
BEGIN
  SELECT id INTO ws_id FROM public.workspaces WHERE widget_key = _widget_key;
  IF ws_id IS NULL THEN RETURN; END IF;

  FOR exp IN
    SELECT e.id, e.variant_a, e.variant_b, e.traffic_split
    FROM public.experiments e
    WHERE e.workspace_id = ws_id AND e.status = 'running'
  LOOP
    -- Check existing assignment first
    SELECT ea.variant INTO chosen
    FROM public.experiment_assignments ea
    WHERE ea.experiment_id = exp.id AND ea.session_id = _session_id;

    IF chosen IS NULL THEN
      hash_val := ABS(hashtext(exp.id::text || COALESCE(_fingerprint, _session_id::text))) % 100;
      chosen := CASE WHEN hash_val < exp.traffic_split THEN 'a' ELSE 'b' END;
      INSERT INTO public.experiment_assignments (experiment_id, workspace_id, session_id, variant, visitor_fingerprint)
      VALUES (exp.id, ws_id, _session_id, chosen, LEFT(COALESCE(_fingerprint, ''), 128))
      ON CONFLICT (experiment_id, session_id) DO NOTHING;

      INSERT INTO public.experiment_events (experiment_id, workspace_id, session_id, variant, event_type)
      VALUES (exp.id, ws_id, _session_id, chosen, 'impression');
    END IF;

    RETURN QUERY SELECT exp.id, chosen, CASE WHEN chosen = 'a' THEN exp.variant_a ELSE exp.variant_b END;
  END LOOP;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.assign_experiment_variant(TEXT, UUID, TEXT) FROM PUBLIC;
-- widget is anon-callable; scoped to widget_key + session (no PII leak)
GRANT EXECUTE ON FUNCTION public.assign_experiment_variant(TEXT, UUID, TEXT) TO anon, authenticated, service_role;

-- Record experiment event (widget public)
CREATE OR REPLACE FUNCTION public.record_experiment_event(_widget_key TEXT, _experiment_id UUID, _session_id UUID, _event_type TEXT, _value NUMERIC DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE ws_id UUID; v TEXT;
BEGIN
  IF _event_type NOT IN ('impression','engagement','lead','conversion','satisfaction') THEN RETURN; END IF;
  SELECT id INTO ws_id FROM public.workspaces WHERE widget_key = _widget_key;
  IF ws_id IS NULL THEN RETURN; END IF;
  SELECT variant INTO v FROM public.experiment_assignments
   WHERE experiment_id = _experiment_id AND session_id = _session_id AND workspace_id = ws_id;
  IF v IS NULL THEN RETURN; END IF;
  INSERT INTO public.experiment_events (experiment_id, workspace_id, session_id, variant, event_type, value)
  VALUES (_experiment_id, ws_id, _session_id, v, _event_type, _value);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.record_experiment_event(TEXT, UUID, UUID, TEXT, NUMERIC) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_experiment_event(TEXT, UUID, UUID, TEXT, NUMERIC) TO anon, authenticated, service_role;

-- Experiment stats (authenticated only)
CREATE OR REPLACE FUNCTION public.experiment_stats(_experiment_id UUID)
RETURNS TABLE(variant TEXT, impressions BIGINT, engagements BIGINT, leads BIGINT, conversions BIGINT, avg_satisfaction NUMERIC)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    v.variant,
    COUNT(*) FILTER (WHERE e.event_type = 'impression')::bigint,
    COUNT(*) FILTER (WHERE e.event_type = 'engagement')::bigint,
    COUNT(*) FILTER (WHERE e.event_type = 'lead')::bigint,
    COUNT(*) FILTER (WHERE e.event_type = 'conversion')::bigint,
    AVG(e.value) FILTER (WHERE e.event_type = 'satisfaction')
  FROM (VALUES ('a'),('b')) AS v(variant)
  LEFT JOIN public.experiment_events e ON e.variant = v.variant AND e.experiment_id = _experiment_id
  WHERE EXISTS (
    SELECT 1 FROM public.experiments x
    JOIN public.workspace_members m ON m.workspace_id = x.workspace_id
    WHERE x.id = _experiment_id AND m.user_id = auth.uid()
  )
  GROUP BY v.variant
  ORDER BY v.variant;
$$;
REVOKE EXECUTE ON FUNCTION public.experiment_stats(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.experiment_stats(UUID) TO authenticated;

-- Usage counter bump (server-side, service role via server functions)
CREATE OR REPLACE FUNCTION public.bump_workspace_usage(_workspace_id UUID, _messages INTEGER, _cost_cents INTEGER, _input_tokens BIGINT, _output_tokens BIGINT, _cached INTEGER, _leads INTEGER)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.workspace_usage_counters (workspace_id, day, message_count, cost_cents, input_tokens, output_tokens, cached_responses, leads_captured)
  VALUES (_workspace_id, CURRENT_DATE, GREATEST(_messages,0), GREATEST(_cost_cents,0), GREATEST(_input_tokens,0), GREATEST(_output_tokens,0), GREATEST(_cached,0), GREATEST(_leads,0))
  ON CONFLICT (workspace_id, day) DO UPDATE SET
    message_count = public.workspace_usage_counters.message_count + EXCLUDED.message_count,
    cost_cents = public.workspace_usage_counters.cost_cents + EXCLUDED.cost_cents,
    input_tokens = public.workspace_usage_counters.input_tokens + EXCLUDED.input_tokens,
    output_tokens = public.workspace_usage_counters.output_tokens + EXCLUDED.output_tokens,
    cached_responses = public.workspace_usage_counters.cached_responses + EXCLUDED.cached_responses,
    leads_captured = public.workspace_usage_counters.leads_captured + EXCLUDED.leads_captured;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.bump_workspace_usage(UUID, INTEGER, INTEGER, BIGINT, BIGINT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bump_workspace_usage(UUID, INTEGER, INTEGER, BIGINT, BIGINT, INTEGER, INTEGER) TO service_role;

-- Check + enforce workspace limits (returns true if allowed to proceed)
CREATE OR REPLACE FUNCTION public.check_workspace_usage_allowed(_workspace_id UUID)
RETURNS TABLE(allowed BOOLEAN, reason TEXT)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE lim RECORD; today RECORD; month_cost INTEGER;
BEGIN
  SELECT * INTO lim FROM public.workspace_usage_limits WHERE workspace_id = _workspace_id;
  IF lim IS NULL THEN
    RETURN QUERY SELECT true, NULL::text; RETURN;
  END IF;
  IF lim.suspended THEN
    RETURN QUERY SELECT false, COALESCE(lim.suspended_reason, 'Workspace suspended'); RETURN;
  END IF;
  SELECT message_count, cost_cents INTO today FROM public.workspace_usage_counters
   WHERE workspace_id = _workspace_id AND day = CURRENT_DATE;
  IF today.message_count >= lim.daily_message_cap THEN
    RETURN QUERY SELECT false, 'Daily message cap reached'; RETURN;
  END IF;
  IF today.cost_cents >= lim.daily_cost_cap_cents THEN
    RETURN QUERY SELECT false, 'Daily cost cap reached'; RETURN;
  END IF;
  SELECT COALESCE(SUM(cost_cents),0) INTO month_cost FROM public.workspace_usage_counters
   WHERE workspace_id = _workspace_id AND day >= date_trunc('month', CURRENT_DATE);
  IF month_cost >= lim.monthly_cost_cap_cents THEN
    RETURN QUERY SELECT false, 'Monthly cost cap reached'; RETURN;
  END IF;
  RETURN QUERY SELECT true, NULL::text;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.check_workspace_usage_allowed(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_workspace_usage_allowed(UUID) TO authenticated, service_role;

-- Analytics deep-dive: workspace funnel
CREATE OR REPLACE FUNCTION public.workspace_analytics_summary(_workspace_id UUID, _days INTEGER DEFAULT 30)
RETURNS TABLE(
  total_conversations BIGINT,
  total_messages BIGINT,
  unanswered_rate NUMERIC,
  escalation_rate NUMERIC,
  leads_captured BIGINT,
  cost_cents BIGINT,
  cache_hit_rate NUMERIC,
  avg_sentiment NUMERIC
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH auth_check AS (
    SELECT 1 WHERE EXISTS (
      SELECT 1 FROM public.workspace_members
      WHERE workspace_id = _workspace_id AND user_id = auth.uid()
    )
  ),
  chats AS (
    SELECT * FROM public.visitor_chats
    WHERE workspace_id = _workspace_id
      AND created_at >= now() - (_days || ' days')::interval
      AND EXISTS (SELECT 1 FROM auth_check)
  ),
  usage AS (
    SELECT COALESCE(SUM(cost_cents),0) AS cost, COALESCE(SUM(cached_responses),0) AS cached, COALESCE(SUM(leads_captured),0) AS leads
    FROM public.workspace_usage_counters
    WHERE workspace_id = _workspace_id AND day >= CURRENT_DATE - _days
      AND EXISTS (SELECT 1 FROM auth_check)
  )
  SELECT
    COUNT(DISTINCT session_id)::bigint,
    COUNT(*)::bigint,
    CASE WHEN COUNT(*) > 0 THEN ROUND((COUNT(*) FILTER (WHERE was_unanswered))::numeric / COUNT(*) * 100, 2) ELSE 0 END,
    CASE WHEN COUNT(*) > 0 THEN ROUND((COUNT(*) FILTER (WHERE escalated))::numeric / COUNT(*) * 100, 2) ELSE 0 END,
    (SELECT leads FROM usage)::bigint,
    (SELECT cost FROM usage)::bigint,
    CASE WHEN COUNT(*) > 0 THEN ROUND((SELECT cached FROM usage)::numeric / GREATEST(COUNT(*),1) * 100, 2) ELSE 0 END,
    ROUND(AVG(sentiment)::numeric, 3)
  FROM chats;
$$;
REVOKE EXECUTE ON FUNCTION public.workspace_analytics_summary(UUID, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.workspace_analytics_summary(UUID, INTEGER) TO authenticated;

-- GDPR: export by subject email
CREATE OR REPLACE FUNCTION public.gdpr_export_subject(_workspace_id UUID, _email TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE result JSONB;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.workspace_members
    WHERE workspace_id = _workspace_id AND user_id = auth.uid() AND role IN ('owner','admin')
  ) THEN RAISE EXCEPTION 'Forbidden'; END IF;

  SELECT jsonb_build_object(
    'email', _email,
    'leads', (SELECT COALESCE(jsonb_agg(row_to_json(l)), '[]'::jsonb) FROM public.widget_leads l WHERE l.workspace_id = _workspace_id AND l.email = lower(_email)),
    'chats', (SELECT COALESCE(jsonb_agg(jsonb_build_object('at', c.created_at, 'msg', c.visitor_message, 'reply', c.ai_response)), '[]'::jsonb)
              FROM public.visitor_chats c
              WHERE c.workspace_id = _workspace_id AND c.session_id IN (
                SELECT session_id FROM public.widget_leads WHERE workspace_id = _workspace_id AND email = lower(_email)
              )),
    'escalations', (SELECT COALESCE(jsonb_agg(row_to_json(e)), '[]'::jsonb) FROM public.escalation_alerts e WHERE e.workspace_id = _workspace_id AND e.visitor_email = lower(_email)),
    'exported_at', now()
  ) INTO result;
  RETURN result;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.gdpr_export_subject(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gdpr_export_subject(UUID, TEXT) TO authenticated;

-- GDPR: delete by subject email
CREATE OR REPLACE FUNCTION public.gdpr_delete_subject(_workspace_id UUID, _email TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE deleted_count INTEGER := 0; sess_ids UUID[];
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.workspace_members
    WHERE workspace_id = _workspace_id AND user_id = auth.uid() AND role IN ('owner','admin')
  ) THEN RAISE EXCEPTION 'Forbidden'; END IF;

  SELECT array_agg(session_id) INTO sess_ids FROM public.widget_leads
   WHERE workspace_id = _workspace_id AND email = lower(_email);

  DELETE FROM public.widget_leads WHERE workspace_id = _workspace_id AND email = lower(_email);
  GET DIAGNOSTICS deleted_count = ROW_COUNT;

  IF sess_ids IS NOT NULL THEN
    DELETE FROM public.visitor_chats WHERE workspace_id = _workspace_id AND session_id = ANY(sess_ids);
  END IF;
  DELETE FROM public.escalation_alerts WHERE workspace_id = _workspace_id AND visitor_email = lower(_email);

  RETURN deleted_count;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.gdpr_delete_subject(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gdpr_delete_subject(UUID, TEXT) TO authenticated;

-- Unanswered clusters: list pending for review
CREATE OR REPLACE FUNCTION public.list_unanswered_clusters(_workspace_id UUID)
RETURNS SETOF public.unanswered_clusters
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT * FROM public.unanswered_clusters
  WHERE workspace_id = _workspace_id
    AND EXISTS (
      SELECT 1 FROM public.workspace_members m
      WHERE m.workspace_id = _workspace_id AND m.user_id = auth.uid()
    )
  ORDER BY question_count DESC, created_at DESC;
$$;
REVOKE EXECUTE ON FUNCTION public.list_unanswered_clusters(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_unanswered_clusters(UUID) TO authenticated;
