
-- ============================================================
-- PHASE 1: Plan limits, usage tracking, rate limiting, idempotency
-- Follows LeadCore pattern, adapted for DocuMind resources
-- ============================================================

-- 1) plan_limits ------------------------------------------------
CREATE TABLE public.plan_limits (
  plan text PRIMARY KEY,
  ai_messages_monthly int NOT NULL,
  documents_lifetime int NOT NULL,
  crawl_urls_monthly int NOT NULL,
  widget_domains int NOT NULL,
  team_members int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.plan_limits TO authenticated;
GRANT ALL    ON public.plan_limits TO service_role;
ALTER TABLE public.plan_limits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "plan_limits readable by authenticated"
  ON public.plan_limits FOR SELECT TO authenticated USING (true);

INSERT INTO public.plan_limits
  (plan, ai_messages_monthly, documents_lifetime, crawl_urls_monthly, widget_domains, team_members) VALUES
  ('free',    500,   50,  100, 1,  3),
  ('pro',    5000,  500, 2000, 5, 10),
  ('pro_max',50000,5000,20000,25, 50);

-- 2) workspaces.plan --------------------------------------------
ALTER TABLE public.workspaces
  ADD COLUMN plan text NOT NULL DEFAULT 'free'
  REFERENCES public.plan_limits(plan);

-- 3) workspace_usage --------------------------------------------
CREATE TABLE public.workspace_usage (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  period_start date NOT NULL,
  ai_messages_used int NOT NULL DEFAULT 0,
  crawl_urls_used  int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, period_start)
);
GRANT SELECT ON public.workspace_usage TO authenticated;
GRANT ALL    ON public.workspace_usage TO service_role;
ALTER TABLE public.workspace_usage ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read own usage"
  ON public.workspace_usage FOR SELECT TO authenticated
  USING (private.is_workspace_member(workspace_id, auth.uid()));

-- 4) rate_limits (server-only) ----------------------------------
CREATE TABLE public.rate_limits (
  key text PRIMARY KEY,
  count int NOT NULL DEFAULT 0,
  window_start timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.rate_limits TO service_role;
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
-- no policies: server-only

-- 5) chat_idempotency (server-only) -----------------------------
CREATE TABLE public.chat_idempotency (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  client_request_id text NOT NULL,
  response jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, client_request_id)
);
CREATE INDEX idx_chat_idempotency_created ON public.chat_idempotency(created_at);
GRANT ALL ON public.chat_idempotency TO service_role;
ALTER TABLE public.chat_idempotency ENABLE ROW LEVEL SECURITY;
-- no policies: server-only

-- 6) usage_deny_log (server-only) -------------------------------
CREATE TABLE public.usage_deny_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid,
  user_id uuid,
  session_id text,
  ip text,
  reason text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_usage_deny_log_workspace ON public.usage_deny_log(workspace_id, created_at DESC);
GRANT ALL ON public.usage_deny_log TO service_role;
ALTER TABLE public.usage_deny_log ENABLE ROW LEVEL SECURITY;
-- no policies: server-only

-- ============================================================
-- RPCs (all SECURITY DEFINER, service_role only unless noted)
-- ============================================================

-- consume_ai_credit: atomic check+increment, deny if over cap
CREATE OR REPLACE FUNCTION public.consume_ai_credit(
  _workspace_id uuid,
  _session_id text DEFAULT NULL,
  _user_id uuid DEFAULT NULL,
  _ip text DEFAULT NULL
)
RETURNS TABLE(allowed boolean, used int, "limit" int, resets_at date)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _plan text;
  _cap int;
  _period date := date_trunc('month', now() AT TIME ZONE 'UTC')::date;
  _reset date := (_period + INTERVAL '1 month')::date;
  _new_used int;
