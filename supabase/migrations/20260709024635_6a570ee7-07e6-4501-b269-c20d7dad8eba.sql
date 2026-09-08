CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TABLE public.proactive_nudges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  title text NOT NULL,
  message text NOT NULL,
  trigger_type text NOT NULL CHECK (trigger_type IN ('time_on_page','exit_intent','scroll_depth','idle')),
  trigger_value integer NOT NULL DEFAULT 15,
  url_pattern text,
  cta_label text,
  cta_url text,
  priority integer NOT NULL DEFAULT 0,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.proactive_nudges TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.proactive_nudges TO authenticated;
GRANT ALL ON public.proactive_nudges TO service_role;

ALTER TABLE public.proactive_nudges ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read enabled nudges"
  ON public.proactive_nudges FOR SELECT
  TO anon, authenticated
  USING (enabled = true);

CREATE POLICY "Members manage nudges"
  ON public.proactive_nudges FOR ALL
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.workspace_members m WHERE m.workspace_id = proactive_nudges.workspace_id AND m.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.workspace_members m WHERE m.workspace_id = proactive_nudges.workspace_id AND m.user_id = auth.uid()));

CREATE INDEX idx_proactive_nudges_workspace ON public.proactive_nudges(workspace_id, enabled, priority DESC);

CREATE TRIGGER update_proactive_nudges_updated_at
  BEFORE UPDATE ON public.proactive_nudges
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();