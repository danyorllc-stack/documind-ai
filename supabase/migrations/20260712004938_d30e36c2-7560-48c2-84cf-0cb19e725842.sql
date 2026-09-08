-- Signup attempt audit + rate limit table (no workspace scope)
CREATE TABLE public.signup_attempts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  email_normalized TEXT NOT NULL,
  email_hash TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  outcome TEXT NOT NULL, -- 'duplicate' | 'created' | 'error' | 'rate_limited'
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT ALL ON public.signup_attempts TO service_role;

CREATE INDEX signup_attempts_email_hash_idx ON public.signup_attempts (email_hash, created_at DESC);
CREATE INDEX signup_attempts_ip_idx ON public.signup_attempts (ip_address, created_at DESC);

ALTER TABLE public.signup_attempts ENABLE ROW LEVEL SECURITY;

-- No public policies. Only service_role writes/reads via server functions.

-- Rate limit check function: returns true if allowed, false if over limit
-- Limit: max 5 signup attempts per IP per 10 minutes, max 3 per email per hour
CREATE OR REPLACE FUNCTION public.check_signup_rate_limit(
  _ip TEXT,
  _email_hash TEXT
) RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  ip_count INT;
  email_count INT;
BEGIN
  SELECT COUNT(*) INTO ip_count
  FROM public.signup_attempts
  WHERE ip_address = _ip
    AND created_at > now() - interval '10 minutes';

  IF ip_count >= 5 THEN
    RETURN FALSE;
  END IF;

  SELECT COUNT(*) INTO email_count
  FROM public.signup_attempts
  WHERE email_hash = _email_hash
    AND created_at > now() - interval '1 hour';

  IF email_count >= 3 THEN
    RETURN FALSE;
  END IF;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.check_signup_rate_limit(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_signup_rate_limit(TEXT, TEXT) TO service_role;