begin;
select plan(15);

insert into auth.users (id, email, raw_user_meta_data)
values
  ('20000000-0000-4000-8000-000000000001', 'analytics-super@example.com', '{"full_name":"Analytics Super"}'),
  ('20000000-0000-4000-8000-000000000002', 'analytics-report@example.com', '{"full_name":"Analytics Report"}'),
  ('20000000-0000-4000-8000-000000000003', 'analytics-reader@example.com', '{"full_name":"Analytics Reader"}');

update public.profiles set role = 'super_admin'
where id = '20000000-0000-4000-8000-000000000001';
update public.profiles set role = 'report_viewer'
where id = '20000000-0000-4000-8000-000000000002';

insert into public.series (id, slug, title, status, published_at)
values ('20000000-0000-4000-8000-000000000010', 'report-series', 'เรื่องรายงาน', 'published', now());

insert into public.episodes (
  id, series_id, slug, title, episode_number, status, published_at
) values (
  '20000000-0000-4000-8000-000000000011',
  '20000000-0000-4000-8000-000000000010',
  'report-episode',
  'ตอนรายงาน',
  1,
  'published',
  now()
);

insert into public.episode_pages (id, episode_id, image_path, page_number)
values
  ('20000000-0000-4000-8000-000000000012', '20000000-0000-4000-8000-000000000011', 'report/1.png', 1),
  ('20000000-0000-4000-8000-000000000013', '20000000-0000-4000-8000-000000000011', 'report/2.png', 2),
  ('20000000-0000-4000-8000-000000000014', '20000000-0000-4000-8000-000000000011', 'report/3.png', 3),
  ('20000000-0000-4000-8000-000000000015', '20000000-0000-4000-8000-000000000011', 'report/4.png', 4);

insert into public.analytics_sessions (
  id, visitor_id, started_at, last_active_at, ended_at, active_seconds,
  landing_path, exit_path, route_group, source, device_type,
  operating_system, browser, screen_bucket, country_code, series_id, episode_id
) values (
  '20000000-0000-4000-8000-000000000020',
  '20000000-0000-4000-8000-000000000021',
  now() - interval '1 hour',
  now() - interval '50 minutes',
  now() - interval '50 minutes',
  600,
  '/series/report-series/episodes/report-episode',
  '/series/report-series/episodes/report-episode',
  'public',
  'qr',
  'mobile',
  'Android',
  'Chrome',
  'small',
  'TH',
  '20000000-0000-4000-8000-000000000010',
  '20000000-0000-4000-8000-000000000011'
);

insert into public.reader_sessions (
  id, visitor_id, episode_id, started_at, last_active_at, ended_at,
  active_seconds, max_page_number, completed_at, reading_mode,
  device_type, operating_system, browser, screen_bucket, entry_source,
  analytics_session_id
) values (
  '20000000-0000-4000-8000-000000000022',
  '20000000-0000-4000-8000-000000000021',
  '20000000-0000-4000-8000-000000000011',
  now() - interval '1 hour',
  now() - interval '50 minutes',
  now() - interval '50 minutes',
  600,
  4,
  now() - interval '50 minutes',
  'scroll',
  'mobile',
  'Android',
  'Chrome',
  'small',
  'qr',
  '20000000-0000-4000-8000-000000000020'
);

insert into public.analytics_page_views (
  id, session_id, path, started_at, ended_at, active_seconds, scroll_depth,
  series_id, episode_id
) values (
  '20000000-0000-4000-8000-000000000023',
  '20000000-0000-4000-8000-000000000020',
  '/series/report-series/episodes/report-episode',
  now() - interval '1 hour',
  now() - interval '50 minutes',
  600,
  100,
  '20000000-0000-4000-8000-000000000010',
  '20000000-0000-4000-8000-000000000011'
);

insert into public.reader_page_engagement (
  session_id, episode_id, page_id, page_number, active_seconds,
  view_count, max_visible_ratio
) values (
  '20000000-0000-4000-8000-000000000020',
  '20000000-0000-4000-8000-000000000011',
  '20000000-0000-4000-8000-000000000012',
  1,
  180,
  1,
  1
);

insert into public.analytics_network_observations (
  id, session_id, ip_address, ip_hash, country_code
) values (
  '20000000-0000-4000-8000-000000000024',
  '20000000-0000-4000-8000-000000000020',
  '203.0.113.42',
  repeat('b', 64),
  'TH'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000003', true);

select throws_ok(
  $$select public.get_analytics_overview('{}')$$,
  '42501',
  'not authorized',
  'a regular user cannot open analytics reports'
);

select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000002', true);

select lives_ok(
  $$select public.get_analytics_overview('{}')$$,
  'a report viewer can load the visual overview'
);

select is(
  (public.get_analytics_overview('{}') -> 'summary' ->> 'sessions')::integer,
  1,
  'the overview counts the filtered session'
);

select is(
  (public.get_analytics_overview('{}') -> 'summary' ->> 'completionRate')::numeric,
  100.0,
  'the overview calculates reading completion'
);

select is(
  jsonb_array_length(public.get_analytics_breakdowns('{}') -> 'pageEngagement'),
  1,
  'the breakdown includes per-page reading time'
);

select results_eq(
  $$
    select masked_ip, raw_ip_available::text
    from public.get_analytics_sessions('{}', null, 50)
  $$,
  $$values ('203.0.113.xxx'::text, 'true'::text)$$,
  'report viewers receive only masked network information'
);

select throws_ok(
  $$select public.reveal_analytics_ip('20000000-0000-4000-8000-000000000024')$$,
  '42501',
  'not authorized',
  'report viewers cannot reveal a raw IP address'
);

select lives_ok(
  $$select public.log_analytics_export('csv', '{}')$$,
  'report exports are recorded without exposing audit tables'
);

select is(
  (public.get_analytics_overview('{"path":"/series/report-series/episodes/report-episode"}') -> 'summary' ->> 'sessions')::integer,
  1,
  'route click-through filters the complete dashboard dataset'
);

select is(
  (public.get_analytics_overview('{"readingMode":"scroll"}') -> 'summary' ->> 'sessions')::integer,
  1,
  'reading mode filters the complete dashboard dataset'
);

select is(
  public.get_analytics_overview('{"granularity":"month"}') ->> 'granularity',
  'month',
  'monthly report granularity is preserved across a custom range'
);

select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000001', true);

select is(
  public.reveal_analytics_ip('20000000-0000-4000-8000-000000000024'),
  '203.0.113.42',
  'a super admin can reveal an unexpired IP address'
);

reset role;

select results_eq(
  $$
    select action, entity_type
    from public.audit_logs
    where actor_id = '20000000-0000-4000-8000-000000000001'
      and action = 'view_sensitive'
  $$,
  $$values ('view_sensitive'::text, 'analytics_network_observation'::text)$$,
  'revealing sensitive analytics leaves an audit record'
);

set local role service_role;
select set_config('request.jwt.claim.role', 'service_role', true);
select lives_ok(
  $$select public.refresh_analytics_daily_rollups(current_date, current_date)$$,
  'the service role can refresh permanent daily rollups'
);

select lives_ok(
  $$select public.refresh_analytics_fiscal_rollup(
    case when extract(month from current_date) >= 10
      then extract(year from current_date)::integer + 1
      else extract(year from current_date)::integer
    end
  )$$,
  'fiscal-year reporting spans the October boundary without losing rollups'
);

select * from finish();
rollback;
