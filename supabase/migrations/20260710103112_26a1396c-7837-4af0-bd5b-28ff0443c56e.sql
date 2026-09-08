DROP POLICY IF EXISTS "Non-viewer members write agents" ON public.agents;

CREATE POLICY "Admins write agents"
ON public.agents
FOR ALL
TO authenticated
USING (
  workspace_id IN (
    SELECT workspace_id FROM public.workspace_members
    WHERE user_id = auth.uid() AND role IN ('owner','admin')
  )
)
WITH CHECK (
  workspace_id IN (
    SELECT workspace_id FROM public.workspace_members
    WHERE user_id = auth.uid() AND role IN ('owner','admin')
  )
);