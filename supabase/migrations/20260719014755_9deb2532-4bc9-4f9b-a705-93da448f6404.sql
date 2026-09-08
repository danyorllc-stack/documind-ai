-- rotate_widget_key: admin-only widget key rotation with DB-level authorization.
-- Adds key_rotated_at bookkeeping column to workspaces so we can track cadence.

ALTER TABLE public.workspaces
  ADD COLUMN IF NOT EXISTS key_rotated_at timestamptz;

CREATE OR REPLACE FUNCTION public.rotate_widget_key(_workspace_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE new_key text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'unauthenticated' USING ERRCODE = '42501';
  END IF;
  IF NOT private.is_workspace_admin(_workspace_id, auth.uid()) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  new_key := encode(gen_random_bytes(32), 'hex');

  UPDATE public.workspaces
     SET widget_key = new_key,
         key_rotated_at = now()
   WHERE id = _workspace_id;

  RETURN new_key;
END $$;

REVOKE EXECUTE ON FUNCTION public.rotate_widget_key(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rotate_widget_key(uuid) TO authenticated;