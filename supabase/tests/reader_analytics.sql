begin;
select plan(14);

insert into public.series (id, slug, title, status, published_at)
values (
  '00000000-0000-0000-0000-000000000101',
  'analytics-series',
  'เรื่องสถิติการอ่าน',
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
  '00000000-0000-0000-0000-000000000111',
  '00000000-0000-0000-0000-000000000101',
  'analytics-episode',
  'ตอนสำหรับสถิติ',
  1,
  'published',
  now()
);

insert into public.series (id, slug, title, status)
values (
  '00000000-0000-0000-0000-000000000102',
  'analytics-draft-series',
  'เรื่องสถิติการอ่านฉบับร่าง',
  'draft'
);

insert into public.episodes (
  id,
  series_id,
  slug,
  title,
  episode_number,
  status
)
values (
  '00000000-0000-0000-0000-000000000112',
  '00000000-0000-0000-0000-000000000102',
  'analytics-draft-episode',
  'ตอนร่างสำหรับสถิติ',
  1,
  'draft'
);

insert into public.episode_ratings (episode_id, visitor_id, rating)
values (
  '00000000-0000-0000-0000-000000000112',
  '00000000-0000-0000-0000-000000000202',
  4
);

set local role anon;

select lives_ok(
  $$
    insert into public.reader_sessions (
      id, visitor_id, episode_id, reading_mode,
      device_type, operating_system, browser, screen_bucket
    ) values (
      '00000000-0000-0000-0000-000000000201',
      '00000000-0000-0000-0000-000000000202',
      '00000000-0000-0000-0000-000000000111',
      'page', 'desktop', 'macOS', 'Safari', 'large'
    )
  $$,
  'anonymous reader can start a session without personal data'
);

select lives_ok(
  $$
    select public.record_reading_event(
      '00000000-0000-0000-0000-000000000201',
      '00000000-0000-0000-0000-000000000202',
      'progress',
      34,
      5,
      true
    )
  $$,
  'anonymous reader can record an event for its session'
);

select throws_ok(
  $$
    select public.record_reading_event(
      '00000000-0000-0000-0000-000000000201',
      '00000000-0000-0000-0000-000000000299',
      'progress',
      35,
      5,
      true
    )
  $$,
  '42501',
  'not authorized',
  'a different visitor cannot add events to the session'
);

select throws_ok(
  $$
    insert into public.reading_events (
      id, session_id, event_type, active_seconds, max_page_number, completed
    ) values (
      '00000000-0000-0000-0000-000000000203',
      '00000000-0000-0000-0000-000000000201',
      'progress', 36, 5, true
    )
  $$,
  '42501',
  null,
  'anonymous readers cannot bypass ownership with a direct event insert'
);

select lives_ok(
  $$
    select public.record_reader_session_progress(
      '00000000-0000-0000-0000-000000000201',
      '00000000-0000-0000-0000-000000000202',
      60,
      6,
      true,
      'page'
    )
  $$,
  'anonymous reader can update session progress'
);

select lives_ok(
  $$
    select public.record_reader_session_progress(
      '00000000-0000-0000-0000-000000000201',
      '00000000-0000-0000-0000-000000000202',
      10,
      2,
      false,
      'page'
    )
  $$,
  'a delayed progress update is accepted'
);

select lives_ok(
  $$
    select public.finalize_reader_session(
      '00000000-0000-0000-0000-000000000201',
      '00000000-0000-0000-0000-000000000202',
      60,
      6,
      true,
      'page'
    )
  $$,
  'anonymous reader can finalize a session'
);

reset role;

select results_eq(
  $$
    select
      active_seconds::text,
      max_page_number::text,
      (completed_at is not null)::text,
      (ended_at is not null)::text
    from public.reader_sessions
    where id = '00000000-0000-0000-0000-000000000201'
  $$,
  $$values ('60'::text, '6'::text, 'true'::text, 'true'::text)$$,
  'delayed progress cannot reduce or prevent finalizing an existing session snapshot'
);

set local role anon;

select is_empty(
  $$select id from public.reader_sessions$$,
  'anonymous readers cannot enumerate analytics sessions'
);

select is_empty(
  $$
    update public.reader_sessions
    set active_seconds = 999
    where id = '00000000-0000-0000-0000-000000000201'
    returning id
  $$,
  'anonymous readers cannot bypass the ownership RPC with a direct update'
);

select is_empty(
  $$
    select episode_id
    from public.episode_rating_summaries
    where episode_id = '00000000-0000-0000-0000-000000000112'
  $$,
  'anonymous readers cannot see rating summaries for draft episodes'
);

select lives_ok(
  $$
    select public.submit_episode_rating(
      '00000000-0000-0000-0000-000000000111',
      '00000000-0000-0000-0000-000000000202',
      3
    )
  $$,
  'anonymous reader can submit a rating'
);

select lives_ok(
  $$
    select public.submit_episode_rating(
      '00000000-0000-0000-0000-000000000111',
      '00000000-0000-0000-0000-000000000202',
      5
    )
  $$,
  'anonymous reader can replace a rating from the same browser'
);

select results_eq(
  $$
    select average_rating::text, rating_count::text
    from public.episode_rating_summaries
    where episode_id = '00000000-0000-0000-0000-000000000111'
  $$,
  $$values ('5.0'::text, '1'::text)$$,
  'rating summary only counts the browser once after an update'
);

select * from finish();
rollback;