BEGIN
  SELECT w.plan INTO _plan FROM public.workspaces w WHERE w.id = _workspace_id;
  IF _plan IS NULL THEN RETURN QUERY SELECT false, 0, 0, _reset; RETURN; END IF;
  SELECT pl.ai_messages_monthly INTO _cap FROM public.plan_limits pl WHERE pl.plan = _plan;
  IF _cap IS NULL THEN RETURN QUERY SELECT false, 0, 0, _reset; RETURN; END IF;

  INSERT INTO public.workspace_usage (workspace_id, period_start, ai_messages_used, updated_at)
  VALUES (_workspace_id, _period, 1, now())
  ON CONFLICT (workspace_id, period_start) DO UPDATE
    SET ai_messages_used = public.workspace_usage.ai_messages_used + 1,
        updated_at = now()
    WHERE public.workspace_usage.ai_messages_used < _cap
  RETURNING public.workspace_usage.ai_messages_used INTO _new_used;

  IF _new_used IS NULL THEN
    SELECT wu.ai_messages_used INTO _new_used
      FROM public.workspace_usage wu
     WHERE wu.workspace_id = _workspace_id AND wu.period_start = _period;
    INSERT INTO public.usage_deny_log (workspace_id, user_id, session_id, ip, reason, metadata)
    VALUES (_workspace_id, _user_id, _session_id, _ip, 'ai_monthly_cap',
            jsonb_build_object('used', COALESCE(_new_used,_cap), 'limit', _cap, 'plan', _plan));
    RETURN QUERY SELECT false, COALESCE(_new_used, _cap), _cap, _reset;
    RETURN;
  END IF;

  RETURN QUERY SELECT true, _new_used, _cap, _reset;
