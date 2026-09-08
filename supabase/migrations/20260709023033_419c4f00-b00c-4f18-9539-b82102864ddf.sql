
-- Drop functions whose signatures change
DROP FUNCTION IF EXISTS public.get_widget_context(text);
DROP FUNCTION IF EXISTS public.log_visitor_chat(text, text, text, jsonb);

-- 1. Extend widget_settings
ALTER TABLE public.widget_settings
  ADD COLUMN IF NOT EXISTS lead_capture_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS lead_webhook_url TEXT,
  ADD COLUMN IF NOT EXISTS lead_webhook_secret TEXT,
  ADD COLUMN IF NOT EXISTS allowed_origins TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS qualification_prompt TEXT NOT NULL DEFAULT
    'Extract any of these details the visitor has revealed: full name, work email, company name, company size (1-10, 11-50, 51-200, 201-1000, 1000+), and their intent (evaluating, buying, support, other). Only fill fields you are highly confident about from the conversation. Never invent.',
  ADD COLUMN IF NOT EXISTS unanswered_threshold FLOAT NOT NULL DEFAULT 0.65;

-- 2. Extend visitor_chats
ALTER TABLE public.visitor_chats
  ADD COLUMN IF NOT EXISTS session_id UUID,
  ADD COLUMN IF NOT EXISTS was_unanswered BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS confidence FLOAT;

CREATE INDEX IF NOT EXISTS visitor_chats_session_idx ON public.visitor_chats(session_id);
CREATE INDEX IF NOT EXISTS visitor_chats_unanswered_idx ON public.visitor_chats(workspace_id, was_unanswered) WHERE was_unanswered;

-- 3. widget_leads
CREATE TABLE IF NOT EXISTS public.widget_leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  widget_key TEXT NOT NULL,
  session_id UUID NOT NULL,
  name TEXT,
  email TEXT,
  company TEXT,
  company_size TEXT,
  intent TEXT,
  score INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  webhook_delivered_at TIMESTAMPTZ,
  webhook_last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, session_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.widget_leads TO authenticated;
GRANT ALL ON public.widget_leads TO service_role;

ALTER TABLE public.widget_leads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view leads" ON public.widget_leads
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));

CREATE POLICY "Admins can update leads" ON public.widget_leads
  FOR UPDATE TO authenticated
  USING (public.is_workspace_admin(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_admin(workspace_id, auth.uid()));

CREATE POLICY "Admins can delete leads" ON public.widget_leads
  FOR DELETE TO authenticated
  USING (public.is_workspace_admin(workspace_id, auth.uid()));

DROP TRIGGER IF EXISTS widget_leads_set_updated_at ON public.widget_leads;
CREATE TRIGGER widget_leads_set_updated_at
  BEFORE UPDATE ON public.widget_leads
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS widget_leads_ws_idx ON public.widget_leads(workspace_id, created_at DESC);

-- 4. Rate limiting
CREATE TABLE IF NOT EXISTS public.rate_limit_buckets (
  bucket_key TEXT NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket_key, window_start)
);

GRANT ALL ON public.rate_limit_buckets TO service_role;
ALTER TABLE public.rate_limit_buckets ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS rate_limit_buckets_gc_idx ON public.rate_limit_buckets(window_start);

CREATE OR REPLACE FUNCTION public.check_widget_rate_limit(
  _widget_key TEXT,
  _ip TEXT,
  _minute_limit INTEGER DEFAULT 20,
  _hour_limit INTEGER DEFAULT 500
) RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  minute_bucket TIMESTAMPTZ := date_trunc('minute', now());
  hour_bucket TIMESTAMPTZ := date_trunc('hour', now());
  ip_key TEXT := 'ip:' || _widget_key || ':' || _ip;
  key_key TEXT := 'key:' || _widget_key;
  ip_count INTEGER;
  key_count INTEGER;
