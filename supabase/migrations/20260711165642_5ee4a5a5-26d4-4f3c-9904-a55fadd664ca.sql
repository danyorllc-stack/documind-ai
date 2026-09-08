
REVOKE EXECUTE ON FUNCTION public.accept_all_pending_documents(uuid, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.list_pending_documents(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.list_required_documents() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.user_has_accepted_all(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.accept_all_pending_documents(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_pending_documents(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_required_documents() TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_has_accepted_all(uuid) TO authenticated;
