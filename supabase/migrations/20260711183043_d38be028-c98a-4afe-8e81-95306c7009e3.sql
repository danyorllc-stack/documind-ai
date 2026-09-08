CREATE OR REPLACE FUNCTION public.create_workspace_with_owner(_company_name text)
RETURNS TABLE (
  id uuid,
  company_name text,
  widget_key text,
  owner_id uuid,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  _user_id uuid := NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
  _workspace_id uuid;
  _clean_name text := NULLIF(btrim(_company_name), '');
BEGIN
  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  IF _clean_name IS NULL OR length(_clean_name) > 80 THEN
    RAISE EXCEPTION 'Invalid workspace name' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.workspaces (owner_id, company_name)
  VALUES (_user_id, _clean_name)
  RETURNING workspaces.id INTO _workspace_id;

  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (_workspace_id, _user_id, 'owner'::public.workspace_role)
  ON CONFLICT (workspace_id, user_id) DO UPDATE
    SET role = 'owner'::public.workspace_role;

  INSERT INTO public.widget_settings (workspace_id)
  VALUES (_workspace_id)
  ON CONFLICT (workspace_id) DO NOTHING;

  RETURN QUERY
  SELECT w.id, w.company_name, w.widget_key, w.owner_id, w.created_at
  FROM public.workspaces AS w
  WHERE w.id = _workspace_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_workspace_with_owner(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_workspace_with_owner(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.create_workspace_with_owner(text) TO authenticated;