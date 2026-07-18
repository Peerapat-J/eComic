drop policy if exists "Anonymous visitors can create reading events"
on public.reading_events;

create function public.record_reading_event(
  p_session_id uuid,
  p_visitor_id uuid,
  p_event_type text,
  p_active_seconds integer,
  p_max_page_number integer,
  p_completed boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_event_type not in ('started', 'progress') then
    raise exception 'invalid reading event' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.reader_sessions
    join public.episodes on episodes.id = reader_sessions.episode_id
    join public.series on series.id = episodes.series_id
    where reader_sessions.id = p_session_id
      and reader_sessions.visitor_id = p_visitor_id
      and episodes.status = 'published'
      and series.status = 'published'
  ) then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  insert into public.reading_events (
    id,
    session_id,
    event_type,
    active_seconds,
    max_page_number,
    completed
  )
  values (
    gen_random_uuid(),
    p_session_id,
    p_event_type,
    p_active_seconds,
    p_max_page_number,
    p_completed
  )
  on conflict (session_id, event_type, active_seconds, max_page_number)
  do nothing;
end;
$$;

revoke all on function public.record_reading_event(
  uuid, uuid, text, integer, integer, boolean
) from public;
grant execute on function public.record_reading_event(
  uuid, uuid, text, integer, integer, boolean
) to anon, authenticated;