BEGIN
  IF random() < 0.01 THEN
    DELETE FROM public.rate_limit_buckets WHERE window_start < now() - INTERVAL '2 hours';
  END IF;

  INSERT INTO public.rate_limit_buckets (bucket_key, window_start, count)
  VALUES (ip_key, minute_bucket, 1)
  ON CONFLICT (bucket_key, window_start)
  DO UPDATE SET count = public.rate_limit_buckets.count + 1
  RETURNING count INTO ip_count;

  IF ip_count > _minute_limit THEN RETURN false; END IF;

  INSERT INTO public.rate_limit_buckets (bucket_key, window_start, count)
  VALUES (key_key, hour_bucket, 1)
  ON CONFLICT (bucket_key, window_start)
  DO UPDATE SET count = public.rate_limit_buckets.count + 1
  RETURNING count INTO key_count;

  IF key_count > _hour_limit THEN RETURN false; END IF;
  RETURN true;
END;
$$;

-- 5. get_widget_context (recreated)
CREATE OR REPLACE FUNCTION public.get_widget_context(_widget_key text)
RETURNS TABLE(
  workspace_id uuid,
  bot_name text,
  greeting_message text,
  primary_color text,
  ai_system_prompt text,
  lead_capture_enabled boolean,
  lead_webhook_url text,
  lead_webhook_secret text,
  qualification_prompt text,
  allowed_origins text[],
  unanswered_threshold float
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT w.id, s.bot_name, s.greeting_message, s.primary_color, s.ai_system_prompt,
         s.lead_capture_enabled, s.lead_webhook_url, s.lead_webhook_secret,
         s.qualification_prompt, s.allowed_origins, s.unanswered_threshold
  FROM public.workspaces w
  JOIN public.widget_settings s ON s.workspace_id = w.id
  WHERE w.widget_key = _widget_key;
$$;

-- 6. log_visitor_chat (recreated)
CREATE OR REPLACE FUNCTION public.log_visitor_chat(
  _widget_key text,
  _visitor_message text,
  _ai_response text,
  _citations jsonb,
  _session_id uuid DEFAULT NULL,
  _was_unanswered boolean DEFAULT false,
  _confidence float DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE ws_id UUID;
BEGIN
  SELECT id INTO ws_id FROM public.workspaces WHERE widget_key = _widget_key;
  IF ws_id IS NULL THEN RETURN; END IF;
  INSERT INTO public.visitor_chats (workspace_id, visitor_message, ai_response, citations, session_id, was_unanswered, confidence)
  VALUES (ws_id, _visitor_message, _ai_response, _citations, _session_id, _was_unanswered, _confidence);
END;
$$;

-- 7. Upsert lead + mark webhook (service role only)
CREATE OR REPLACE FUNCTION public.upsert_widget_lead(
  _widget_key text,
  _session_id uuid,
  _name text,
  _email text,
  _company text,
  _company_size text,
  _intent text,
  _score integer
) RETURNS public.widget_leads
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  ws_id UUID;
  result public.widget_leads;
BEGIN
  SELECT id INTO ws_id FROM public.workspaces WHERE widget_key = _widget_key;
  IF ws_id IS NULL THEN RAISE EXCEPTION 'Unknown widget'; END IF;

  INSERT INTO public.widget_leads (workspace_id, widget_key, session_id, name, email, company, company_size, intent, score)
  VALUES (ws_id, _widget_key, _session_id,
          NULLIF(trim(_name), ''),
          NULLIF(lower(trim(_email)), ''),
          NULLIF(trim(_company), ''),
          NULLIF(trim(_company_size), ''),
          NULLIF(trim(_intent), ''),
          COALESCE(_score, 0))
  ON CONFLICT (workspace_id, session_id) DO UPDATE SET
    name = COALESCE(EXCLUDED.name, public.widget_leads.name),
    email = COALESCE(EXCLUDED.email, public.widget_leads.email),
    company = COALESCE(EXCLUDED.company, public.widget_leads.company),
    company_size = COALESCE(EXCLUDED.company_size, public.widget_leads.company_size),
    intent = COALESCE(EXCLUDED.intent, public.widget_leads.intent),
    score = GREATEST(public.widget_leads.score, EXCLUDED.score),
    updated_at = now()
  RETURNING * INTO result;
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_lead_webhook(
  _lead_id uuid,
  _success boolean,
  _error text DEFAULT NULL
) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
  UPDATE public.widget_leads
  SET webhook_delivered_at = CASE WHEN _success THEN now() ELSE webhook_delivered_at END,
      webhook_last_error = CASE WHEN _success THEN NULL ELSE _error END
  WHERE id = _lead_id;
$$;
