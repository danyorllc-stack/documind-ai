-- 1. Legal documents catalog
CREATE TABLE public.legal_documents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  slug TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  route TEXT NOT NULL,
  required BOOLEAN NOT NULL DEFAULT true,
  published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (slug, version)
);

GRANT SELECT ON public.legal_documents TO authenticated;
GRANT ALL ON public.legal_documents TO service_role;
ALTER TABLE public.legal_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Signed-in users read legal docs"
  ON public.legal_documents FOR SELECT TO authenticated USING (true);

-- 2. Acceptance records (immutable audit log)
CREATE TABLE public.user_document_acceptances (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES public.legal_documents(id) ON DELETE RESTRICT,
  document_slug TEXT NOT NULL,
  document_version INTEGER NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_user_doc_accept_user ON public.user_document_acceptances (user_id, document_slug, document_version);

GRANT SELECT, INSERT ON public.user_document_acceptances TO authenticated;
GRANT ALL ON public.user_document_acceptances TO service_role;
ALTER TABLE public.user_document_acceptances ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own acceptances"
  ON public.user_document_acceptances FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users insert own acceptances"
  ON public.user_document_acceptances FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- No UPDATE or DELETE policies → immutable for app users (service role bypasses RLS).

-- 3. Seed the 5 required documents at version 1
INSERT INTO public.legal_documents (slug, version, title, route) VALUES
  ('privacy',  1, 'Privacy Policy',           '/privacy'),
  ('terms',    1, 'Terms of Service',         '/terms'),
  ('dpa',      1, 'Data Processing Agreement','/dpa'),
  ('security', 1, 'Security Controls',        '/security'),
  ('nda',      1, 'Mutual NDA',               '/nda');

-- 4. Helper: latest required doc versions
CREATE OR REPLACE FUNCTION public.list_required_documents()
RETURNS TABLE (id UUID, slug TEXT, version INTEGER, title TEXT, route TEXT, published_at TIMESTAMPTZ)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT DISTINCT ON (d.slug) d.id, d.slug, d.version, d.title, d.route, d.published_at
  FROM public.legal_documents d
  WHERE d.required = true
  ORDER BY d.slug, d.version DESC;
$$;

-- 5. Helper: which required docs is user missing (or on an older version)?
CREATE OR REPLACE FUNCTION public.list_pending_documents(_user_id UUID)
RETURNS TABLE (id UUID, slug TEXT, version INTEGER, title TEXT, route TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT r.id, r.slug, r.version, r.title, r.route
  FROM public.list_required_documents() r
  WHERE NOT EXISTS (
    SELECT 1 FROM public.user_document_acceptances a
    WHERE a.user_id = _user_id
      AND a.document_slug = r.slug
      AND a.document_version >= r.version
  );
$$;

-- 6. Helper: boolean gate
CREATE OR REPLACE FUNCTION public.user_has_accepted_all(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT NOT EXISTS (SELECT 1 FROM public.list_pending_documents(_user_id));
$$;

GRANT EXECUTE ON FUNCTION public.list_required_documents() TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_pending_documents(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_has_accepted_all(UUID) TO authenticated;

-- 7. Server-side atomic bulk-accept (single txn, records IP/UA, ignores duplicates)
CREATE OR REPLACE FUNCTION public.accept_all_pending_documents(
  _user_id UUID, _ip TEXT, _user_agent TEXT
) RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE inserted_count INTEGER := 0;
BEGIN
  WITH ins AS (
    INSERT INTO public.user_document_acceptances
      (user_id, document_id, document_slug, document_version, ip_address, user_agent)
    SELECT _user_id, r.id, r.slug, r.version,
           LEFT(COALESCE(_ip, ''), 64), LEFT(COALESCE(_user_agent, ''), 400)
    FROM public.list_required_documents() r
    WHERE NOT EXISTS (
      SELECT 1 FROM public.user_document_acceptances a
      WHERE a.user_id = _user_id
        AND a.document_slug = r.slug
        AND a.document_version >= r.version
    )
    RETURNING 1
  )
  SELECT COUNT(*) INTO inserted_count FROM ins;
  RETURN inserted_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.accept_all_pending_documents(UUID, TEXT, TEXT) TO authenticated;