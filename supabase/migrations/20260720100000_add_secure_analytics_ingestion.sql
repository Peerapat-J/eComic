alter table public.audit_logs
  drop constraint audit_logs_action_check;

alter table public.audit_logs
  add constraint audit_logs_action_check
  check (action in ('insert', 'update', 'delete', 'view_sensitive', 'export'));

create table public.analytics_sessions (
  id uuid primary key,
  visitor_id uuid not null,
  started_at timestamptz not null default timezone('utc', now()),
  last_active_at timestamptz not null default timezone('utc', now()),
  ended_at timestamptz,
  active_seconds integer not null default 0 check (active_seconds >= 0),
  landing_path text not null check (char_length(landing_path) between 1 and 512),
  exit_path text check (exit_path is null or char_length(exit_path) between 1 and 512),
  route_group text not null default 'public'
    check (route_group in ('public', 'auth', 'admin')),
  referrer_host text,
  referrer_path text,
  source text not null default 'direct',
  device_type text not null default 'other'
    check (device_type in ('desktop', 'mobile', 'tablet', 'other')),
  operating_system text not null default 'Other',
  browser text not null default 'Other',
  screen_bucket text not null default 'unknown',
  country_code text not null default 'ZZ'
    check (country_code ~ '^[A-Z]{2}$'),
  is_returning boolean not null default false,
  is_bot boolean not null default false,
  series_id uuid references public.series (id) on delete set null,
  episode_id uuid references public.episodes (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.analytics_page_views (
  id uuid primary key,
  session_id uuid not null references public.analytics_sessions (id) on delete cascade,
  path text not null check (char_length(path) between 1 and 512),
  route_group text not null default 'public'
    check (route_group in ('public', 'auth', 'admin')),
  started_at timestamptz not null default timezone('utc', now()),
  ended_at timestamptz,
  active_seconds integer not null default 0 check (active_seconds >= 0),
  scroll_depth smallint not null default 0 check (scroll_depth between 0 and 100),
  series_id uuid references public.series (id) on delete set null,
  episode_id uuid references public.episodes (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.analytics_events (
  id uuid primary key,
  session_id uuid not null references public.analytics_sessions (id) on delete cascade,
  event_name text not null check (event_name ~ '^[a-z][a-z0-9_]{2,63}$'),
  event_version smallint not null default 1 check (event_version between 1 and 100),
  occurred_at timestamptz not null default timezone('utc', now()),
  properties jsonb not null default '{}'::jsonb
    check (jsonb_typeof(properties) = 'object' and octet_length(properties::text) <= 8192),
  created_at timestamptz not null default timezone('utc', now())
);

create table public.reader_page_engagement (
  session_id uuid not null references public.analytics_sessions (id) on delete cascade,
  episode_id uuid not null references public.episodes (id) on delete cascade,
  page_id uuid references public.episode_pages (id) on delete set null,
  page_number integer not null check (page_number > 0),
  active_seconds integer not null default 0 check (active_seconds >= 0),
  view_count integer not null default 0 check (view_count >= 0),
  max_visible_ratio numeric(4, 3) not null default 0
    check (max_visible_ratio between 0 and 1),
  first_seen_at timestamptz not null default timezone('utc', now()),
  last_seen_at timestamptz not null default timezone('utc', now()),
  primary key (session_id, episode_id, page_number)
);

create table public.analytics_network_observations (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null unique
    references public.analytics_sessions (id) on delete cascade,
  ip_address inet,
  ip_hash text not null,
  country_code text not null default 'ZZ'
    check (country_code ~ '^[A-Z]{2}$'),
  expires_at timestamptz not null
    default (timezone('utc', now()) + interval '30 days'),
  created_at timestamptz not null default timezone('utc', now())
);

create table public.analytics_rate_limits (
  key_hash text not null,
  window_started_at timestamptz not null,
  request_count integer not null default 1 check (request_count > 0),
  primary key (key_hash, window_started_at)
);

create index analytics_sessions_started_at_idx
  on public.analytics_sessions (started_at desc);
create index analytics_sessions_visitor_started_at_idx
  on public.analytics_sessions (visitor_id, started_at desc);
create index analytics_sessions_content_started_at_idx
  on public.analytics_sessions (series_id, episode_id, started_at desc);
create index analytics_sessions_dimensions_idx
  on public.analytics_sessions (country_code, device_type, operating_system, browser);
create index analytics_page_views_session_started_at_idx
  on public.analytics_page_views (session_id, started_at);
create index analytics_page_views_path_started_at_idx
  on public.analytics_page_views (path, started_at desc);
create index analytics_events_session_occurred_at_idx
  on public.analytics_events (session_id, occurred_at);
create index analytics_events_name_occurred_at_idx
  on public.analytics_events (event_name, occurred_at desc);
create index reader_page_engagement_episode_page_idx
  on public.reader_page_engagement (episode_id, page_number);
create index analytics_network_expires_at_idx
  on public.analytics_network_observations (expires_at)
  where ip_address is not null;

create trigger set_analytics_sessions_updated_at
before update on public.analytics_sessions
for each row execute function public.set_updated_at();

create trigger set_analytics_page_views_updated_at
before update on public.analytics_page_views
for each row execute function public.set_updated_at();

alter table public.analytics_sessions enable row level security;
alter table public.analytics_page_views enable row level security;
alter table public.analytics_events enable row level security;
alter table public.reader_page_engagement enable row level security;
alter table public.analytics_network_observations enable row level security;
alter table public.analytics_rate_limits enable row level security;

alter table public.reader_sessions
  add column analytics_session_id uuid
  references public.analytics_sessions (id) on delete set null;

create unique index reader_sessions_analytics_session_id_idx
  on public.reader_sessions (analytics_session_id)
  where analytics_session_id is not null;

create or replace function public.has_admin_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case p_permission
    when 'manage_content' then public.current_admin_role() in ('super_admin', 'content_admin')
    when 'review_certificates' then public.current_admin_role() in ('super_admin', 'certificate_reviewer')
    when 'view_reports' then public.current_admin_role() in ('super_admin', 'report_viewer')
    when 'view_sensitive_analytics' then public.current_admin_role() = 'super_admin'
    when 'manage_admins' then public.current_admin_role() = 'super_admin'
    when 'view_audit_log' then public.current_admin_role() = 'super_admin'
    else false
  end
$$;

insert into public.analytics_sessions (
  id,
  visitor_id,
  started_at,
  last_active_at,
  ended_at,
  active_seconds,
  landing_path,
  exit_path,
  route_group,
  source,
  device_type,
  operating_system,
  browser,
  screen_bucket,
  series_id,
  episode_id,
  created_at,
  updated_at
)
select
  reader_sessions.id,
  reader_sessions.visitor_id,
  reader_sessions.started_at,
  reader_sessions.last_active_at,
  reader_sessions.ended_at,
  reader_sessions.active_seconds,
  '/series/' || series.slug || '/episodes/' || episodes.slug,
  '/series/' || series.slug || '/episodes/' || episodes.slug,
  'public',
  reader_sessions.entry_source,
  case
    when reader_sessions.device_type in ('desktop', 'mobile', 'tablet')
      then reader_sessions.device_type
    else 'other'
  end,
  reader_sessions.operating_system,
  reader_sessions.browser,
  reader_sessions.screen_bucket,
  series.id,
  episodes.id,
  reader_sessions.created_at,
  reader_sessions.updated_at
from public.reader_sessions
join public.episodes on episodes.id = reader_sessions.episode_id
join public.series on series.id = episodes.series_id
on conflict (id) do nothing;

update public.reader_sessions
set analytics_session_id = reader_sessions.id
where analytics_session_id is null
  and exists (
    select 1
    from public.analytics_sessions
    where analytics_sessions.id = reader_sessions.id
  );

insert into public.analytics_page_views (
  id,
  session_id,
  path,
  route_group,
  started_at,
  ended_at,
  active_seconds,
  scroll_depth,
  series_id,
  episode_id,
  created_at,
  updated_at
)
select
  gen_random_uuid(),
  analytics_sessions.id,
  analytics_sessions.landing_path,
  analytics_sessions.route_group,
  analytics_sessions.started_at,
  analytics_sessions.ended_at,
  analytics_sessions.active_seconds,
  case when reader_sessions.completed_at is null then 0 else 100 end,
  analytics_sessions.series_id,
  analytics_sessions.episode_id,
  analytics_sessions.created_at,
  analytics_sessions.updated_at
from public.analytics_sessions
join public.reader_sessions
  on reader_sessions.analytics_session_id = analytics_sessions.id
where not exists (
  select 1
  from public.analytics_page_views
  where analytics_page_views.session_id = analytics_sessions.id
);

insert into public.analytics_events (
  id,
  session_id,
  event_name,
  occurred_at,
  properties,
  created_at
)
select
  reading_events.id,
  reader_sessions.analytics_session_id,
  'reading_' || reading_events.event_type,
  reading_events.occurred_at,
  jsonb_build_object(
    'activeSeconds', reading_events.active_seconds,
    'maxPageNumber', reading_events.max_page_number,
    'completed', reading_events.completed,
    'legacyBackfill', true
  ),
  reading_events.created_at
from public.reading_events
join public.reader_sessions on reader_sessions.id = reading_events.session_id
where reader_sessions.analytics_session_id is not null
on conflict (id) do nothing;

create function public.consume_analytics_rate_limit(
  p_key_hash text,
  p_limit integer default 120
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_window timestamptz := date_trunc('minute', timezone('utc', now()));
  next_count integer;
begin
  if current_setting('request.jwt.claim.role', true) <> 'service_role' then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  if char_length(p_key_hash) < 16 or p_limit < 1 then
    return false;
  end if;

  insert into public.analytics_rate_limits (key_hash, window_started_at, request_count)
  values (p_key_hash, current_window, 1)
  on conflict (key_hash, window_started_at) do update
    set request_count = analytics_rate_limits.request_count + 1
  returning request_count into next_count;

  return next_count <= p_limit;
end;
$$;

create function public.ingest_analytics_session(
  p_session jsonb,
  p_network jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session_id uuid := (p_session ->> 'id')::uuid;
  v_visitor_id uuid := (p_session ->> 'visitorId')::uuid;
  first_visit boolean;
begin
  if current_setting('request.jwt.claim.role', true) <> 'service_role' then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select not exists (
    select 1
    from public.analytics_sessions
    where analytics_sessions.visitor_id = v_visitor_id
  ) into first_visit;

  insert into public.analytics_sessions (
    id,
    visitor_id,
    landing_path,
    exit_path,
    route_group,
    referrer_host,
    referrer_path,
    source,
    device_type,
    operating_system,
    browser,
    screen_bucket,
    country_code,
    is_returning,
    is_bot
  )
  values (
    v_session_id,
    v_visitor_id,
    left(coalesce(nullif(p_session ->> 'path', ''), '/'), 512),
    left(coalesce(nullif(p_session ->> 'path', ''), '/'), 512),
    coalesce(nullif(p_session ->> 'routeGroup', ''), 'public'),
    nullif(left(p_session ->> 'referrerHost', 255), ''),
    nullif(left(p_session ->> 'referrerPath', 512), ''),
    left(coalesce(nullif(p_session ->> 'source', ''), 'direct'), 128),
    coalesce(nullif(p_session ->> 'deviceType', ''), 'other'),
    left(coalesce(nullif(p_session ->> 'operatingSystem', ''), 'Other'), 128),
    left(coalesce(nullif(p_session ->> 'browser', ''), 'Other'), 128),
    left(coalesce(nullif(p_session ->> 'screenBucket', ''), 'unknown'), 64),
    coalesce(nullif(p_network ->> 'countryCode', ''), 'ZZ'),
    not first_visit,
    coalesce((p_session ->> 'isBot')::boolean, false)
  )
  on conflict (id) do update
  set last_active_at = timezone('utc', now());

  insert into public.analytics_network_observations (
    session_id,
    ip_address,
    ip_hash,
    country_code
  )
  values (
    v_session_id,
    nullif(p_network ->> 'ipAddress', '')::inet,
    p_network ->> 'ipHash',
    coalesce(nullif(p_network ->> 'countryCode', ''), 'ZZ')
  )
  on conflict (session_id) do nothing;

  return v_session_id;
end;
$$;

create function public.ingest_analytics_events(
  p_session_id uuid,
  p_visitor_id uuid,
  p_events jsonb
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  event_data jsonb;
  event_properties jsonb;
  event_id uuid;
  inserted_event_id uuid;
  event_name text;
  event_time timestamptz;
  ingested_count integer := 0;
  v_episode_id uuid;
  v_series_id uuid;
  v_page_id uuid;
  v_page_number integer;
  v_active_seconds integer;
  v_visible_ratio numeric;
begin
  if current_setting('request.jwt.claim.role', true) <> 'service_role' then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  if jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) > 50 then
    raise exception 'invalid event batch';
  end if;

  if not exists (
    select 1
    from public.analytics_sessions
    where id = p_session_id and visitor_id = p_visitor_id
  ) then
    raise exception 'analytics session not found' using errcode = '42501';
  end if;

  for event_data in select value from jsonb_array_elements(p_events)
  loop
    event_id := (event_data ->> 'id')::uuid;
    event_name := event_data ->> 'name';
    event_properties := coalesce(event_data -> 'properties', '{}'::jsonb);
    event_time := greatest(
      timezone('utc', now()) - interval '1 day',
      least(
        timezone('utc', now()) + interval '5 minutes',
        coalesce(nullif(event_data ->> 'occurredAt', '')::timestamptz, timezone('utc', now()))
      )
    );
    inserted_event_id := null;

    insert into public.analytics_events (
      id,
      session_id,
      event_name,
      event_version,
      occurred_at,
      properties
    )
    values (
      event_id,
      p_session_id,
      event_name,
      coalesce((event_data ->> 'version')::smallint, 1),
      event_time,
      event_properties
    )
    on conflict (id) do nothing
    returning id into inserted_event_id;

    if inserted_event_id is null then
      continue;
    end if;

    ingested_count := ingested_count + 1;

    update public.analytics_sessions
    set
      last_active_at = greatest(last_active_at, event_time),
      active_seconds = greatest(
        analytics_sessions.active_seconds,
        coalesce((event_properties ->> 'totalActiveSeconds')::integer, 0)
      ),
      exit_path = left(coalesce(nullif(event_properties ->> 'path', ''), exit_path), 512)
    where id = p_session_id;

    if event_name = 'page_view_started' then
      insert into public.analytics_page_views (
        id,
        session_id,
        path,
        route_group,
        started_at,
        series_id,
        episode_id
      )
      values (
        (event_properties ->> 'pageViewId')::uuid,
        p_session_id,
        left(event_properties ->> 'path', 512),
        coalesce(nullif(event_properties ->> 'routeGroup', ''), 'public'),
        event_time,
        nullif(event_properties ->> 'seriesId', '')::uuid,
        nullif(event_properties ->> 'episodeId', '')::uuid
      )
      on conflict (id) do nothing;
    elsif event_name in ('page_view_progress', 'page_view_ended') then
      update public.analytics_page_views
      set
        active_seconds = greatest(
          analytics_page_views.active_seconds,
          coalesce((event_properties ->> 'activeSeconds')::integer, 0)
        ),
        scroll_depth = greatest(
          analytics_page_views.scroll_depth,
          coalesce((event_properties ->> 'scrollDepth')::smallint, 0)
        ),
        ended_at = case
          when event_name = 'page_view_ended' then event_time
          else analytics_page_views.ended_at
        end
      where id = (event_properties ->> 'pageViewId')::uuid
        and session_id = p_session_id;
    elsif event_name = 'reader_content_linked' then
      v_episode_id := (event_properties ->> 'episodeId')::uuid;
      select episodes.series_id into v_series_id
      from public.episodes
      where episodes.id = v_episode_id;

      update public.analytics_sessions
      set series_id = v_series_id,
          episode_id = v_episode_id
      where id = p_session_id;
    elsif event_name = 'reader_page_engaged' then
      v_episode_id := (event_properties ->> 'episodeId')::uuid;
      v_page_id := nullif(event_properties ->> 'pageId', '')::uuid;
      v_page_number := (event_properties ->> 'pageNumber')::integer;
      v_active_seconds := greatest((event_properties ->> 'activeSeconds')::integer, 0);
      v_visible_ratio := greatest(
        0,
        least((event_properties ->> 'visibleRatio')::numeric, 1)
      );

      insert into public.reader_page_engagement (
        session_id,
        episode_id,
        page_id,
        page_number,
        active_seconds,
        view_count,
        max_visible_ratio,
        first_seen_at,
        last_seen_at
      )
      values (
        p_session_id,
        v_episode_id,
        v_page_id,
        v_page_number,
        v_active_seconds,
        1,
        v_visible_ratio,
        event_time,
        event_time
      )
      on conflict (session_id, episode_id, page_number) do update
      set
        active_seconds = reader_page_engagement.active_seconds + excluded.active_seconds,
        view_count = reader_page_engagement.view_count + 1,
        max_visible_ratio = greatest(
          reader_page_engagement.max_visible_ratio,
          excluded.max_visible_ratio
        ),
        last_seen_at = greatest(reader_page_engagement.last_seen_at, excluded.last_seen_at),
        page_id = coalesce(reader_page_engagement.page_id, excluded.page_id);
    elsif event_name = 'session_ended' then
      update public.analytics_sessions
      set ended_at = coalesce(ended_at, event_time),
          exit_path = left(coalesce(nullif(event_properties ->> 'path', ''), exit_path), 512)
      where id = p_session_id;
    end if;
  end loop;

  return ingested_count;
end;
$$;

create function public.purge_expired_analytics()
returns table (cleared_ip_addresses bigint, deleted_detail_sessions bigint)
language plpgsql
security definer
set search_path = public
as $$
declare
  cleared_count bigint;
  deleted_count bigint;
begin
  if current_setting('request.jwt.claim.role', true) <> 'service_role' then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  update public.analytics_network_observations
  set ip_address = null
  where ip_address is not null
    and expires_at <= timezone('utc', now());
  get diagnostics cleared_count = row_count;

  delete from public.analytics_sessions
  where started_at < timezone('utc', now()) - interval '5 years';
  get diagnostics deleted_count = row_count;

  delete from public.analytics_rate_limits
  where window_started_at < timezone('utc', now()) - interval '1 day';

  return query select cleared_count, deleted_count;
end;
$$;

revoke all on function public.consume_analytics_rate_limit(text, integer) from public;
revoke all on function public.ingest_analytics_session(jsonb, jsonb) from public;
revoke all on function public.ingest_analytics_events(uuid, uuid, jsonb) from public;
revoke all on function public.purge_expired_analytics() from public;

grant execute on function public.consume_analytics_rate_limit(text, integer) to service_role;
grant execute on function public.ingest_analytics_session(jsonb, jsonb) to service_role;
grant execute on function public.ingest_analytics_events(uuid, uuid, jsonb) to service_role;
grant execute on function public.purge_expired_analytics() to service_role;
