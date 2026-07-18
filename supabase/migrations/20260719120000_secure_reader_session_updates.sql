drop policy if exists "Anonymous visitors can update reader sessions"
on public.reader_sessions;

-- Anonymous progress must go through the security-definer functions, which
-- verify that the supplied visitor id belongs to the target session.
