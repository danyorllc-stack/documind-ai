-- Fix: legal document acceptance functions could be spoofed for any user.
-- Rewrite to derive user from auth.uid() and drop the client-supplied _user_id.

DROP FUNCTION IF EXISTS public.list_pending_documents(uuid);
DROP FUNCTION IF EXISTS public.user_has_accepted_all(uuid);
DROP FUNCTION IF EXISTS public.accept_all_pending_documents(uuid, text, text);

CREATE OR REPLACE FUNCTION public.list_pending_documents()
RETURNS TABLE(id uuid, slug text, version integer, title text, route text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT r.id, r.slug, r.version, r.title, r.route
  FROM public.list_required_documents() r
  WHERE auth.uid() IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.user_document_acceptances a
      WHERE a.user_id = auth.uid()
        AND a.document_slug = r.slug
        AND a.document_version >= r.version
    );
$$;

CREATE OR REPLACE FUNCTION public.user_has_accepted_all()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.list_pending_documents());
$$;

CREATE OR REPLACE FUNCTION public.accept_all_pending_documents(_ip text, _user_agent text)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE inserted_count INTEGER := 0; uid UUID := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  WITH ins AS (
    INSERT INTO public.user_document_acceptances
      (user_id, document_id, document_slug, document_version, ip_address, user_agent)
    SELECT uid, r.id, r.slug, r.version,
           LEFT(COALESCE(_ip, ''), 64), LEFT(COALESCE(_user_agent, ''), 400)
    FROM public.list_required_documents() r
    WHERE NOT EXISTS (
      SELECT 1 FROM public.user_document_acceptances a
      WHERE a.user_id = uid AND a.document_slug = r.slug AND a.document_version >= r.version
    )
    RETURNING 1
  )
  SELECT COUNT(*) INTO inserted_count FROM ins;
  RETURN inserted_count;
END;
$$;

REVOKE ALL ON FUNCTION public.list_pending_documents() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.user_has_accepted_all() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.accept_all_pending_documents(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_pending_documents() TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_has_accepted_all() TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_all_pending_documents(text, text) TO authenticated;