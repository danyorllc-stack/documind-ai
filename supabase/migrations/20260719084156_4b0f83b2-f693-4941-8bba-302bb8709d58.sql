-- Harden account suspension controls and history tracking.

-- Browser-authenticated clients should not be able to mutate account state directly.
REVOKE INSERT, UPDATE, DELETE ON public.user_account_state FROM anon, authenticated;
DROP POLICY IF EXISTS "security admins can modify account state" ON public.user_account_state;

-- Keep privileged service-role maintenance explicit.
DROP POLICY IF EXISTS "service role manages account state" ON public.user_account_state;
CREATE POLICY "service role manages account state"
  ON public.user_account_state
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "service role manages account history" ON public.user_account_history;
CREATE POLICY "service role manages account history"
  ON public.user_account_history
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Replace the account-state RPC with a defensive version that validates status,
-- protects super-admins, and records an immutable history row.
CREATE OR REPLACE FUNCTION public.set_account_state(
  _user_id uuid,
  _status text,
  _reason text,
  _suspended_until timestamptz,
  _locked_until timestamptz,
  _restore_deadline timestamptz,
  _actor_user_id uuid,
  _actor_tier admin_tier,
  _ip text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _before jsonb;
  _after jsonb;
  _action text;
BEGIN
  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'target user is required';
  END IF;

  IF _status IS NULL OR _status NOT IN ('active', 'suspended', 'banned', 'locked', 'pending_deletion', 'deleted') THEN
    RAISE EXCEPTION 'invalid account status';
  END IF;

  IF _actor_user_id IS NOT NULL AND _actor_user_id = _user_id AND _status <> 'active' THEN
    RAISE EXCEPTION 'actors cannot restrict their own account';
  END IF;

  IF _status <> 'active' AND EXISTS (
    SELECT 1
    FROM public.admin_roles r
    WHERE r.user_id = _user_id
      AND r.tier = 'super_admin'::admin_tier
      AND r.revoked_at IS NULL
      AND (r.expires_at IS NULL OR r.expires_at > now())
  ) THEN
    RAISE EXCEPTION 'super-admin accounts cannot be suspended';
  END IF;

  SELECT to_jsonb(s) INTO _before
  FROM public.user_account_state s
  WHERE s.user_id = _user_id;

  INSERT INTO public.user_account_state(
    user_id, status, reason, suspended_until, locked_until,
    restore_deadline, set_by, set_at, updated_at
  )
  VALUES (
    _user_id, _status, NULLIF(left(COALESCE(_reason, ''), 1000), ''), _suspended_until, _locked_until,
    _restore_deadline, _actor_user_id, now(), now()
  )
  ON CONFLICT (user_id) DO UPDATE
    SET status           = EXCLUDED.status,
        reason           = EXCLUDED.reason,
        suspended_until  = EXCLUDED.suspended_until,
        locked_until     = EXCLUDED.locked_until,
        restore_deadline = EXCLUDED.restore_deadline,
        set_by           = EXCLUDED.set_by,
        set_at           = now(),
        updated_at       = now();

  SELECT to_jsonb(s) INTO _after
  FROM public.user_account_state s
  WHERE s.user_id = _user_id;

  _action := CASE WHEN _status = 'active' THEN 'account.restore' ELSE 'account.' || _status END;

  INSERT INTO public.user_account_history(
    user_id,
    actor_user_id,
    actor_tier,
    action,
    before_snapshot,
    after_snapshot,
    reason,
    ip,
    metadata
  ) VALUES (
    _user_id,
    _actor_user_id,
    _actor_tier,
    _action,
    _before,
    _after,
    NULLIF(left(COALESCE(_reason, ''), 1000), ''),
    NULLIF(left(COALESCE(_ip, ''), 64), ''),
    jsonb_build_object('source', 'admin_accounts_panel')
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.set_account_state(uuid, text, text, timestamptz, timestamptz, timestamptz, uuid, admin_tier, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_account_state(uuid, text, text, timestamptz, timestamptz, timestamptz, uuid, admin_tier, text) TO service_role;

CREATE INDEX IF NOT EXISTS idx_user_account_history_user_created
  ON public.user_account_history(user_id, created_at DESC);