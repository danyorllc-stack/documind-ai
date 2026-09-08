
CREATE TABLE public.pro_access_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contact_email text NOT NULL,
  company text,
  team_size text,
  monthly_documents text,
  use_case text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','contacted','approved','declined')),
  admin_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX pro_access_requests_workspace_idx ON public.pro_access_requests(workspace_id, created_at DESC);
CREATE INDEX pro_access_requests_status_idx ON public.pro_access_requests(status, created_at DESC);

GRANT SELECT, INSERT, UPDATE ON public.pro_access_requests TO authenticated;
GRANT ALL ON public.pro_access_requests TO service_role;

ALTER TABLE public.pro_access_requests ENABLE ROW LEVEL SECURITY;

-- Workspace owner can insert requests for their workspace
CREATE POLICY "owner inserts own request"
  ON public.pro_access_requests FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = workspace_id AND w.owner_id = auth.uid())
  );

-- Workspace owner can read their own workspace's requests
CREATE POLICY "owner reads own requests"
  ON public.pro_access_requests FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = workspace_id AND w.owner_id = auth.uid())
  );

-- Super admin can read all
CREATE POLICY "super admin reads all"
  ON public.pro_access_requests FOR SELECT TO authenticated
  USING (auth.uid() = public.get_authorized_super_admin_id());

-- Super admin can update all
CREATE POLICY "super admin updates all"
  ON public.pro_access_requests FOR UPDATE TO authenticated
  USING (auth.uid() = public.get_authorized_super_admin_id())
  WITH CHECK (auth.uid() = public.get_authorized_super_admin_id());

-- updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at_pro_access()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

CREATE TRIGGER pro_access_requests_set_updated_at
BEFORE UPDATE ON public.pro_access_requests
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at_pro_access();
