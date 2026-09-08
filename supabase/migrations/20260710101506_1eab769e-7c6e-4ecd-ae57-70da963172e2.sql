CREATE TABLE IF NOT EXISTS public.audit_log (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_email TEXT,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  ip_address TEXT,
  user_agent TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_log_workspace_created_idx
  ON public.audit_log (workspace_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_actor_idx
  ON public.audit_log (actor_user_id, created_at DESC);

GRANT SELECT ON public.audit_log TO authenticated;
GRANT ALL ON public.audit_log TO service_role;

ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- Only workspace owners/admins can read audit entries for their workspace.
CREATE POLICY "Workspace admins can read audit log"
  ON public.audit_log
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.workspace_members m
      WHERE m.workspace_id = audit_log.workspace_id
        AND m.user_id = auth.uid()
        AND m.role IN ('owner', 'admin')
    )
  );
-- No INSERT/UPDATE/DELETE policy: writes go through service_role only.

-- Server-side helper that appends an audit entry. SECURITY DEFINER because
-- authenticated users cannot INSERT into audit_log directly (by design).
CREATE OR REPLACE FUNCTION public.write_audit_log(
  _workspace_id UUID,
  _actor_user_id UUID,
  _actor_email TEXT,
  _action TEXT,
  _target_type TEXT,
  _target_id TEXT,
  _ip TEXT,
  _user_agent TEXT,
  _metadata JSONB
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE new_id UUID;
BEGIN
  INSERT INTO public.audit_log (workspace_id, actor_user_id, actor_email, action, target_type, target_id, ip_address, user_agent, metadata)
  VALUES (_workspace_id, _actor_user_id, LEFT(COALESCE(_actor_email, ''), 320),
          LEFT(_action, 100), LEFT(COALESCE(_target_type, ''), 60),
          LEFT(COALESCE(_target_id, ''), 200), LEFT(COALESCE(_ip, ''), 64),
          LEFT(COALESCE(_user_agent, ''), 400),
          COALESCE(_metadata, '{}'::jsonb))
  RETURNING id INTO new_id;
  RETURN new_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.write_audit_log(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.write_audit_log(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) TO service_role;