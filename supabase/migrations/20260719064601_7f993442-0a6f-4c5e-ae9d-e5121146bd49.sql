
CREATE OR REPLACE FUNCTION public.is_super_admin_user(_user_id uuid, _email text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_roles r
    WHERE r.user_id = _user_id
      AND r.tier = 'super_admin'
      AND r.revoked_at IS NULL
      AND (r.expires_at IS NULL OR r.expires_at > now())
      AND r.mode = 'active'
  );
$function$;

CREATE OR REPLACE FUNCTION public.list_super_admin_emails()
 RETURNS TABLE(email text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT lower(u.email)
  FROM public.admin_roles r
  JOIN auth.users u ON u.id = r.user_id
  WHERE r.tier = 'super_admin'
    AND r.revoked_at IS NULL
    AND (r.expires_at IS NULL OR r.expires_at > now())
    AND r.mode = 'active'
    AND u.email IS NOT NULL;
$function$;

REVOKE ALL ON FUNCTION public.list_super_admin_emails() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.list_super_admin_emails() FROM anon;
REVOKE ALL ON FUNCTION public.list_super_admin_emails() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.list_super_admin_emails() TO service_role;
