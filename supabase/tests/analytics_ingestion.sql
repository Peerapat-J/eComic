begin;
select plan(9);

insert into public.series (id, slug, title, status, published_at)
values (
  '10000000-0000-4000-8000-000000000001',
  'secure-analytics-series',
  'เรื่องทดสอบ Analytics',
  'published',
  now()
);

insert into public.episodes (
  id,
  series_id,
  slug,
  title,
  episode_number,
  status,
  published_at
)
values (
  '10000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000001',
  'secure-analytics-episode',
  'ตอนทดสอบ Analytics',
  1,
  'published',
  now()
);

insert into public.episode_pages (
  id,
  episode_id,
  image_path,
  page_number
)
values (
  '10000000-0000-4000-8000-000000000003',
  '10000000-0000-4000-8000-000000000002',
  'secure-analytics/page-1.png',
  1
);

set local role anon;

select throws_ok(
  $$
    select public.ingest_analytics_session(
      '{"id":"10000000-0000-4000-8000-000000000010","visitorId":"10000000-0000-4000-8000-000000000011","path":"/"}',
      '{"ipHash":"not-available","countryCode":"ZZ"}'
    )
  $$,
  '42501',
  null,
  'anonymous callers cannot invoke the protected ingestion RPC'
);

select throws_ok(
  $$
    insert into public.analytics_sessions (id, visitor_id, landing_path)
    values (
      '10000000-0000-4000-8000-000000000010',
      '10000000-0000-4000-8000-000000000011',
      '/'
    )
  $$,
  '42501',
  null,
  'anonymous callers cannot write analytics tables directly'
);

reset role;
set local role service_role;
select set_config('request.jwt.claim.role', 'service_role', true);

select ok(
  public.consume_analytics_rate_limit(repeat('a', 64), 2),
  'the service role can consume an analytics rate-limit slot'
);

select lives_ok(
  $$
    select public.ingest_analytics_session(
      '{"id":"10000000-0000-4000-8000-000000000010","visitorId":"10000000-0000-4000-8000-000000000011","path":"/series/secure-analytics-series/episodes/secure-analytics-episode","routeGroup":"public","source":"qr","deviceType":"mobile","operatingSystem":"Android","browser":"Chrome","screenBucket":"small","isBot":false}',
      '{"ipAddress":"203.0.113.10","ipHash":"0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef","countryCode":"TH"}'
    )
  $$,
  'the service role can start a protected analytics session'
);

select lives_ok(
  $$
    select public.ingest_analytics_events(
      '10000000-0000-4000-8000-000000000010',
      '10000000-0000-4000-8000-000000000011',
      '[
        {"id":"10000000-0000-4000-8000-000000000020","name":"page_view_started","version":1,"properties":{"pageViewId":"10000000-0000-4000-8000-000000000030","path":"/series/secure-analytics-series/episodes/secure-analytics-episode","routeGroup":"public"}},
        {"id":"10000000-0000-4000-8000-000000000021","name":"reader_content_linked","version":1,"properties":{"episodeId":"10000000-0000-4000-8000-000000000002"}},
        {"id":"10000000-0000-4000-8000-000000000022","name":"reader_page_engaged","version":1,"properties":{"episodeId":"10000000-0000-4000-8000-000000000002","pageId":"10000000-0000-4000-8000-000000000003","pageNumber":1,"activeSeconds":12,"visibleRatio":0.8,"totalActiveSeconds":12}},
        {"id":"10000000-0000-4000-8000-000000000023","name":"page_view_ended","version":1,"properties":{"pageViewId":"10000000-0000-4000-8000-000000000030","path":"/series/secure-analytics-series/episodes/secure-analytics-episode","activeSeconds":12,"scrollDepth":100,"totalActiveSeconds":12}},
        {"id":"10000000-0000-4000-8000-000000000024","name":"session_ended","version":1,"properties":{"path":"/series/secure-analytics-series/episodes/secure-analytics-episode","totalActiveSeconds":12}}
      ]'
    )
  $$,
  'the service role can ingest a validated analytics event batch'
);

select is(
  public.ingest_analytics_events(
    '10000000-0000-4000-8000-000000000010',
    '10000000-0000-4000-8000-000000000011',
    '[{"id":"10000000-0000-4000-8000-000000000022","name":"reader_page_engaged","version":1,"properties":{"episodeId":"10000000-0000-4000-8000-000000000002","pageNumber":1,"activeSeconds":12,"visibleRatio":0.8}}]'
  ),
  0,
  'duplicate event ids are ignored without double-counting engagement'
);

reset role;

select results_eq(
  $$
    select active_seconds::text, exit_path, country_code
    from public.analytics_sessions
    where id = '10000000-0000-4000-8000-000000000010'
  $$,
  $$values ('12'::text, '/series/secure-analytics-series/episodes/secure-analytics-episode'::text, 'TH'::text)$$,
  'the batch updates the session summary with trusted metadata'
);

select results_eq(
  $$
    select active_seconds::text, view_count::text, max_visible_ratio::text
    from public.reader_page_engagement
    where session_id = '10000000-0000-4000-8000-000000000010'
  $$,
  $$values ('12'::text, '1'::text, '0.800'::text)$$,
  'per-page engagement is accumulated exactly once'
);

update public.analytics_network_observations
set expires_at = timezone('utc', now()) - interval '1 minute'
where session_id = '10000000-0000-4000-8000-000000000010';

set local role service_role;
select set_config('request.jwt.claim.role', 'service_role', true);
select lives_ok(
  $$select * from public.purge_expired_analytics()$$,
  'the retention job clears expired sensitive data'
);
reset role;

select * from finish();
rollback;
