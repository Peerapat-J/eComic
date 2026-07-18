create table public.reader_sessions (
  id uuid primary key,
  visitor_id uuid not null,
  episode_id uuid not null references public.episodes (id) on delete cascade,
  started_at timestamptz not null default timezone('utc', now()),
  last_active_at timestamptz not null default timezone('utc', now()),
  ended_at timestamptz,
  active_seconds integer not null default 0 check (active_seconds >= 0),
  max_page_number integer not null default 1 check (max_page_number > 0),
  completed_at timestamptz,
  reading_mode text not null check (reading_mode in ('page', 'scroll', 'slide')),
  device_type text not null,
  operating_system text not null,
  browser text not null,
  screen_bucket text not null,
  entry_source text not null default 'direct',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.reading_events (
  id uuid primary key,
  session_id uuid not null references public.reader_sessions (id) on delete cascade,
  event_type text not null check (event_type in ('started', 'progress', 'ended')),
  occurred_at timestamptz not null default timezone('utc', now()),
  active_seconds integer not null check (active_seconds >= 0),
  max_page_number integer not null check (max_page_number > 0),
  completed boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  unique (session_id, event_type, active_seconds, max_page_number)
);

create table public.episode_ratings (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes (id) on delete cascade,
  visitor_id uuid not null,
  rating smallint not null check (rating between 1 and 5),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (episode_id, visitor_id)
);

create index reader_sessions_episode_started_at_idx
  on public.reader_sessions (episode_id, started_at desc);

create index reading_events_session_occurred_at_idx
  on public.reading_events (session_id, occurred_at);

create index episode_ratings_episode_id_idx
  on public.episode_ratings (episode_id);

create trigger set_reader_sessions_updated_at
before update on public.reader_sessions
for each row execute function public.set_updated_at();

create trigger set_episode_ratings_updated_at
before update on public.episode_ratings
for each row execute function public.set_updated_at();

alter table public.reader_sessions enable row level security;
alter table public.reading_events enable row level security;
alter table public.episode_ratings enable row level security;

create function public.is_published_reader_session(p_session_id uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.reader_sessions
    join public.episodes on episodes.id = reader_sessions.episode_id
    join public.series on series.id = episodes.series_id
    where reader_sessions.id = p_session_id
      and episodes.status = 'published'
      and series.status = 'published'
  );
$$;

revoke execute on function public.is_published_reader_session(uuid) from public;
grant execute on function public.is_published_reader_session(uuid)
  to anon, authenticated;

create policy "Anonymous visitors can create reader sessions"
on public.reader_sessions
for insert
to anon, authenticated
with check (
  visitor_id is not null
  and exists (
    select 1
    from public.episodes
    join public.series on series.id = episodes.series_id
    where episodes.id = reader_sessions.episode_id
      and episodes.status = 'published'
      and series.status = 'published'
  )
);

create policy "Anonymous visitors can update reader sessions"
on public.reader_sessions
for update
to anon, authenticated
using (visitor_id is not null)
with check (visitor_id is not null);

create policy "Anonymous visitors can create reading events"
on public.reading_events
for insert
to anon, authenticated
with check (
  public.is_published_reader_session(session_id)
);

create function public.record_reader_session_progress(
  p_session_id uuid,
  p_visitor_id uuid,
  p_active_seconds integer,
  p_max_page_number integer,
  p_completed boolean,
  p_reading_mode text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.reader_sessions
  set
    last_active_at = timezone('utc', now()),
    active_seconds = greatest(reader_sessions.active_seconds, p_active_seconds),
    max_page_number = greatest(reader_sessions.max_page_number, p_max_page_number),
    completed_at = case
      when reader_sessions.completed_at is not null then reader_sessions.completed_at
      when p_completed then timezone('utc', now())
      else null
    end,
    reading_mode = p_reading_mode
  where id = p_session_id
    and visitor_id = p_visitor_id;
end;
$$;

revoke execute on function public.record_reader_session_progress(
  uuid, uuid, integer, integer, boolean, text
) from public;
grant execute on function public.record_reader_session_progress(
  uuid, uuid, integer, integer, boolean, text
) to anon, authenticated;

create function public.finalize_reader_session(
  p_session_id uuid,
  p_visitor_id uuid,
  p_active_seconds integer,
  p_max_page_number integer,
  p_completed boolean,
  p_reading_mode text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  updated_session_id uuid;
begin
  update public.reader_sessions
  set
    ended_at = coalesce(reader_sessions.ended_at, timezone('utc', now())),
    last_active_at = timezone('utc', now()),
    active_seconds = greatest(reader_sessions.active_seconds, p_active_seconds),
    max_page_number = greatest(reader_sessions.max_page_number, p_max_page_number),
    completed_at = case
      when reader_sessions.completed_at is not null then reader_sessions.completed_at
      when p_completed then timezone('utc', now())
      else null
    end,
    reading_mode = p_reading_mode
  where id = p_session_id
    and visitor_id = p_visitor_id
  returning id into updated_session_id;

  if updated_session_id is null then
    return;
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
    updated_session_id,
    'ended',
    p_active_seconds,
    p_max_page_number,
    p_completed
  )
  on conflict (session_id, event_type, active_seconds, max_page_number) do nothing;
end;
$$;

revoke execute on function public.finalize_reader_session(
  uuid, uuid, integer, integer, boolean, text
) from public;
grant execute on function public.finalize_reader_session(
  uuid, uuid, integer, integer, boolean, text
) to anon, authenticated;

create view public.episode_rating_summaries as
select
  episode_ratings.episode_id,
  round(avg(episode_ratings.rating)::numeric, 1) as average_rating,
  count(*)::integer as rating_count
from public.episode_ratings
join public.episodes on episodes.id = episode_ratings.episode_id
join public.series on series.id = episodes.series_id
where episodes.status = 'published'
  and series.status = 'published'
group by episode_ratings.episode_id;

grant select on public.episode_rating_summaries to anon, authenticated;

create function public.submit_episode_rating(
  p_episode_id uuid,
  p_visitor_id uuid,
  p_rating smallint
)
returns table (average_rating numeric, rating_count integer)
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_rating not between 1 and 5 then
    raise exception 'rating must be between 1 and 5';
  end if;

  if not exists (
    select 1
    from public.episodes
    join public.series on series.id = episodes.series_id
    where episodes.id = p_episode_id
      and episodes.status = 'published'
      and series.status = 'published'
  ) then
    raise exception 'episode is not published';
  end if;

  insert into public.episode_ratings (episode_id, visitor_id, rating)
  values (p_episode_id, p_visitor_id, p_rating)
  on conflict (episode_id, visitor_id) do update
    set rating = excluded.rating,
        updated_at = timezone('utc', now());

  return query
  select summary.average_rating, summary.rating_count
  from public.episode_rating_summaries as summary
  where summary.episode_id = p_episode_id;
end;
$$;

grant execute on function public.submit_episode_rating(uuid, uuid, smallint)
  to anon, authenticated;