END;
$$;
REVOKE ALL ON FUNCTION public.consume_ai_credit(uuid, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.consume_ai_credit(uuid, text, uuid, text) TO service_role;

-- check_documents_cap: hard limit before ingest (lifetime count)
CREATE OR REPLACE FUNCTION public.check_documents_cap(
  _workspace_id uuid,
  _user_id uuid DEFAULT NULL,
  _ip text DEFAULT NULL
)
RETURNS TABLE(allowed boolean, count int, "limit" int)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE _plan text; _cap int; _cnt int;
BEGIN
  SELECT w.plan INTO _plan FROM public.workspaces w WHERE w.id = _workspace_id;
  IF _plan IS NULL THEN RETURN QUERY SELECT false, 0, 0; RETURN; END IF;
  SELECT pl.documents_lifetime INTO _cap FROM public.plan_limits pl WHERE pl.plan = _plan;
  SELECT COUNT(*)::int INTO _cnt FROM public.documents d WHERE d.workspace_id = _workspace_id;
  IF _cnt >= _cap THEN
    INSERT INTO public.usage_deny_log (workspace_id, user_id, ip, reason, metadata)
    VALUES (_workspace_id, _user_id, _ip, 'documents_cap',
            jsonb_build_object('count', _cnt, 'limit', _cap, 'plan', _plan));
    RETURN QUERY SELECT false, _cnt, _cap; RETURN;
  END IF;
  RETURN QUERY SELECT true, _cnt, _cap;
END;
$$;
REVOKE ALL ON FUNCTION public.check_documents_cap(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.check_documents_cap(uuid, uuid, text) TO service_role;

-- consume_crawl_credit: atomic increment for crawl URLs, deny over cap
CREATE OR REPLACE FUNCTION public.consume_crawl_credit(
  _workspace_id uuid,
  _amount int,
  _user_id uuid DEFAULT NULL,
  _ip text DEFAULT NULL
)
RETURNS TABLE(allowed boolean, used int, "limit" int, resets_at date)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _plan text; _cap int;
  _period date := date_trunc('month', now() AT TIME ZONE 'UTC')::date;
  _reset date := (_period + INTERVAL '1 month')::date;
  _new_used int;
  _add int := GREATEST(1, COALESCE(_amount, 1));
BEGIN
  SELECT w.plan INTO _plan FROM public.workspaces w WHERE w.id = _workspace_id;
  IF _plan IS NULL THEN RETURN QUERY SELECT false, 0, 0, _reset; RETURN; END IF;
  SELECT pl.crawl_urls_monthly INTO _cap FROM public.plan_limits pl WHERE pl.plan = _plan;

  INSERT INTO public.workspace_usage (workspace_id, period_start, crawl_urls_used, updated_at)
  VALUES (_workspace_id, _period, _add, now())
  ON CONFLICT (workspace_id, period_start) DO UPDATE
    SET crawl_urls_used = public.workspace_usage.crawl_urls_used + _add,
        updated_at = now()
    WHERE public.workspace_usage.crawl_urls_used + _add <= _cap
  RETURNING public.workspace_usage.crawl_urls_used INTO _new_used;

  IF _new_used IS NULL THEN
    SELECT wu.crawl_urls_used INTO _new_used FROM public.workspace_usage wu
     WHERE wu.workspace_id = _workspace_id AND wu.period_start = _period;
    INSERT INTO public.usage_deny_log (workspace_id, user_id, ip, reason, metadata)
    VALUES (_workspace_id, _user_id, _ip, 'crawl_monthly_cap',
            jsonb_build_object('used', COALESCE(_new_used,_cap), 'add', _add, 'limit', _cap, 'plan', _plan));
    RETURN QUERY SELECT false, COALESCE(_new_used, _cap), _cap, _reset; RETURN;
  END IF;
  RETURN QUERY SELECT true, _new_used, _cap, _reset;
END;
$$;
REVOKE ALL ON FUNCTION public.consume_crawl_credit(uuid, int, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.consume_crawl_credit(uuid, int, uuid, text) TO service_role;

-- check_rate_limit: sliding window counter
CREATE OR REPLACE FUNCTION public.check_rate_limit(_key text, _max int, _window_seconds int)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE _row public.rate_limits; _now timestamptz := now();
BEGIN
  SELECT * INTO _row FROM public.rate_limits WHERE key = _key FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.rate_limits(key, count, window_start) VALUES (_key, 1, _now)
    ON CONFLICT (key) DO UPDATE SET count = public.rate_limits.count + 1;
    RETURN true;
  END IF;
  IF _now - _row.window_start > make_interval(secs => _window_seconds) THEN
    UPDATE public.rate_limits SET count = 1, window_start = _now WHERE key = _key;
    RETURN true;
  END IF;
  IF _row.count >= _max THEN RETURN false; END IF;
  UPDATE public.rate_limits SET count = count + 1 WHERE key = _key;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.check_rate_limit(text, int, int) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.check_rate_limit(text, int, int) TO service_role;

-- claim_chat_idempotency: (is_new, cached_response)
CREATE OR REPLACE FUNCTION public.claim_chat_idempotency(
  _workspace_id uuid, _client_request_id text
)
RETURNS TABLE(is_new boolean, cached_response jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE _existing jsonb;
BEGIN
  INSERT INTO public.chat_idempotency (workspace_id, client_request_id)
  VALUES (_workspace_id, _client_request_id)
  ON CONFLICT DO NOTHING;
  IF FOUND THEN RETURN QUERY SELECT true, NULL::jsonb; RETURN; END IF;
  SELECT response INTO _existing FROM public.chat_idempotency
   WHERE workspace_id = _workspace_id AND client_request_id = _client_request_id;
  RETURN QUERY SELECT false, _existing;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_chat_idempotency(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.claim_chat_idempotency(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.store_chat_idempotency_response(
  _workspace_id uuid, _client_request_id text, _response jsonb
)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
  UPDATE public.chat_idempotency SET response = _response
   WHERE workspace_id = _workspace_id AND client_request_id = _client_request_id;
$$;
REVOKE ALL ON FUNCTION public.store_chat_idempotency_response(uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.store_chat_idempotency_response(uuid, text, jsonb) TO service_role;

-- get_workspace_usage: display-only for members
CREATE OR REPLACE FUNCTION public.get_workspace_usage(_workspace_id uuid)
RETURNS TABLE(
  ai_used int, ai_limit int,
  documents_count int, documents_limit int,
  crawl_used int, crawl_limit int,
  domains_count int, domains_limit int,
  members_count int, members_limit int,
  period_start date, resets_at date, plan text
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _period date := date_trunc('month', now() AT TIME ZONE 'UTC')::date;
  _plan text;
BEGIN
  IF NOT private.is_workspace_member(_workspace_id, auth.uid()) THEN
    RAISE EXCEPTION 'Not a member of workspace';
  END IF;
  SELECT w.plan INTO _plan FROM public.workspaces w WHERE w.id = _workspace_id;

  RETURN QUERY
  SELECT
    COALESCE((SELECT wu.ai_messages_used FROM public.workspace_usage wu
              WHERE wu.workspace_id = _workspace_id AND wu.period_start = _period), 0),
    pl.ai_messages_monthly,
    (SELECT COUNT(*)::int FROM public.documents d WHERE d.workspace_id = _workspace_id),
    pl.documents_lifetime,
    COALESCE((SELECT wu.crawl_urls_used FROM public.workspace_usage wu
              WHERE wu.workspace_id = _workspace_id AND wu.period_start = _period), 0),
    pl.crawl_urls_monthly,
    COALESCE((SELECT array_length(ws.allowed_origins, 1) FROM public.widget_settings ws
              WHERE ws.workspace_id = _workspace_id), 0),
    pl.widget_domains,
    (1 + (SELECT COUNT(*)::int FROM public.workspace_members wm WHERE wm.workspace_id = _workspace_id)),
    pl.team_members,
    _period,
    (_period + INTERVAL '1 month')::date,
    _plan
  FROM public.plan_limits pl WHERE pl.plan = _plan;
END;
$$;
REVOKE ALL ON FUNCTION public.get_workspace_usage(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.get_workspace_usage(uuid) TO authenticated, service_role;

-- ============================================================
-- Trigger: enforce widget_domains cap on widget_settings.allowed_origins
-- ============================================================
CREATE OR REPLACE FUNCTION public.enforce_widget_domain_cap()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE _plan text; _cap int; _cnt int;
BEGIN
  IF NEW.allowed_origins IS NULL THEN RETURN NEW; END IF;
  SELECT w.plan INTO _plan FROM public.workspaces w WHERE w.id = NEW.workspace_id;
  IF _plan IS NULL THEN RETURN NEW; END IF;
  SELECT pl.widget_domains INTO _cap FROM public.plan_limits pl WHERE pl.plan = _plan;
  _cnt := COALESCE(array_length(NEW.allowed_origins, 1), 0);
  IF _cnt > _cap THEN
    RAISE EXCEPTION 'Widget domain cap reached (% / %) on plan %', _cnt, _cap, _plan
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_enforce_widget_domain_cap ON public.widget_settings;
CREATE TRIGGER trg_enforce_widget_domain_cap
  BEFORE INSERT OR UPDATE ON public.widget_settings
  FOR EACH ROW EXECUTE FUNCTION public.enforce_widget_domain_cap();

-- ============================================================
-- pg_cron: nightly cleanup of old rate_limits + idempotency rows
-- ============================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('documind-cleanup-rate-limits')
      WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'documind-cleanup-rate-limits');
    PERFORM cron.schedule(
      'documind-cleanup-rate-limits',
      '17 3 * * *',
      $CRON$
        DELETE FROM public.rate_limits WHERE window_start < now() - INTERVAL '1 day';
        DELETE FROM public.chat_idempotency WHERE created_at < now() - INTERVAL '2 days';
        DELETE FROM public.usage_deny_log WHERE created_at < now() - INTERVAL '90 days';
      $CRON$
    );
  END IF;
END $$;
