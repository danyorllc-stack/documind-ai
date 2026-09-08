
-- Lock down SECURITY DEFINER function execution to only the roles that need it
REVOKE EXECUTE ON FUNCTION public.match_document_chunks(uuid, vector, integer) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.match_document_chunks(uuid, vector, integer) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.get_widget_context(text) FROM PUBLIC, authenticated;
GRANT  EXECUTE ON FUNCTION public.get_widget_context(text) TO anon;

REVOKE EXECUTE ON FUNCTION public.log_visitor_chat(text, text, text, jsonb) FROM PUBLIC, authenticated;
GRANT  EXECUTE ON FUNCTION public.log_visitor_chat(text, text, text, jsonb) TO anon;

REVOKE EXECUTE ON FUNCTION public.match_chunks_by_widget_key(text, vector, integer) FROM PUBLIC, authenticated;
GRANT  EXECUTE ON FUNCTION public.match_chunks_by_widget_key(text, vector, integer) TO anon;

-- Internal RLS helpers: no external callers need these
REVOKE EXECUTE ON FUNCTION public.is_workspace_member(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.workspace_role_of(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_workspace_admin(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- document_chunks: restrict destructive changes to admins, add missing UPDATE policy
DROP POLICY IF EXISTS "members delete chunks" ON public.document_chunks;
CREATE POLICY "admins delete chunks" ON public.document_chunks
  FOR DELETE TO authenticated
  USING (public.is_workspace_admin(workspace_id, auth.uid()));
CREATE POLICY "admins update chunks" ON public.document_chunks
  FOR UPDATE TO authenticated
  USING (public.is_workspace_admin(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_admin(workspace_id, auth.uid()));

-- visitor_chats: make intent explicit — no direct client inserts.
-- All writes go through the SECURITY DEFINER function log_visitor_chat, which
-- bypasses RLS as its owner. Deny direct INSERT from anon/authenticated.
CREATE POLICY "no direct visitor chat inserts" ON public.visitor_chats
  FOR INSERT TO anon, authenticated
  WITH CHECK (false);

-- workspace_invites: let an invitee read their own pending invite by email
CREATE POLICY "invitees can read their own invite" ON public.workspace_invites
  FOR SELECT TO authenticated
  USING (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
