-- Explicit service_role write policies (best practice: document intent even though service_role bypasses RLS)

-- answer_cache
CREATE POLICY "service_role can write answer cache"
  ON public.answer_cache
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- waitlist_signups
CREATE POLICY "service_role can write waitlist signups"
  ON public.waitlist_signups
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- widget_action_events
CREATE POLICY "service_role can write widget action events"
  ON public.widget_action_events
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
