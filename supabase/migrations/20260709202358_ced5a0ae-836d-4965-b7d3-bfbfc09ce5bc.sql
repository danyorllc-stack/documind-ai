
REVOKE ALL ON FUNCTION public.match_cached_answer(uuid, vector, float) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.match_cached_answer(uuid, vector, float) TO service_role;

REVOKE ALL ON FUNCTION public.cache_answer(uuid, text, vector, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cache_answer(uuid, text, vector, text, jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.bump_cache_hit(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bump_cache_hit(uuid) TO service_role;

REVOKE ALL ON FUNCTION public.list_agents_for_router(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_agents_for_router(text) TO service_role;
