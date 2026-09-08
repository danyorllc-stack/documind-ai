-- C2: Split overbroad FOR ALL policies into read-any-member, write-admin-only.

DROP POLICY IF EXISTS "workspace members manage experiments" ON public.experiments;
CREATE POLICY "workspace members read experiments"
  ON public.experiments FOR SELECT TO authenticated
  USING (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid()));
CREATE POLICY "workspace admins insert experiments"
  ON public.experiments FOR INSERT TO authenticated
  WITH CHECK (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid() AND role IN ('owner','admin')));
CREATE POLICY "workspace admins update experiments"
  ON public.experiments FOR UPDATE TO authenticated
  USING (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid() AND role IN ('owner','admin')))
  WITH CHECK (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid() AND role IN ('owner','admin')));
CREATE POLICY "workspace admins delete experiments"
  ON public.experiments FOR DELETE TO authenticated
  USING (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid() AND role IN ('owner','admin')));

DROP POLICY IF EXISTS "workspace members manage clusters" ON public.unanswered_clusters;
CREATE POLICY "workspace members read clusters"
  ON public.unanswered_clusters FOR SELECT TO authenticated
  USING (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid()));
CREATE POLICY "workspace admins insert clusters"
  ON public.unanswered_clusters FOR INSERT TO authenticated
  WITH CHECK (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid() AND role IN ('owner','admin')));
CREATE POLICY "workspace admins update clusters"
  ON public.unanswered_clusters FOR UPDATE TO authenticated
  USING (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid() AND role IN ('owner','admin')))
  WITH CHECK (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid() AND role IN ('owner','admin')));
CREATE POLICY "workspace admins delete clusters"
  ON public.unanswered_clusters FOR DELETE TO authenticated
  USING (workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid() AND role IN ('owner','admin')));

-- H3: BEFORE UPDATE trigger reverts protected columns for Data API callers.
-- SECURITY DEFINER RPCs and service_role bypass by design.
CREATE OR REPLACE FUNCTION public.guard_escalation_alert_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  caller text := current_setting('request.jwt.claim.role', true);
BEGIN
  -- Only enforce for regular authenticated Data API calls.
  -- SECURITY DEFINER functions execute as the definer (postgres) and skip.
  -- service_role writes also skip.
  IF caller IS DISTINCT FROM 'authenticated' THEN
    RETURN NEW;
  END IF;

  NEW.workspace_id       := OLD.workspace_id;
  NEW.session_id         := OLD.session_id;
  NEW.reason             := OLD.reason;
  NEW.sentiment          := OLD.sentiment;
  NEW.transcript_excerpt := OLD.transcript_excerpt;
  NEW.visitor_email      := OLD.visitor_email;
  NEW.visitor_name       := OLD.visitor_name;
  NEW.slack_delivered_at := OLD.slack_delivered_at;
  NEW.slack_error        := OLD.slack_error;
  NEW.email_delivered_at := OLD.email_delivered_at;
  NEW.email_error        := OLD.email_error;
  NEW.client_ip          := OLD.client_ip;
  NEW.created_at         := OLD.created_at;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_escalation_alert_columns ON public.escalation_alerts;
CREATE TRIGGER trg_guard_escalation_alert_columns
  BEFORE UPDATE ON public.escalation_alerts
  FOR EACH ROW EXECUTE FUNCTION public.guard_escalation_alert_columns();