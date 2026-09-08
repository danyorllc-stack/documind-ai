
-- 1. Relax the identity trigger to allow both co-owner super admins.
CREATE OR REPLACE FUNCTION public.enforce_super_admin_identity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE _email text;
BEGIN
  IF NEW.tier = 'super_admin' THEN
    IF NEW.user_id NOT IN (
         '11111111-1111-4111-8111-111111111111'::uuid,
         '22222222-2222-4222-8222-222222222222'::uuid
       ) THEN
      RAISE EXCEPTION 'super_admin role denied: user_id mismatch' USING ERRCODE = '42501';
    END IF;
    SELECT email INTO _email FROM auth.users WHERE id = NEW.user_id;
    IF _email IS NULL OR lower(_email) NOT IN (
         'owner@example.com',
         'admin@example.com'
       ) THEN
      RAISE EXCEPTION 'super_admin role denied: email mismatch' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END; $function$;

-- 2. Update is_super_admin_user to accept either account.
CREATE OR REPLACE FUNCTION public.is_super_admin_user(_user_id uuid, _email text)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT lower(coalesce(_email,'')) IN (
           'owner@example.com',
           'admin@example.com'
         )
     AND _user_id IN (
           '11111111-1111-4111-8111-111111111111'::uuid,
           '22222222-2222-4222-8222-222222222222'::uuid
         )
     AND EXISTS (
       SELECT 1 FROM public.admin_roles r
       WHERE r.user_id = _user_id
         AND r.tier = 'super_admin'
         AND r.revoked_at IS NULL
     );
$function$;

-- 3. Grant the super_admin role to secondary admin if not already active.
INSERT INTO public.admin_roles (user_id, tier, mode, granted_by, notes)
SELECT '22222222-2222-4222-8222-222222222222'::uuid,
       'super_admin'::admin_tier,
       'active'::admin_mode,
       '11111111-1111-4111-8111-111111111111'::uuid,
       'Co-owner super admin (added alongside primary primary admin)'
WHERE NOT EXISTS (
  SELECT 1 FROM public.admin_roles
  WHERE user_id = '22222222-2222-4222-8222-222222222222'::uuid
    AND tier = 'super_admin'
    AND revoked_at IS NULL
);
