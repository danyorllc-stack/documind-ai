
-- ============================================================
-- Move SECURITY DEFINER helpers out of exposed public schema
-- ============================================================

-- 1. Create private schema (not exposed via PostgREST/Data API)
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- 2. Recreate RLS helper functions in `private` schema
CREATE OR REPLACE FUNCTION private.is_workspace_member(_workspace_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.workspace_members
                 WHERE workspace_id = _workspace_id AND user_id = _user_id);
$$;

CREATE OR REPLACE FUNCTION private.is_workspace_admin(_workspace_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.workspace_members
                 WHERE workspace_id = _workspace_id AND user_id = _user_id
                 AND role IN ('owner','admin'));
$$;

CREATE OR REPLACE FUNCTION private.workspace_role_of(_workspace_id uuid, _user_id uuid)
RETURNS public.workspace_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM public.workspace_members
  WHERE workspace_id = _workspace_id AND user_id = _user_id;
$$;

CREATE OR REPLACE FUNCTION private.match_document_chunks(_workspace_id uuid, query_embedding vector, match_count integer DEFAULT 4)
RETURNS TABLE(id uuid, document_id uuid, content text, metadata jsonb, file_name text, similarity double precision)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_workspace_member(_workspace_id, auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT c.id, c.document_id, c.content, c.metadata, d.file_name,
           1 - (c.embedding <=> query_embedding) AS similarity
    FROM public.document_chunks c
    JOIN public.documents d ON d.id = c.document_id
    WHERE c.workspace_id = _workspace_id
      AND c.embedding IS NOT NULL
      AND d.status = 'ready'
    ORDER BY c.embedding <=> query_embedding
    LIMIT match_count;
END;
$$;

REVOKE ALL ON FUNCTION private.is_workspace_member(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_workspace_admin(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.workspace_role_of(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.match_document_chunks(uuid, vector, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_workspace_member(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_workspace_admin(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.workspace_role_of(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.match_document_chunks(uuid, vector, integer) TO authenticated, service_role;

-- 3. Drop old RLS policies (they reference public.is_workspace_*)
DROP POLICY IF EXISTS "admins delete chunks" ON public.document_chunks;
DROP POLICY IF EXISTS "admins update chunks" ON public.document_chunks;
DROP POLICY IF EXISTS "members read chunks" ON public.document_chunks;
DROP POLICY IF EXISTS "members write chunks" ON public.document_chunks;
DROP POLICY IF EXISTS "admins delete documents" ON public.documents;
DROP POLICY IF EXISTS "members read documents" ON public.documents;
DROP POLICY IF EXISTS "members update documents" ON public.documents;
DROP POLICY IF EXISTS "members write documents" ON public.documents;
DROP POLICY IF EXISTS "members read chat logs" ON public.visitor_chats;
DROP POLICY IF EXISTS "Admins can delete leads" ON public.widget_leads;
DROP POLICY IF EXISTS "Admins can update leads" ON public.widget_leads;
DROP POLICY IF EXISTS "Members can view leads" ON public.widget_leads;
DROP POLICY IF EXISTS "admins update widget settings" ON public.widget_settings;
DROP POLICY IF EXISTS "admins upsert widget settings" ON public.widget_settings;
DROP POLICY IF EXISTS "members read widget settings" ON public.widget_settings;
DROP POLICY IF EXISTS "admins can manage invites" ON public.workspace_invites;
DROP POLICY IF EXISTS "admins add members" ON public.workspace_members;
DROP POLICY IF EXISTS "admins can remove members; users can leave" ON public.workspace_members;
DROP POLICY IF EXISTS "admins can update roles" ON public.workspace_members;
DROP POLICY IF EXISTS "members can read their workspace's memberships" ON public.workspace_members;
DROP POLICY IF EXISTS "members can read workspaces" ON public.workspaces;
DROP POLICY IF EXISTS "owner/admin can update workspace" ON public.workspaces;

-- 4. Drop the old public helper functions (now unused)
DROP FUNCTION IF EXISTS public.is_workspace_member(uuid, uuid);
DROP FUNCTION IF EXISTS public.is_workspace_admin(uuid, uuid);
DROP FUNCTION IF EXISTS public.workspace_role_of(uuid, uuid);
DROP FUNCTION IF EXISTS public.match_document_chunks(uuid, vector, integer);

-- 5. Recreate all RLS policies pointing to private.*
CREATE POLICY "members read chunks" ON public.document_chunks FOR SELECT USING (private.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "members write chunks" ON public.document_chunks FOR INSERT WITH CHECK (private.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "admins update chunks" ON public.document_chunks FOR UPDATE USING (private.is_workspace_admin(workspace_id, auth.uid())) WITH CHECK (private.is_workspace_admin(workspace_id, auth.uid()));
CREATE POLICY "admins delete chunks" ON public.document_chunks FOR DELETE USING (private.is_workspace_admin(workspace_id, auth.uid()));

CREATE POLICY "members read documents" ON public.documents FOR SELECT USING (private.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "members write documents" ON public.documents FOR INSERT WITH CHECK (private.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "members update documents" ON public.documents FOR UPDATE USING (private.is_workspace_member(workspace_id, auth.uid())) WITH CHECK (private.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "admins delete documents" ON public.documents FOR DELETE USING (private.is_workspace_admin(workspace_id, auth.uid()));

CREATE POLICY "members read chat logs" ON public.visitor_chats FOR SELECT USING (private.is_workspace_member(workspace_id, auth.uid()));

CREATE POLICY "Members can view leads" ON public.widget_leads FOR SELECT USING (private.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "Admins can update leads" ON public.widget_leads FOR UPDATE USING (private.is_workspace_admin(workspace_id, auth.uid())) WITH CHECK (private.is_workspace_admin(workspace_id, auth.uid()));
CREATE POLICY "Admins can delete leads" ON public.widget_leads FOR DELETE USING (private.is_workspace_admin(workspace_id, auth.uid()));

CREATE POLICY "members read widget settings" ON public.widget_settings FOR SELECT USING (private.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "admins upsert widget settings" ON public.widget_settings FOR INSERT WITH CHECK (private.is_workspace_admin(workspace_id, auth.uid()));
CREATE POLICY "admins update widget settings" ON public.widget_settings FOR UPDATE USING (private.is_workspace_admin(workspace_id, auth.uid()));

CREATE POLICY "admins can manage invites" ON public.workspace_invites FOR ALL USING (private.is_workspace_admin(workspace_id, auth.uid())) WITH CHECK (private.is_workspace_admin(workspace_id, auth.uid()));

CREATE POLICY "members can read their workspace's memberships" ON public.workspace_members FOR SELECT USING (private.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "admins add members" ON public.workspace_members FOR INSERT WITH CHECK (private.is_workspace_admin(workspace_id, auth.uid()));
CREATE POLICY "admins can update roles" ON public.workspace_members FOR UPDATE USING (private.is_workspace_admin(workspace_id, auth.uid()));
CREATE POLICY "admins can remove members; users can leave" ON public.workspace_members FOR DELETE USING (private.is_workspace_admin(workspace_id, auth.uid()) OR user_id = auth.uid());

CREATE POLICY "members can read workspaces" ON public.workspaces FOR SELECT USING (private.is_workspace_member(id, auth.uid()));
CREATE POLICY "owner/admin can update workspace" ON public.workspaces FOR UPDATE USING (private.is_workspace_admin(id, auth.uid())) WITH CHECK (private.is_workspace_admin(id, auth.uid()));

-- 6. Lock down the 3 widget public RPCs — remove anon/authenticated EXECUTE.
--    The widget loader runs server-side and will call these via service_role.
REVOKE EXECUTE ON FUNCTION public.get_widget_public_context(text) FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.list_widget_actions_public(text) FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.list_widget_nudges_public(text) FROM anon, authenticated, PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_widget_public_context(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.list_widget_actions_public(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.list_widget_nudges_public(text) TO service_role;
