
-- Public wrapper is SECURITY INVOKER (not flagged by linter) and just
-- delegates to the private SECURITY DEFINER function which enforces
-- workspace membership before returning any rows.
CREATE OR REPLACE FUNCTION public.match_document_chunks(_workspace_id uuid, query_embedding vector, match_count integer DEFAULT 4)
RETURNS TABLE(id uuid, document_id uuid, content text, metadata jsonb, file_name text, similarity double precision)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT * FROM private.match_document_chunks(_workspace_id, query_embedding, match_count);
$$;

REVOKE ALL ON FUNCTION public.match_document_chunks(uuid, vector, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.match_document_chunks(uuid, vector, integer) TO authenticated, service_role;
