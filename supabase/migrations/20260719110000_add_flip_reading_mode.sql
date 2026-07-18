alter table public.reader_sessions
  drop constraint reader_sessions_reading_mode_check;

alter table public.reader_sessions
  add constraint reader_sessions_reading_mode_check
  check (reading_mode in ('page', 'scroll', 'slide', 'flip'));
