
-- Extensions
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Wipe previous single-tenant tables (no prod data)
DROP FUNCTION IF EXISTS public.match_document_chunks(vector, integer);
DROP TABLE IF EXISTS public.document_chunks CASCADE;
DROP TABLE IF EXISTS public.documents CASCADE;

-- Enum for workspace roles
DO $$ BEGIN
  CREATE TYPE public.workspace_role AS ENUM ('owner', 'admin', 'member');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 1. workspaces
CREATE TABLE public.workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_name TEXT NOT NULL,
  widget_key TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(18), 'hex'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspaces TO authenticated;
GRANT ALL ON public.workspaces TO service_role;
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;

-- 2. workspace_members
CREATE TABLE public.workspace_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.workspace_role NOT NULL DEFAULT 'member',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, user_id)
);
CREATE INDEX ON public.workspace_members(user_id);
CREATE INDEX ON public.workspace_members(workspace_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_members TO authenticated;
GRANT ALL ON public.workspace_members TO service_role;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;

-- Helper: is member (SECURITY DEFINER to avoid recursion)
CREATE OR REPLACE FUNCTION public.is_workspace_member(_workspace_id UUID, _user_id UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.workspace_members
                 WHERE workspace_id = _workspace_id AND user_id = _user_id);
$$;

CREATE OR REPLACE FUNCTION public.workspace_role_of(_workspace_id UUID, _user_id UUID)
RETURNS public.workspace_role LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM public.workspace_members
  WHERE workspace_id = _workspace_id AND user_id = _user_id;
$$;

CREATE OR REPLACE FUNCTION public.is_workspace_admin(_workspace_id UUID, _user_id UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.workspace_members
                 WHERE workspace_id = _workspace_id AND user_id = _user_id
                 AND role IN ('owner', 'admin'));
$$;

-- Policies: workspaces
CREATE POLICY "members can read workspaces" ON public.workspaces
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(id, auth.uid()));
CREATE POLICY "any authed user can create workspace as owner" ON public.workspaces
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());
CREATE POLICY "owner/admin can update workspace" ON public.workspaces
  FOR UPDATE TO authenticated
  USING (public.is_workspace_admin(id, auth.uid()))
  WITH CHECK (public.is_workspace_admin(id, auth.uid()));
CREATE POLICY "owner can delete workspace" ON public.workspaces
  FOR DELETE TO authenticated
  USING (owner_id = auth.uid());

-- Policies: workspace_members
CREATE POLICY "members can read their workspace's memberships" ON public.workspace_members
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "admins can add members" ON public.workspace_members
  FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_admin(workspace_id, auth.uid()) OR user_id = auth.uid());
CREATE POLICY "admins can update roles" ON public.workspace_members
  FOR UPDATE TO authenticated
  USING (public.is_workspace_admin(workspace_id, auth.uid()));
CREATE POLICY "admins can remove members; users can leave" ON public.workspace_members
  FOR DELETE TO authenticated
  USING (public.is_workspace_admin(workspace_id, auth.uid()) OR user_id = auth.uid());

-- 3. workspace_invites
CREATE TABLE public.workspace_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role public.workspace_role NOT NULL DEFAULT 'member',
  token TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
  invited_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  accepted_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '14 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON public.workspace_invites(workspace_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_invites TO authenticated;
