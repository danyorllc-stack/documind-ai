
CREATE OR REPLACE FUNCTION public.match_document_chunks(_workspace_id uuid, query_embedding vector, match_count integer DEFAULT 4)
 RETURNS TABLE(id uuid, document_id uuid, content text, metadata jsonb, file_name text, similarity double precision)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_workspace_member(_workspace_id, auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT c.id, c.document_id, c.content, c.metadata, d.file_name,
           1 - (c.embedding <=> query_embedding) AS similarity
    FROM public.document_chunks c
    JOIN public.documents d ON d.id = c.document_id
    WHERE c.workspace_id = _workspace_id
      AND c.embedding IS NOT NULL
      AND d.status = 'ready'
    ORDER BY c.embedding <=> query_embedding
    LIMIT match_count;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.match_document_chunks(uuid, vector, integer) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.match_document_chunks(uuid, vector, integer) TO authenticated, service_role;
