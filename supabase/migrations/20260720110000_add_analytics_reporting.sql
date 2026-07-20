create table public.analytics_daily_rollups (
  rollup_date date not null,
  dimension_type text not null,
  dimension_value text not null,
  sessions bigint not null default 0,
  approximate_visitors bigint not null default 0,
  page_views bigint not null default 0,
  active_seconds bigint not null default 0,
  completed_sessions bigint not null default 0,
  bounced_sessions bigint not null default 0,
  refreshed_at timestamptz not null default timezone('utc', now()),
  primary key (rollup_date, dimension_type, dimension_value)
);

create table public.analytics_fiscal_rollups (
  fiscal_year integer primary key,
  period_start date not null,
  period_end date not null,
  metrics jsonb not null,
  refreshed_at timestamptz not null default timezone('utc', now())
);

alter table public.analytics_daily_rollups enable row level security;
alter table public.analytics_fiscal_rollups enable row level security;

create function public.analytics_session_matches(
  p_session public.analytics_sessions,
  p_filters jsonb
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    p_session.started_at >= coalesce(
      nullif(p_filters ->> 'from', '')::timestamptz,
      timezone('utc', now()) - interval '30 days'
    )
    and p_session.started_at < coalesce(
      nullif(p_filters ->> 'to', '')::timestamptz,
      timezone('utc', now())
    )
    and (
      coalesce(nullif(p_filters ->> 'routeGroup', ''), 'public') = 'all'
      or p_session.route_group = coalesce(nullif(p_filters ->> 'routeGroup', ''), 'public')
    )
    and (
      coalesce((p_filters ->> 'includeBots')::boolean, false)
      or not p_session.is_bot
    )
    and (
      nullif(p_filters ->> 'seriesId', '') is null
      or p_session.series_id = (p_filters ->> 'seriesId')::uuid
    )
    and (
      nullif(p_filters ->> 'episodeId', '') is null
      or p_session.episode_id = (p_filters ->> 'episodeId')::uuid
    )
    and (
      nullif(p_filters ->> 'country', '') is null
      or p_session.country_code = p_filters ->> 'country'
    )
    and (
      nullif(p_filters ->> 'device', '') is null
      or p_session.device_type = p_filters ->> 'device'
    )
    and (
      nullif(p_filters ->> 'operatingSystem', '') is null
      or p_session.operating_system = p_filters ->> 'operatingSystem'
    )
    and (
      nullif(p_filters ->> 'browser', '') is null
      or p_session.browser = p_filters ->> 'browser'
    )
    and (
      nullif(p_filters ->> 'source', '') is null
      or p_session.source = p_filters ->> 'source'
    )
    and (
      nullif(p_filters ->> 'path', '') is null
      or exists (
        select 1 from public.analytics_page_views
        where analytics_page_views.session_id = p_session.id
          and analytics_page_views.path = p_filters ->> 'path'
      )
    )
    and (
      nullif(p_filters ->> 'readingMode', '') is null
      or exists (
        select 1 from public.reader_sessions
        where reader_sessions.analytics_session_id = p_session.id
          and reader_sessions.reading_mode = p_filters ->> 'readingMode'
      )
    )
    and (
      nullif(p_filters ->> 'returning', '') is null
      or p_session.is_returning = (p_filters ->> 'returning')::boolean
    )
    and (
      nullif(p_filters ->> 'completed', '') is null
      or exists (
        select 1
        from public.reader_sessions
        where reader_sessions.analytics_session_id = p_session.id
          and (reader_sessions.completed_at is not null) = (p_filters ->> 'completed')::boolean
      )
    )
$$;

create function public.analytics_mask_ip(p_ip inet)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  address text := host(p_ip);
begin
  if p_ip is null then
    return null;
  end if;
  if family(p_ip) = 4 then
    return regexp_replace(address, '\.[0-9]+$', '.xxx');
  end if;
  return split_part(address, ':', 1) || ':' ||
    split_part(address, ':', 2) || ':' ||
    split_part(address, ':', 3) || ':xxxx:…';
end;
$$;

create function public.refresh_analytics_daily_rollups(
  p_from date default (current_date - 2),
  p_to date default current_date
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_setting('request.jwt.claim.role', true) <> 'service_role' then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  delete from public.analytics_daily_rollups
  where rollup_date between p_from and p_to;

  insert into public.analytics_daily_rollups (
    rollup_date,
    dimension_type,
    dimension_value,
    sessions,
    approximate_visitors,
    page_views,
    active_seconds,
    completed_sessions,
    bounced_sessions
  )
  with session_facts as (
    select
      analytics_sessions.*,
      (analytics_sessions.started_at at time zone 'Asia/Bangkok')::date as local_date,
      coalesce(view_counts.page_views, 0) as page_views,
      reader_sessions.completed_at is not null as completed
    from public.analytics_sessions
    left join public.reader_sessions
      on reader_sessions.analytics_session_id = analytics_sessions.id
    left join lateral (
      select count(*)::bigint as page_views
      from public.analytics_page_views
      where analytics_page_views.session_id = analytics_sessions.id
    ) view_counts on true
    where (analytics_sessions.started_at at time zone 'Asia/Bangkok')::date
      between p_from and p_to
  ), dimensions as (
    select session_facts.*, 'all'::text as dimension_type, 'all'::text as dimension_value
    from session_facts
    union all
    select session_facts.*, 'country', country_code from session_facts
    union all
    select session_facts.*, 'device', device_type from session_facts
    union all
    select session_facts.*, 'source', source from session_facts
    union all
    select session_facts.*, 'path', landing_path from session_facts
    union all
    select
      session_facts.*,
      'episode',
      coalesce(episode_id::text, 'unknown')
    from session_facts
  )
  select
    local_date,
    dimension_type,
    dimension_value,
    count(*)::bigint,
    count(distinct visitor_id)::bigint,
    coalesce(sum(page_views), 0)::bigint,
    coalesce(sum(active_seconds), 0)::bigint,
    count(*) filter (where completed)::bigint,
    count(*) filter (where page_views <= 1 and active_seconds < 10)::bigint
  from dimensions
  group by local_date, dimension_type, dimension_value;
end;
$$;

create function public.refresh_analytics_fiscal_rollup(p_fiscal_year integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_start date := make_date(p_fiscal_year - 1, 10, 1);
  v_end date := make_date(p_fiscal_year, 10, 1);
begin
  if current_setting('request.jwt.claim.role', true) <> 'service_role' then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  insert into public.analytics_fiscal_rollups (
    fiscal_year,
    period_start,
    period_end,
    metrics,
    refreshed_at
  )
  select
    p_fiscal_year,
    v_start,
    v_end - 1,
    jsonb_build_object(
      'sessions', count(*)::bigint,
      'approximateVisitors', count(distinct visitor_id)::bigint,
      'pageViews', coalesce(sum(page_views.count), 0)::bigint,
      'activeSeconds', coalesce(sum(analytics_sessions.active_seconds), 0)::bigint,
      'completedSessions', count(*) filter (where reader_sessions.completed_at is not null)::bigint
    ),
    timezone('utc', now())
  from public.analytics_sessions
  left join public.reader_sessions
    on reader_sessions.analytics_session_id = analytics_sessions.id
  left join lateral (
    select count(*)::bigint as count
    from public.analytics_page_views
    where analytics_page_views.session_id = analytics_sessions.id
  ) page_views on true
  where analytics_sessions.started_at >= v_start::timestamptz
    and analytics_sessions.started_at < v_end::timestamptz
  on conflict (fiscal_year) do update
  set metrics = excluded.metrics,
      refreshed_at = excluded.refreshed_at;
end;
$$;

create function public.get_analytics_overview(p_filters jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_from timestamptz := coalesce(
    nullif(p_filters ->> 'from', '')::timestamptz,
    timezone('utc', now()) - interval '30 days'
  );
  v_to timestamptz := coalesce(
    nullif(p_filters ->> 'to', '')::timestamptz,
    timezone('utc', now())
  );
  v_compare_mode text := coalesce(nullif(p_filters ->> 'comparison', ''), 'previous');
  v_compare_from timestamptz;
  v_compare_to timestamptz;
  v_compare_filters jsonb;
  v_granularity text;
  v_result jsonb;
begin
  if not public.has_admin_permission('view_reports') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if v_to <= v_from then
    raise exception 'invalid analytics date range';
  end if;

  v_granularity := case p_filters ->> 'granularity'
    when 'hour' then 'hour'
    when 'day' then 'day'
    when 'week' then 'week'
    when 'month' then 'month'
    else case
      when v_to - v_from <= interval '2 days' then 'hour'
      when v_to - v_from <= interval '90 days' then 'day'
      when v_to - v_from <= interval '18 months' then 'week'
      else 'month'
    end
  end;

  if v_compare_mode = 'year' then
    v_compare_from := v_from - interval '1 year';
    v_compare_to := v_to - interval '1 year';
  elsif v_compare_mode = 'none' then
    v_compare_from := v_from;
    v_compare_to := v_from;
  else
    v_compare_from := v_from - (v_to - v_from);
    v_compare_to := v_from;
  end if;
  v_compare_filters := p_filters || jsonb_build_object(
    'from', v_compare_from,
    'to', v_compare_to
  );

  with current_sessions as (
    select * from public.analytics_sessions
    where public.analytics_session_matches(analytics_sessions, p_filters)
  ), comparison_sessions as (
    select * from public.analytics_sessions
    where v_compare_mode <> 'none'
      and public.analytics_session_matches(analytics_sessions, v_compare_filters)
  ), current_views as (
    select analytics_page_views.*
    from public.analytics_page_views
    join current_sessions on current_sessions.id = analytics_page_views.session_id
  ), comparison_views as (
    select analytics_page_views.*
    from public.analytics_page_views
    join comparison_sessions on comparison_sessions.id = analytics_page_views.session_id
  ), current_reader as (
    select reader_sessions.*
    from public.reader_sessions
    join current_sessions on current_sessions.id = reader_sessions.analytics_session_id
  ), comparison_reader as (
    select reader_sessions.*
    from public.reader_sessions
    join comparison_sessions on comparison_sessions.id = reader_sessions.analytics_session_id
  ), current_summary as (
    select jsonb_build_object(
      'approximateVisitors', count(distinct visitor_id)::bigint,
      'sessions', count(*)::bigint,
      'pageViews', (select count(*)::bigint from current_views),
      'activeSeconds', coalesce(sum(active_seconds), 0)::bigint,
      'averageActiveSeconds', coalesce(round(avg(active_seconds)::numeric, 1), 0),
      'completionRate', coalesce((
        select round(
          100.0 * count(*) filter (where completed_at is not null) /
          nullif(count(*), 0),
          1
        ) from current_reader
      ), 0),
      'averageRating', coalesce((
        select round(avg(episode_ratings.rating)::numeric, 1)
        from public.episode_ratings
        join public.episodes on episodes.id = episode_ratings.episode_id
        where episode_ratings.updated_at >= v_from
          and episode_ratings.updated_at < v_to
          and (
            nullif(p_filters ->> 'seriesId', '') is null
            or episodes.series_id = (p_filters ->> 'seriesId')::uuid
          )
          and (
            nullif(p_filters ->> 'episodeId', '') is null
            or episode_ratings.episode_id = (p_filters ->> 'episodeId')::uuid
          )
      ), 0),
      'ratingCount', (
        select count(*)::bigint
        from public.episode_ratings
        join public.episodes on episodes.id = episode_ratings.episode_id
        where episode_ratings.updated_at >= v_from
          and episode_ratings.updated_at < v_to
          and (
            nullif(p_filters ->> 'seriesId', '') is null
            or episodes.series_id = (p_filters ->> 'seriesId')::uuid
          )
          and (
            nullif(p_filters ->> 'episodeId', '') is null
            or episode_ratings.episode_id = (p_filters ->> 'episodeId')::uuid
          )
      ),
      'bounceRate', coalesce(round(
        100.0 * count(*) filter (
          where active_seconds < 10
            and (select count(*) from current_views where current_views.session_id = current_sessions.id) <= 1
        ) / nullif(count(*), 0),
        1
      ), 0)
    ) as value
    from current_sessions
  ), comparison_summary as (
    select jsonb_build_object(
      'approximateVisitors', count(distinct visitor_id)::bigint,
      'sessions', count(*)::bigint,
      'pageViews', (select count(*)::bigint from comparison_views),
      'activeSeconds', coalesce(sum(active_seconds), 0)::bigint,
      'averageActiveSeconds', coalesce(round(avg(active_seconds)::numeric, 1), 0),
      'completionRate', coalesce((
        select round(
          100.0 * count(*) filter (where completed_at is not null) /
          nullif(count(*), 0),
          1
        ) from comparison_reader
      ), 0),
      'averageRating', coalesce((
        select round(avg(episode_ratings.rating)::numeric, 1)
        from public.episode_ratings
        join public.episodes on episodes.id = episode_ratings.episode_id
        where episode_ratings.updated_at >= v_compare_from
          and episode_ratings.updated_at < v_compare_to
          and (
            nullif(p_filters ->> 'seriesId', '') is null
            or episodes.series_id = (p_filters ->> 'seriesId')::uuid
          )
          and (
            nullif(p_filters ->> 'episodeId', '') is null
            or episode_ratings.episode_id = (p_filters ->> 'episodeId')::uuid
          )
      ), 0),
      'ratingCount', (
        select count(*)::bigint
        from public.episode_ratings
        join public.episodes on episodes.id = episode_ratings.episode_id
        where episode_ratings.updated_at >= v_compare_from
          and episode_ratings.updated_at < v_compare_to
          and (
            nullif(p_filters ->> 'seriesId', '') is null
            or episodes.series_id = (p_filters ->> 'seriesId')::uuid
          )
          and (
            nullif(p_filters ->> 'episodeId', '') is null
            or episode_ratings.episode_id = (p_filters ->> 'episodeId')::uuid
          )
      ),
      'bounceRate', coalesce(round(
        100.0 * count(*) filter (
          where active_seconds < 10
            and (select count(*) from comparison_views where comparison_views.session_id = comparison_sessions.id) <= 1
        ) / nullif(count(*), 0),
        1
      ), 0)
    ) as value
    from comparison_sessions
  ), current_session_trend as (
    select
      date_trunc(v_granularity, started_at at time zone 'Asia/Bangkok') as bucket,
      count(*)::bigint as sessions,
      count(distinct visitor_id)::bigint as visitors,
      coalesce(sum(active_seconds), 0)::bigint as active_seconds,
      count(*) filter (where is_returning)::bigint as returning_visitors,
      count(*) filter (where not is_returning)::bigint as new_visitors
    from current_sessions
    group by 1
  ), current_view_trend as (
    select
      date_trunc(v_granularity, started_at at time zone 'Asia/Bangkok') as bucket,
      count(*)::bigint as page_views
    from current_views
    group by 1
  ), current_reader_trend as (
    select
      date_trunc(v_granularity, started_at at time zone 'Asia/Bangkok') as bucket,
      coalesce(round(
        100.0 * count(*) filter (where completed_at is not null) /
        nullif(count(*), 0),
        1
      ), 0) as completion_rate
    from current_reader
    group by 1
  ), current_rating_trend as (
    select
      date_trunc(v_granularity, episode_ratings.updated_at at time zone 'Asia/Bangkok') as bucket,
      round(avg(episode_ratings.rating)::numeric, 1) as average_rating
    from public.episode_ratings
    join public.episodes on episodes.id = episode_ratings.episode_id
    where episode_ratings.updated_at >= v_from
      and episode_ratings.updated_at < v_to
      and (
        nullif(p_filters ->> 'seriesId', '') is null
        or episodes.series_id = (p_filters ->> 'seriesId')::uuid
      )
      and (
        nullif(p_filters ->> 'episodeId', '') is null
        or episodes.id = (p_filters ->> 'episodeId')::uuid
      )
    group by 1
  ), comparison_session_trend as (
    select
      date_trunc(v_granularity, started_at at time zone 'Asia/Bangkok') as bucket,
      count(*)::bigint as sessions,
      count(distinct visitor_id)::bigint as visitors,
      coalesce(sum(active_seconds), 0)::bigint as active_seconds
    from comparison_sessions
    group by 1
  ), comparison_view_trend as (
    select
      date_trunc(v_granularity, started_at at time zone 'Asia/Bangkok') as bucket,
      count(*)::bigint as page_views
    from comparison_views
    group by 1
  ), reader_progress as (
    select
      current_reader.*,
      greatest(page_totals.page_count, 1) as page_count
    from current_reader
    left join lateral (
      select count(*)::integer as page_count
      from public.episode_pages
      where episode_pages.episode_id = current_reader.episode_id
    ) page_totals on true
  )
  select jsonb_build_object(
    'summary', (select value from current_summary),
    'comparison', (select value from comparison_summary),
    'granularity', v_granularity,
    'trend', coalesce((
      select jsonb_agg(jsonb_build_object(
        'bucket', session_trend.bucket,
        'visitors', session_trend.visitors,
        'sessions', session_trend.sessions,
        'pageViews', coalesce(view_trend.page_views, 0),
        'activeSeconds', session_trend.active_seconds,
        'completionRate', coalesce(reader_trend.completion_rate, 0),
        'averageRating', coalesce(rating_trend.average_rating, 0)
      ) order by session_trend.bucket)
      from current_session_trend session_trend
      left join current_view_trend view_trend using (bucket)
      left join current_reader_trend reader_trend using (bucket)
      left join current_rating_trend rating_trend using (bucket)
    ), '[]'::jsonb),
    'comparisonTrend', coalesce((
      select jsonb_agg(jsonb_build_object(
        'bucket', session_trend.bucket,
        'visitors', session_trend.visitors,
        'sessions', session_trend.sessions,
        'pageViews', coalesce(view_trend.page_views, 0),
        'activeSeconds', session_trend.active_seconds
      ) order by session_trend.bucket)
      from comparison_session_trend session_trend
      left join comparison_view_trend view_trend using (bucket)
    ), '[]'::jsonb),
    'newReturning', coalesce((
      select jsonb_agg(jsonb_build_object(
        'bucket', bucket,
        'newVisitors', new_visitors,
        'returningVisitors', returning_visitors
      ) order by bucket)
      from current_session_trend
    ), '[]'::jsonb),
    'funnel', jsonb_build_array(
      jsonb_build_object('stage', 'started', 'value', (select count(*) from reader_progress)),
      jsonb_build_object('stage', 'quarter', 'value', (select count(*) from reader_progress where max_page_number >= ceiling(page_count * 0.25))),
      jsonb_build_object('stage', 'half', 'value', (select count(*) from reader_progress where max_page_number >= ceiling(page_count * 0.50))),
      jsonb_build_object('stage', 'threeQuarters', 'value', (select count(*) from reader_progress where max_page_number >= ceiling(page_count * 0.75))),
      jsonb_build_object('stage', 'completed', 'value', (select count(*) from reader_progress where completed_at is not null))
    ),
    'heatmap', coalesce((
      select jsonb_agg(jsonb_build_object('day', day_number, 'hour', hour_number, 'value', session_count))
      from (
        select
          extract(isodow from started_at at time zone 'Asia/Bangkok')::integer as day_number,
          extract(hour from started_at at time zone 'Asia/Bangkok')::integer as hour_number,
          count(*)::bigint as session_count
        from current_sessions
        group by 1, 2
      ) heatmap_values
    ), '[]'::jsonb),
    'topContent', coalesce((
      select jsonb_agg(to_jsonb(content_values) order by content_values.sessions desc)
      from (
        select
          series.id as series_id,
          series.title as series_title,
          episodes.id as episode_id,
          episodes.title as episode_title,
          episodes.episode_number,
          count(*)::bigint as sessions,
          count(*) filter (where current_reader.completed_at is not null)::bigint as completed,
          coalesce(sum(current_reader.active_seconds), 0)::bigint as active_seconds,
          coalesce(ratings.average_rating, 0) as average_rating
        from current_reader
        join public.episodes on episodes.id = current_reader.episode_id
        join public.series on series.id = episodes.series_id
        left join public.episode_rating_summaries ratings on ratings.episode_id = episodes.id
        group by series.id, series.title, episodes.id, episodes.title,
          episodes.episode_number, ratings.average_rating
        order by sessions desc
        limit 10
      ) content_values
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

create function public.get_analytics_breakdowns(p_filters jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_from timestamptz := coalesce(nullif(p_filters ->> 'from', '')::timestamptz, timezone('utc', now()) - interval '30 days');
  v_to timestamptz := coalesce(nullif(p_filters ->> 'to', '')::timestamptz, timezone('utc', now()));
  v_result jsonb;
begin
  if not public.has_admin_permission('view_reports') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  with current_sessions as (
    select * from public.analytics_sessions
    where public.analytics_session_matches(analytics_sessions, p_filters)
  ), current_views as (
    select analytics_page_views.*
    from public.analytics_page_views
    join current_sessions on current_sessions.id = analytics_page_views.session_id
  ), current_reader as (
    select reader_sessions.*
    from public.reader_sessions
    join current_sessions on current_sessions.id = reader_sessions.analytics_session_id
  )
  select jsonb_build_object(
    'paths', coalesce((
      select jsonb_agg(to_jsonb(dimension_values) order by dimension_values.count desc)
      from (
        select path as name, count(*)::bigint as count,
          coalesce(round(avg(active_seconds)::numeric, 1), 0) as average_active_seconds
        from current_views group by path order by count desc limit 20
      ) dimension_values
    ), '[]'::jsonb),
    'landingPages', coalesce((
      select jsonb_agg(to_jsonb(dimension_values) order by dimension_values.count desc)
      from (
        select landing_path as name, count(*)::bigint as count
        from current_sessions group by landing_path order by count desc limit 15
      ) dimension_values
    ), '[]'::jsonb),
    'exitPages', coalesce((
      select jsonb_agg(to_jsonb(dimension_values) order by dimension_values.count desc)
      from (
        select coalesce(exit_path, landing_path) as name, count(*)::bigint as count
        from current_sessions group by coalesce(exit_path, landing_path)
        order by count desc limit 15
      ) dimension_values
    ), '[]'::jsonb),
    'referrers', coalesce((
      select jsonb_agg(to_jsonb(dimension_values) order by dimension_values.count desc)
      from (
        select coalesce(referrer_host, source, 'direct') as name, count(*)::bigint as count
        from current_sessions group by coalesce(referrer_host, source, 'direct')
        order by count desc limit 15
      ) dimension_values
    ), '[]'::jsonb),
    'devices', coalesce((
      select jsonb_agg(to_jsonb(dimension_values) order by dimension_values.count desc)
      from (select device_type as name, count(*)::bigint as count from current_sessions group by device_type) dimension_values
    ), '[]'::jsonb),
    'operatingSystems', coalesce((
      select jsonb_agg(to_jsonb(dimension_values) order by dimension_values.count desc)
      from (select operating_system as name, count(*)::bigint as count from current_sessions group by operating_system) dimension_values
    ), '[]'::jsonb),
    'browsers', coalesce((
      select jsonb_agg(to_jsonb(dimension_values) order by dimension_values.count desc)
      from (select browser as name, count(*)::bigint as count from current_sessions group by browser) dimension_values
    ), '[]'::jsonb),
    'screens', coalesce((
      select jsonb_agg(to_jsonb(dimension_values) order by dimension_values.count desc)
      from (select screen_bucket as name, count(*)::bigint as count from current_sessions group by screen_bucket) dimension_values
    ), '[]'::jsonb),
    'countries', coalesce((
      select jsonb_agg(to_jsonb(dimension_values) order by dimension_values.count desc)
      from (select country_code as name, count(*)::bigint as count from current_sessions group by country_code) dimension_values
    ), '[]'::jsonb),
    'readingModes', coalesce((
      select jsonb_agg(to_jsonb(dimension_values) order by dimension_values.count desc)
      from (select reading_mode as name, count(*)::bigint as count from current_reader group by reading_mode) dimension_values
    ), '[]'::jsonb),
    'ratingDistribution', coalesce((
      select jsonb_agg(to_jsonb(dimension_values) order by dimension_values.rating)
      from (
        select rating::integer as rating, count(*)::bigint as count
        from public.episode_ratings
        join public.episodes on episodes.id = episode_ratings.episode_id
        where episode_ratings.updated_at >= v_from and episode_ratings.updated_at < v_to
          and (nullif(p_filters ->> 'seriesId', '') is null or episodes.series_id = (p_filters ->> 'seriesId')::uuid)
          and (nullif(p_filters ->> 'episodeId', '') is null or episodes.id = (p_filters ->> 'episodeId')::uuid)
        group by rating
      ) dimension_values
    ), '[]'::jsonb),
    'pageEngagement', coalesce((
      select jsonb_agg(to_jsonb(dimension_values) order by dimension_values.episode_number, dimension_values.page_number)
      from (
        select
          series.title as series_title,
          episodes.title as episode_title,
          episodes.episode_number,
          reader_page_engagement.page_number,
          sum(reader_page_engagement.active_seconds)::bigint as active_seconds,
          count(distinct reader_page_engagement.session_id)::bigint as sessions,
          round(avg(reader_page_engagement.max_visible_ratio)::numeric, 3) as visible_ratio
        from public.reader_page_engagement
        join current_sessions on current_sessions.id = reader_page_engagement.session_id
        join public.episodes on episodes.id = reader_page_engagement.episode_id
        join public.series on series.id = episodes.series_id
        group by series.title, episodes.title, episodes.episode_number,
          reader_page_engagement.page_number
      ) dimension_values
    ), '[]'::jsonb),
    'dropOff', coalesce((
      select jsonb_agg(to_jsonb(dimension_values) order by dimension_values.episode_number, dimension_values.page_number)
      from (
        select
          series.title as series_title,
          episodes.title as episode_title,
          episodes.episode_number,
          current_reader.max_page_number as page_number,
          count(*)::bigint as sessions
        from current_reader
        join public.episodes on episodes.id = current_reader.episode_id
        join public.series on series.id = episodes.series_id
        where current_reader.completed_at is null
        group by series.title, episodes.title, episodes.episode_number,
          current_reader.max_page_number
      ) dimension_values
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

create function public.get_analytics_sessions(
  p_filters jsonb default '{}'::jsonb,
  p_cursor timestamptz default null,
  p_limit integer default 50
)
returns table (
  session_id uuid,
  visitor_id uuid,
  started_at timestamptz,
  ended_at timestamptz,
  active_seconds integer,
  page_views bigint,
  landing_path text,
  exit_path text,
  source text,
  country_code text,
  device_type text,
  operating_system text,
  browser text,
  series_title text,
  episode_title text,
  completed boolean,
  network_observation_id uuid,
  masked_ip text,
  raw_ip_available boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.has_admin_permission('view_reports') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  return query
  select
    analytics_sessions.id,
    analytics_sessions.visitor_id,
    analytics_sessions.started_at,
    analytics_sessions.ended_at,
    analytics_sessions.active_seconds,
    (select count(*)::bigint from public.analytics_page_views where analytics_page_views.session_id = analytics_sessions.id),
    analytics_sessions.landing_path,
    analytics_sessions.exit_path,
    analytics_sessions.source,
    analytics_sessions.country_code,
    analytics_sessions.device_type,
    analytics_sessions.operating_system,
    analytics_sessions.browser,
    series.title,
    episodes.title,
    reader_sessions.completed_at is not null,
    network.id,
    public.analytics_mask_ip(network.ip_address),
    network.ip_address is not null and network.expires_at > timezone('utc', now())
  from public.analytics_sessions
  left join public.series on series.id = analytics_sessions.series_id
  left join public.episodes on episodes.id = analytics_sessions.episode_id
  left join public.reader_sessions on reader_sessions.analytics_session_id = analytics_sessions.id
  left join public.analytics_network_observations network on network.session_id = analytics_sessions.id
  where public.analytics_session_matches(analytics_sessions, p_filters)
    and (p_cursor is null or analytics_sessions.started_at < p_cursor)
  order by analytics_sessions.started_at desc, analytics_sessions.id desc
  limit least(greatest(p_limit, 1), 100);
end;
$$;

create function public.get_analytics_session_detail(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if not public.has_admin_permission('view_reports') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'session', jsonb_build_object(
      'id', analytics_sessions.id,
      'startedAt', analytics_sessions.started_at,
      'endedAt', analytics_sessions.ended_at,
      'activeSeconds', analytics_sessions.active_seconds,
      'landingPath', analytics_sessions.landing_path,
      'exitPath', analytics_sessions.exit_path,
      'countryCode', analytics_sessions.country_code,
      'deviceType', analytics_sessions.device_type,
      'operatingSystem', analytics_sessions.operating_system,
      'browser', analytics_sessions.browser,
      'source', analytics_sessions.source
    ),
    'timeline', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id,
        'path', path,
        'startedAt', started_at,
        'endedAt', ended_at,
        'activeSeconds', active_seconds,
        'scrollDepth', scroll_depth
      ) order by started_at)
      from public.analytics_page_views
      where analytics_page_views.session_id = p_session_id
    ), '[]'::jsonb),
    'readerPages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'episodeId', episode_id,
        'pageNumber', page_number,
        'activeSeconds', active_seconds,
        'viewCount', view_count,
        'visibleRatio', max_visible_ratio
      ) order by page_number)
      from public.reader_page_engagement
      where reader_page_engagement.session_id = p_session_id
    ), '[]'::jsonb)
  ) into v_result
  from public.analytics_sessions
  where analytics_sessions.id = p_session_id;

  return v_result;
end;
$$;

create function public.reveal_analytics_ip(
  p_observation_id uuid,
  p_reason text default 'dashboard investigation'
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ip text;
  v_session_id uuid;
begin
  if not public.has_admin_permission('view_sensitive_analytics') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select host(ip_address), session_id into v_ip, v_session_id
  from public.analytics_network_observations
  where id = p_observation_id
    and ip_address is not null
    and expires_at > timezone('utc', now());

  if v_ip is null then
    return null;
  end if;

  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    after_data
  ) values (
    auth.uid(),
    'view_sensitive',
    'analytics_network_observation',
    p_observation_id,
    jsonb_build_object('sessionId', v_session_id, 'reason', left(p_reason, 255))
  );

  return v_ip;
end;
$$;

create function public.log_analytics_export(
  p_format text,
  p_filters jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_admin_permission('view_reports') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_format not in ('csv', 'xlsx', 'pdf', 'png') then
    raise exception 'unsupported export format';
  end if;

  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    after_data
  ) values (
    auth.uid(),
    'export',
    'analytics_report',
    gen_random_uuid(),
    jsonb_build_object('format', p_format, 'filters', p_filters)
  );
end;
$$;

create or replace function public.purge_expired_analytics()
returns table (cleared_ip_addresses bigint, deleted_detail_sessions bigint)
language plpgsql
security definer
set search_path = public
as $$
declare
  cleared_count bigint;
  deleted_count bigint;
  current_fiscal_year integer := case
    when extract(month from current_date) >= 10 then extract(year from current_date)::integer + 1
    else extract(year from current_date)::integer
  end;
begin
  if current_setting('request.jwt.claim.role', true) <> 'service_role' then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  perform public.refresh_analytics_daily_rollups(current_date - 2, current_date);
  perform public.refresh_analytics_fiscal_rollup(current_fiscal_year);
  perform public.refresh_analytics_fiscal_rollup(current_fiscal_year - 1);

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

revoke all on function public.analytics_session_matches(public.analytics_sessions, jsonb) from public;
revoke all on function public.analytics_mask_ip(inet) from public;
revoke all on function public.refresh_analytics_daily_rollups(date, date) from public;
revoke all on function public.refresh_analytics_fiscal_rollup(integer) from public;
revoke all on function public.get_analytics_overview(jsonb) from public;
revoke all on function public.get_analytics_breakdowns(jsonb) from public;
revoke all on function public.get_analytics_sessions(jsonb, timestamptz, integer) from public;
revoke all on function public.get_analytics_session_detail(uuid) from public;
revoke all on function public.reveal_analytics_ip(uuid, text) from public;
revoke all on function public.log_analytics_export(text, jsonb) from public;

grant execute on function public.refresh_analytics_daily_rollups(date, date) to service_role;
grant execute on function public.refresh_analytics_fiscal_rollup(integer) to service_role;
grant execute on function public.get_analytics_overview(jsonb) to authenticated;
grant execute on function public.get_analytics_breakdowns(jsonb) to authenticated;
grant execute on function public.get_analytics_sessions(jsonb, timestamptz, integer) to authenticated;
grant execute on function public.get_analytics_session_detail(uuid) to authenticated;
grant execute on function public.reveal_analytics_ip(uuid, text) to authenticated;
grant execute on function public.log_analytics_export(text, jsonb) to authenticated;
