
-- Validate every entry in widget_settings.allowed_origins:
--   * no bare wildcard "*"
--   * each entry is either "*.example.com", "example.com", or "https?://host[/path]"
--   * length capped to prevent bloat
CREATE OR REPLACE FUNCTION public.validate_widget_allowed_origins(_origins text[])
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $$
DECLARE
  o text;
  trimmed text;
BEGIN
  IF _origins IS NULL THEN RETURN true; END IF;
  IF array_length(_origins, 1) IS NULL THEN RETURN true; END IF;
  IF array_length(_origins, 1) > 50 THEN RETURN false; END IF;

  FOREACH o IN ARRAY _origins LOOP
    trimmed := lower(trim(o));
    IF trimmed IS NULL OR length(trimmed) = 0 OR length(trimmed) > 253 THEN RETURN false; END IF;
    -- Reject bare wildcard — it disables cross-origin protection entirely.
    IF trimmed = '*' THEN RETURN false; END IF;
    -- Accept: "*.host.tld" | "host.tld" | "http(s)://host.tld[/path]"
    IF trimmed !~ '^(https?://[a-z0-9.-]+(:[0-9]+)?(/[^\s]*)?|(\*\.)?[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+)$' THEN
      RETURN false;
    END IF;
  END LOOP;
  RETURN true;
END;
$$;

ALTER TABLE public.widget_settings
  DROP CONSTRAINT IF EXISTS widget_settings_allowed_origins_valid;

ALTER TABLE public.widget_settings
  ADD CONSTRAINT widget_settings_allowed_origins_valid
  CHECK (public.validate_widget_allowed_origins(allowed_origins));