GRANT ALL ON public.workspace_invites TO service_role;
ALTER TABLE public.workspace_invites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admins can manage invites" ON public.workspace_invites
  FOR ALL TO authenticated
  USING (public.is_workspace_admin(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_admin(workspace_id, auth.uid()));

-- 4. documents
CREATE TABLE public.documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'uploading',
  page_count INTEGER,
  chunk_count INTEGER,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON public.documents(workspace_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.documents TO authenticated;
GRANT ALL ON public.documents TO service_role;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members read documents" ON public.documents
  FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "members write documents" ON public.documents
  FOR INSERT TO authenticated WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "members update documents" ON public.documents
  FOR UPDATE TO authenticated USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "admins delete documents" ON public.documents
  FOR DELETE TO authenticated USING (public.is_workspace_admin(workspace_id, auth.uid()));

-- 5. document_chunks
CREATE TABLE public.document_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  embedding vector(1536),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON public.document_chunks(workspace_id);
CREATE INDEX ON public.document_chunks(document_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.document_chunks TO authenticated;
GRANT ALL ON public.document_chunks TO service_role;
ALTER TABLE public.document_chunks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members read chunks" ON public.document_chunks
  FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "members write chunks" ON public.document_chunks
  FOR INSERT TO authenticated WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "members delete chunks" ON public.document_chunks
  FOR DELETE TO authenticated USING (public.is_workspace_member(workspace_id, auth.uid()));

-- 6. widget_settings
CREATE TABLE public.widget_settings (
  workspace_id UUID PRIMARY KEY REFERENCES public.workspaces(id) ON DELETE CASCADE,
  bot_name TEXT NOT NULL DEFAULT 'DocuMind Assistant',
  greeting_message TEXT NOT NULL DEFAULT 'Hi! Ask me anything about our docs.',
  primary_color TEXT NOT NULL DEFAULT '#8B5CF6',
  ai_system_prompt TEXT NOT NULL DEFAULT 'You are a helpful support agent. Use ONLY the provided context to answer. If the answer is not in the docs, say you don''t know and suggest contacting support. Always cite sources as [Page N · FileName.pdf] after each claim.',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.widget_settings TO authenticated;
GRANT ALL ON public.widget_settings TO service_role;
ALTER TABLE public.widget_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members read widget settings" ON public.widget_settings
  FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "admins upsert widget settings" ON public.widget_settings
  FOR INSERT TO authenticated WITH CHECK (public.is_workspace_admin(workspace_id, auth.uid()));
CREATE POLICY "admins update widget settings" ON public.widget_settings
  FOR UPDATE TO authenticated USING (public.is_workspace_admin(workspace_id, auth.uid()));

-- 7. visitor_chats
CREATE TABLE public.visitor_chats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  visitor_message TEXT NOT NULL,
  ai_response TEXT NOT NULL,
  citations JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON public.visitor_chats(workspace_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.visitor_chats TO authenticated;
GRANT ALL ON public.visitor_chats TO service_role;
ALTER TABLE public.visitor_chats ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members read chat logs" ON public.visitor_chats
  FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id, auth.uid()));
-- No public insert policy; visitor chats are written via SECURITY DEFINER function.

-- Trigger: auto-create workspace + widget_settings on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  new_ws_id UUID;
  display_name TEXT;
BEGIN
  display_name := COALESCE(NEW.raw_user_meta_data->>'company_name', split_part(NEW.email, '@', 1) || '''s workspace');
  INSERT INTO public.workspaces (owner_id, company_name)
  VALUES (NEW.id, display_name)
  RETURNING id INTO new_ws_id;

  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (new_ws_id, NEW.id, 'owner');

  INSERT INTO public.widget_settings (workspace_id) VALUES (new_ws_id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Trigger: updated_at on widget_settings
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;
CREATE TRIGGER widget_settings_updated_at
  BEFORE UPDATE ON public.widget_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- RPCs for retrieval
CREATE OR REPLACE FUNCTION public.match_document_chunks(
  _workspace_id UUID,
  query_embedding vector,
  match_count INTEGER DEFAULT 4
)
RETURNS TABLE (
  id UUID, document_id UUID, content TEXT, metadata JSONB,
  file_name TEXT, similarity DOUBLE PRECISION
)
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.id, c.document_id, c.content, c.metadata, d.file_name,
         1 - (c.embedding <=> query_embedding) AS similarity
  FROM public.document_chunks c
  JOIN public.documents d ON d.id = c.document_id
  WHERE c.workspace_id = _workspace_id
    AND c.embedding IS NOT NULL
    AND d.status = 'ready'
  ORDER BY c.embedding <=> query_embedding
  LIMIT match_count;
$$;

-- Public widget resolvers (SECURITY DEFINER — no direct table access needed)
CREATE OR REPLACE FUNCTION public.get_widget_context(_widget_key TEXT)
RETURNS TABLE (
  workspace_id UUID, bot_name TEXT, greeting_message TEXT,
  primary_color TEXT, ai_system_prompt TEXT
)
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT w.id, s.bot_name, s.greeting_message, s.primary_color, s.ai_system_prompt
  FROM public.workspaces w
  JOIN public.widget_settings s ON s.workspace_id = w.id
  WHERE w.widget_key = _widget_key;
$$;

CREATE OR REPLACE FUNCTION public.match_chunks_by_widget_key(
  _widget_key TEXT,
  query_embedding vector,
  match_count INTEGER DEFAULT 4
)
RETURNS TABLE (
  id UUID, document_id UUID, content TEXT, metadata JSONB,
  file_name TEXT, similarity DOUBLE PRECISION
)
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.id, c.document_id, c.content, c.metadata, d.file_name,
         1 - (c.embedding <=> query_embedding) AS similarity
  FROM public.document_chunks c
  JOIN public.documents d ON d.id = c.document_id
  JOIN public.workspaces w ON w.id = c.workspace_id
  WHERE w.widget_key = _widget_key
    AND c.embedding IS NOT NULL
    AND d.status = 'ready'
  ORDER BY c.embedding <=> query_embedding
  LIMIT match_count;
$$;

CREATE OR REPLACE FUNCTION public.log_visitor_chat(
  _widget_key TEXT,
  _visitor_message TEXT,
  _ai_response TEXT,
  _citations JSONB
)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE ws_id UUID;
BEGIN
  SELECT id INTO ws_id FROM public.workspaces WHERE widget_key = _widget_key;
  IF ws_id IS NULL THEN RETURN; END IF;
  INSERT INTO public.visitor_chats (workspace_id, visitor_message, ai_response, citations)
  VALUES (ws_id, _visitor_message, _ai_response, _citations);
END;
$$;

-- Allow anon + authenticated to call the public widget functions
GRANT EXECUTE ON FUNCTION public.get_widget_context(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.match_chunks_by_widget_key(TEXT, vector, INTEGER) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_visitor_chat(TEXT, TEXT, TEXT, JSONB) TO anon, authenticated;
