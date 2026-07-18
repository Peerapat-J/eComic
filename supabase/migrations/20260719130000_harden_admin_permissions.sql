create or replace function public.has_admin_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    case p_permission
      when 'manage_content' then public.current_admin_role() in ('super_admin', 'content_admin')
      when 'review_certificates' then public.current_admin_role() in ('super_admin', 'certificate_reviewer')
      when 'view_reports' then public.current_admin_role() in ('super_admin', 'report_viewer')
      when 'manage_admins' then public.current_admin_role() = 'super_admin'
      when 'view_audit_log' then public.current_admin_role() = 'super_admin'
      else false
    end,
    false
  )
$$;

create or replace function public.get_basic_dashboard(p_series_id uuid default null)
returns table (
  series_id uuid,
  series_title text,
  episode_id uuid,
  episode_title text,
  episode_number integer,
  read_sessions bigint,
  completed_sessions bigint,
  total_active_seconds bigint,
  average_active_seconds numeric,
  average_rating numeric,
  rating_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if public.has_admin_permission('view_reports') is not true then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  return query
  with session_metrics as (
    select
      reader_sessions.episode_id,
      count(*)::bigint as read_sessions,
      count(*) filter (where reader_sessions.completed_at is not null)::bigint
        as completed_sessions,
      coalesce(sum(reader_sessions.active_seconds), 0)::bigint
        as total_active_seconds,
      coalesce(round(avg(reader_sessions.active_seconds)::numeric, 1), 0)
        as average_active_seconds
    from public.reader_sessions
    group by reader_sessions.episode_id
  )
  select
    series.id,
    series.title,
    episodes.id,
    episodes.title,
    episodes.episode_number,
    coalesce(session_metrics.read_sessions, 0::bigint),
    coalesce(session_metrics.completed_sessions, 0::bigint),
    coalesce(session_metrics.total_active_seconds, 0::bigint),
    coalesce(session_metrics.average_active_seconds, 0::numeric),
    coalesce(episode_rating_summaries.average_rating, 0::numeric),
    coalesce(episode_rating_summaries.rating_count::bigint, 0::bigint)
  from public.episodes
  join public.series on series.id = episodes.series_id
  left join session_metrics on session_metrics.episode_id = episodes.id
  left join public.episode_rating_summaries
    on episode_rating_summaries.episode_id = episodes.id
  where series.status = 'published'
    and episodes.status = 'published'
    and (p_series_id is null or series.id = p_series_id)
  order by series.display_order, episodes.display_order, episodes.episode_number;
end;
$$;
