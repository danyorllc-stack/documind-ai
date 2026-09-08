GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspaces TO authenticated;
GRANT ALL ON public.workspaces TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_members TO authenticated;
GRANT ALL ON public.workspace_members TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.widget_settings TO authenticated;
GRANT ALL ON public.widget_settings TO service_role;

GRANT SELECT ON public.legal_documents TO authenticated;
GRANT ALL ON public.legal_documents TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_document_acceptances TO authenticated;
GRANT ALL ON public.user_document_acceptances TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'workspaces'
      AND policyname = 'owners can read their own workspace before membership bootstrap'
  ) THEN
    CREATE POLICY "owners can read their own workspace before membership bootstrap"
      ON public.workspaces
      FOR SELECT
      TO authenticated
      USING (owner_id = auth.uid());
  END IF;
END $$;