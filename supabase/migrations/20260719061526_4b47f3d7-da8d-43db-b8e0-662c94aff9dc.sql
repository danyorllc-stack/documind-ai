
-- Requests submitted by end-visitors via widget "Request my data deletion"
CREATE TABLE public.data_deletion_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  widget_key TEXT NOT NULL,
  visitor_email TEXT NOT NULL,
  reason TEXT,
  ip_address TEXT,
  user_agent TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | approved | rejected
  processed_by UUID REFERENCES auth.users(id),
  processed_at TIMESTAMPTZ,
  processed_notes TEXT,
  deleted_row_count INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (status IN ('pending','approved','rejected'))
);

CREATE INDEX idx_ddr_status_created ON public.data_deletion_requests (status, created_at DESC);
CREATE INDEX idx_ddr_workspace ON public.data_deletion_requests (workspace_id);

GRANT SELECT, UPDATE ON public.data_deletion_requests TO authenticated;
GRANT ALL ON public.data_deletion_requests TO service_role;

ALTER TABLE public.data_deletion_requests ENABLE ROW LEVEL SECURITY;

-- Only the two hardcoded super-admin emails can see/manage these requests.
CREATE POLICY "super_admin_select_ddr" ON public.data_deletion_requests
  FOR SELECT TO authenticated
  USING (
    (SELECT lower(email) FROM auth.users WHERE id = auth.uid())
      IN ('owner@example.com','admin@example.com')
  );

CREATE POLICY "super_admin_update_ddr" ON public.data_deletion_requests
  FOR UPDATE TO authenticated
  USING (
    (SELECT lower(email) FROM auth.users WHERE id = auth.uid())
      IN ('owner@example.com','admin@example.com')
  )
  WITH CHECK (
    (SELECT lower(email) FROM auth.users WHERE id = auth.uid())
      IN ('owner@example.com','admin@example.com')
  );

CREATE TRIGGER trg_ddr_updated_at
  BEFORE UPDATE ON public.data_deletion_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at_column();
