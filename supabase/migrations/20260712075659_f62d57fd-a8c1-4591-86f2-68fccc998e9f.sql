
-- ============================================================
-- P1: Turnstile token replay protection
-- ============================================================
CREATE TABLE IF NOT EXISTS public.turnstile_tokens_seen (
  token_hash TEXT PRIMARY KEY,
  seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Service role only; no anon/authenticated grants (server-only table).
GRANT ALL ON public.turnstile_tokens_seen TO service_role;

ALTER TABLE public.turnstile_tokens_seen ENABLE ROW LEVEL SECURITY;
-- No policies = default deny for non-service_role. service_role bypasses RLS.

CREATE INDEX IF NOT EXISTS turnstile_tokens_seen_seen_at_idx
  ON public.turnstile_tokens_seen (seen_at);

-- Atomic "claim" — returns true when the token was NEW (allowed), false when already seen.
CREATE OR REPLACE FUNCTION public.claim_turnstile_token(_token_hash TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Prune old rows opportunistically (>10 min old, Turnstile TTL ~5 min).
  DELETE FROM public.turnstile_tokens_seen
   WHERE seen_at < now() - INTERVAL '10 minutes';

  INSERT INTO public.turnstile_tokens_seen (token_hash) VALUES (_token_hash);
  RETURN TRUE;
EXCEPTION WHEN unique_violation THEN
  RETURN FALSE;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.claim_turnstile_token(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_turnstile_token(TEXT) TO service_role;

-- ============================================================
-- P1: Signup metadata sanitization (workspace name bounds)
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  new_ws_id UUID;
  raw_name TEXT;
  display_name TEXT;
BEGIN
  raw_name := NEW.raw_user_meta_data->>'company_name';
  -- Sanitize: strip control chars (incl. newlines/tabs), collapse whitespace, trim, cap length.
  IF raw_name IS NOT NULL THEN
    raw_name := regexp_replace(raw_name, '[[:cntrl:]]', '', 'g');
    raw_name := regexp_replace(raw_name, '\s+', ' ', 'g');
    raw_name := btrim(raw_name);
    IF length(raw_name) = 0 THEN raw_name := NULL; END IF;
    IF raw_name IS NOT NULL AND length(raw_name) > 200 THEN
      raw_name := substr(raw_name, 1, 200);
    END IF;
  END IF;

  display_name := COALESCE(raw_name, split_part(NEW.email, '@', 1) || '''s workspace');
  -- Safety net: always cap final value.
  IF length(display_name) > 200 THEN display_name := substr(display_name, 1, 200); END IF;

  INSERT INTO public.workspaces (owner_id, company_name)
  VALUES (NEW.id, display_name)
  RETURNING id INTO new_ws_id;

  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (new_ws_id, NEW.id, 'owner');

  INSERT INTO public.widget_settings (workspace_id) VALUES (new_ws_id);
  RETURN NEW;
END;
$$;

-- ============================================================
-- P2: Answer cache invalidation on knowledge changes
-- ============================================================
CREATE OR REPLACE FUNCTION public.invalidate_answer_cache_for_workspace()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  ws_id UUID;
BEGIN
  ws_id := COALESCE(NEW.workspace_id, OLD.workspace_id);
  IF ws_id IS NOT NULL THEN
    DELETE FROM public.answer_cache WHERE workspace_id = ws_id;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.invalidate_answer_cache_for_workspace() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS documents_invalidate_cache ON public.documents;
CREATE TRIGGER documents_invalidate_cache
  AFTER INSERT OR UPDATE OR DELETE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.invalidate_answer_cache_for_workspace();

DROP TRIGGER IF EXISTS agents_invalidate_cache ON public.agents;
CREATE TRIGGER agents_invalidate_cache
  AFTER INSERT OR UPDATE OR DELETE ON public.agents
  FOR EACH ROW EXECUTE FUNCTION public.invalidate_answer_cache_for_workspace();

DROP TRIGGER IF EXISTS widget_settings_invalidate_cache ON public.widget_settings;
CREATE TRIGGER widget_settings_invalidate_cache
  AFTER UPDATE OF ai_system_prompt, answer_cache_enabled, cache_threshold ON public.widget_settings
  FOR EACH ROW EXECUTE FUNCTION public.invalidate_answer_cache_for_workspace();
