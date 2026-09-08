
ALTER TABLE public.user_account_state REPLICA IDENTITY FULL;
ALTER TABLE public.user_login_events REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='user_account_state') THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.user_account_state';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='user_login_events') THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.user_login_events';
  END IF;
END $$;
