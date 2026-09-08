
DROP FUNCTION IF EXISTS public.get_widget_context(TEXT);

-- =========================================================
-- Feature 9: Answer Cache
-- =========================================================
CREATE TABLE IF NOT EXISTS public.answer_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  question_embedding vector(1536),
  answer TEXT NOT NULL,
  citations JSONB NOT NULL DEFAULT '[]'::jsonb,
  hit_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_hit_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS answer_cache_ws_idx ON public.answer_cache(workspace_id);
CREATE INDEX IF NOT EXISTS answer_cache_embedding_idx ON public.answer_cache
  USING hnsw (question_embedding vector_cosine_ops);

GRANT SELECT ON public.answer_cache TO authenticated;
GRANT ALL ON public.answer_cache TO service_role;
ALTER TABLE public.answer_cache ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members read cache" ON public.answer_cache;
CREATE POLICY "Members read cache"
ON public.answer_cache FOR SELECT TO authenticated
USING (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid()));

CREATE OR REPLACE FUNCTION public.match_cached_answer(
  _workspace_id UUID,
  query_embedding vector,
  similarity_threshold FLOAT DEFAULT 0.92
) RETURNS TABLE(id UUID, answer TEXT, citations JSONB, similarity DOUBLE PRECISION)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT c.id, c.answer, c.citations,
         1 - (c.question_embedding <=> query_embedding) AS similarity
  FROM public.answer_cache c
  WHERE c.workspace_id = _workspace_id
    AND c.question_embedding IS NOT NULL
    AND (1 - (c.question_embedding <=> query_embedding)) >= similarity_threshold
  ORDER BY c.question_embedding <=> query_embedding
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.cache_answer(
  _workspace_id UUID,
  _question TEXT,
  _embedding vector,
  _answer TEXT,
  _citations JSONB
) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE new_id UUID;
BEGIN
  INSERT INTO public.answer_cache (workspace_id, question, question_embedding, answer, citations)
  VALUES (_workspace_id, LEFT(_question, 2000), _embedding, LEFT(_answer, 8000), COALESCE(_citations, '[]'::jsonb))
  RETURNING id INTO new_id;
  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.bump_cache_hit(_id UUID) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
  UPDATE public.answer_cache
  SET hit_count = hit_count + 1, last_hit_at = now()
  WHERE id = _id;
$$;

CREATE OR REPLACE FUNCTION public.answer_cache_stats(_workspace_id UUID)
RETURNS TABLE(total_entries BIGINT, total_hits BIGINT, top_answers JSONB)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  WITH agg AS (
    SELECT COUNT(*)::bigint AS total_entries,
           COALESCE(SUM(hit_count),0)::bigint AS total_hits
    FROM public.answer_cache WHERE workspace_id = _workspace_id
  ),
  top AS (
    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) AS top_answers
    FROM (
      SELECT id, question, hit_count, last_hit_at
      FROM public.answer_cache
      WHERE workspace_id = _workspace_id
      ORDER BY hit_count DESC, last_hit_at DESC
      LIMIT 10
    ) t
  )
  SELECT agg.total_entries, agg.total_hits, top.top_answers FROM agg, top;
$$;

-- =========================================================
-- Feature 5: Multi-Agent Routing
-- =========================================================
CREATE TABLE IF NOT EXISTS public.agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  system_prompt TEXT NOT NULL,
  tone TEXT NOT NULL DEFAULT 'friendly',
  trigger_keywords TEXT[] NOT NULL DEFAULT '{}',
  is_default BOOLEAN NOT NULL DEFAULT false,
  enabled BOOLEAN NOT NULL DEFAULT true,
  priority INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS agents_ws_idx ON public.agents(workspace_id);
CREATE UNIQUE INDEX IF NOT EXISTS agents_one_default_per_ws
  ON public.agents(workspace_id) WHERE is_default = true;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.agents TO authenticated;
GRANT ALL ON public.agents TO service_role;
ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members read agents" ON public.agents;
CREATE POLICY "Members read agents"
ON public.agents FOR SELECT TO authenticated
USING (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS "Non-viewer members write agents" ON public.agents;
CREATE POLICY "Non-viewer members write agents"
ON public.agents FOR ALL TO authenticated
USING (workspace_id IN (
  SELECT workspace_id FROM public.workspace_members
  WHERE user_id = auth.uid() AND role IN ('owner','admin','member')
))
WITH CHECK (workspace_id IN (
  SELECT workspace_id FROM public.workspace_members
  WHERE user_id = auth.uid() AND role IN ('owner','admin','member')
));

DROP TRIGGER IF EXISTS agents_updated_at ON public.agents;
CREATE TRIGGER agents_updated_at
BEFORE UPDATE ON public.agents
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.list_agents_for_router(_widget_key TEXT)
RETURNS TABLE(id UUID, name TEXT, description TEXT, system_prompt TEXT, tone TEXT, trigger_keywords TEXT[], is_default BOOLEAN, priority INTEGER)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT a.id, a.name, a.description, a.system_prompt, a.tone, a.trigger_keywords, a.is_default, a.priority
  FROM public.agents a
  JOIN public.workspaces w ON w.id = a.workspace_id
  WHERE w.widget_key = _widget_key AND a.enabled = true
  ORDER BY a.is_default DESC, a.priority DESC;
$$;

-- =========================================================
-- Widget settings: cache toggles
-- =========================================================
ALTER TABLE public.widget_settings
  ADD COLUMN IF NOT EXISTS answer_cache_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS cache_threshold DOUBLE PRECISION NOT NULL DEFAULT 0.92;

CREATE OR REPLACE FUNCTION public.get_widget_context(_widget_key TEXT)
RETURNS TABLE(
  workspace_id UUID, bot_name TEXT, greeting_message TEXT, primary_color TEXT,
  ai_system_prompt TEXT, lead_capture_enabled BOOLEAN, lead_webhook_url TEXT,
  lead_webhook_secret TEXT, qualification_prompt TEXT, allowed_origins TEXT[],
  unanswered_threshold DOUBLE PRECISION, slack_webhook_url TEXT,
  escalation_email TEXT, escalation_enabled BOOLEAN,
  sentiment_threshold DOUBLE PRECISION, voice_enabled BOOLEAN, voice_id TEXT,
  answer_cache_enabled BOOLEAN, cache_threshold DOUBLE PRECISION
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT w.id, s.bot_name, s.greeting_message, s.primary_color, s.ai_system_prompt,
         s.lead_capture_enabled, s.lead_webhook_url, s.lead_webhook_secret,
         s.qualification_prompt, s.allowed_origins, s.unanswered_threshold,
         s.slack_webhook_url, s.escalation_email, s.escalation_enabled,
         s.sentiment_threshold, s.voice_enabled, s.voice_id,
         s.answer_cache_enabled, s.cache_threshold
  FROM public.workspaces w
  JOIN public.widget_settings s ON s.workspace_id = w.id
  WHERE w.widget_key = _widget_key;
$$;
