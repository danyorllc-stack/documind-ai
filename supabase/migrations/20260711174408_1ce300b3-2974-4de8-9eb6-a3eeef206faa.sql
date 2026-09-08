-- Belt-and-suspenders: even if a future GRANT gives anon/authenticated INSERT,
-- RLS will still reject direct client inserts. Service role bypasses RLS, so the
-- upsert_widget_lead RPC (SECURITY DEFINER, owned by postgres) is unaffected.
DROP POLICY IF EXISTS "Deny direct inserts on widget_leads" ON public.widget_leads;
CREATE POLICY "Deny direct inserts on widget_leads"
ON public.widget_leads
FOR INSERT
TO anon, authenticated
WITH CHECK (false);