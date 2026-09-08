
-- Phase 4: Widget-token HMAC signing for verified end-user identity
ALTER TABLE public.widget_settings
  ADD COLUMN IF NOT EXISTS widget_signing_secret text;

-- Backfill existing rows with a fresh secret
UPDATE public.widget_settings
   SET widget_signing_secret = encode(gen_random_bytes(32), 'hex')
 WHERE widget_signing_secret IS NULL;

-- Rotate secret (admin only)
CREATE OR REPLACE FUNCTION public.rotate_widget_signing_secret(_workspace_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE _new text;
BEGIN
  IF NOT private.is_workspace_admin(_workspace_id, auth.uid()) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;
  _new := encode(gen_random_bytes(32), 'hex');
  UPDATE public.widget_settings
     SET widget_signing_secret = _new, updated_at = now()
   WHERE workspace_id = _workspace_id;
  RETURN _new;
END;
$$;

REVOKE ALL ON FUNCTION public.rotate_widget_signing_secret(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rotate_widget_signing_secret(uuid) TO authenticated;

-- Verify a widget user token. Token format:
--   base64url(payload_json) "." base64url(hmac_sha256(secret, payload_json))
-- payload MUST have: sub (user id), exp (unix seconds). Optional: email, name.
CREATE OR REPLACE FUNCTION public.verify_widget_token(_widget_key text, _token text)
RETURNS TABLE(valid boolean, sub text, email text, name text, reason text)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  _secret text;
  _parts text[];
  _payload_b64 text;
  _sig_b64 text;
  _payload_json text;
  _expected_sig text;
  _payload jsonb;
  _exp bigint;
BEGIN
  IF _token IS NULL OR length(_token) < 8 THEN
    RETURN QUERY SELECT false, NULL::text, NULL::text, NULL::text, 'empty'; RETURN;
  END IF;
  SELECT ws.widget_signing_secret INTO _secret
    FROM public.widget_settings ws
    JOIN public.workspaces w ON w.id = ws.workspace_id
   WHERE w.widget_key = _widget_key;
  IF _secret IS NULL THEN
    RETURN QUERY SELECT false, NULL::text, NULL::text, NULL::text, 'no_secret'; RETURN;
  END IF;

  _parts := string_to_array(_token, '.');
  IF array_length(_parts, 1) <> 2 THEN
    RETURN QUERY SELECT false, NULL::text, NULL::text, NULL::text, 'malformed'; RETURN;
  END IF;
  _payload_b64 := _parts[1];
  _sig_b64 := _parts[2];

  -- Decode base64url payload (translate url-safe chars, pad)
  BEGIN
    _payload_json := convert_from(
      decode(
        rpad(translate(_payload_b64, '-_', '+/'),
             ((length(_payload_b64) + 3) / 4) * 4, '='),
        'base64'),
      'UTF8');
  EXCEPTION WHEN others THEN
    RETURN QUERY SELECT false, NULL::text, NULL::text, NULL::text, 'bad_payload_b64'; RETURN;
  END;

  -- Recompute expected sig (base64url, no padding)
  _expected_sig := translate(
    rtrim(encode(extensions.hmac(_payload_b64::bytea, _secret::bytea, 'sha256'), 'base64'), '='),
    '+/', '-_');

  IF _expected_sig <> _sig_b64 THEN
    RETURN QUERY SELECT false, NULL::text, NULL::text, NULL::text, 'bad_signature'; RETURN;
  END IF;

  BEGIN
    _payload := _payload_json::jsonb;
  EXCEPTION WHEN others THEN
    RETURN QUERY SELECT false, NULL::text, NULL::text, NULL::text, 'bad_payload_json'; RETURN;
  END;

  _exp := NULLIF(_payload->>'exp','')::bigint;
  IF _exp IS NULL OR _exp < extract(epoch FROM now())::bigint THEN
    RETURN QUERY SELECT false, NULL::text, NULL::text, NULL::text, 'expired'; RETURN;
  END IF;

  RETURN QUERY SELECT true,
    NULLIF(_payload->>'sub',''),
    NULLIF(_payload->>'email',''),
    NULLIF(_payload->>'name',''),
    NULL::text;
END;
$$;

REVOKE ALL ON FUNCTION public.verify_widget_token(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_widget_token(text, text) TO anon, authenticated, service_role;
