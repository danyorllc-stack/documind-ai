-- Enforce http(s) only URLs for widget link/booking actions
ALTER TABLE public.widget_actions
  ADD CONSTRAINT widget_actions_url_scheme_check
  CHECK (
    kind NOT IN ('booking', 'link')
    OR url IS NULL
    OR url ~* '^https?://'
  );