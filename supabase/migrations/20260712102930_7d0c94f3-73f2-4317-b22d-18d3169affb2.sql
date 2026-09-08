CREATE OR REPLACE FUNCTION public.check_widget_rate_limit(
  _widget_key TEXT,
  _ip TEXT,
  _minute_limit INTEGER DEFAULT 20,
  _hour_limit INTEGER DEFAULT 500
) RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  minute_bucket TIMESTAMPTZ := date_trunc('minute', now());
  hour_bucket   TIMESTAMPTZ := date_trunc('hour', now());
  ip_key        TEXT := 'ip:' || _widget_key || ':' || _ip;
  key_key       TEXT := 'key:' || _widget_key;
  ip_hour_key   TEXT := 'iph:' || _ip;
  ip_count      INTEGER;
  key_count     INTEGER;
  ip_hour_count INTEGER;
  ip_hour_limit INTEGER := 250;
BEGIN
  IF random() < 0.01 THEN
    DELETE FROM public.rate_limit_buckets WHERE window_start < now() - INTERVAL '2 hours';
  END IF;

  INSERT INTO public.rate_limit_buckets (bucket_key, window_start, count)
  VALUES (ip_key, minute_bucket, 1)
  ON CONFLICT (bucket_key, window_start)
  DO UPDATE SET count = public.rate_limit_buckets.count + 1
  RETURNING count INTO ip_count;
  IF ip_count > _minute_limit THEN RETURN false; END IF;

  INSERT INTO public.rate_limit_buckets (bucket_key, window_start, count)
  VALUES (ip_hour_key, hour_bucket, 1)
  ON CONFLICT (bucket_key, window_start)
  DO UPDATE SET count = public.rate_limit_buckets.count + 1
  RETURNING count INTO ip_hour_count;
  IF ip_hour_count > ip_hour_limit THEN RETURN false; END IF;

  INSERT INTO public.rate_limit_buckets (bucket_key, window_start, count)
  VALUES (key_key, hour_bucket, 1)
  ON CONFLICT (bucket_key, window_start)
  DO UPDATE SET count = public.rate_limit_buckets.count + 1
  RETURNING count INTO key_count;
  IF key_count > _hour_limit THEN RETURN false; END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.check_widget_rate_limit(text, text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_widget_rate_limit(text, text, integer, integer) TO service_role;