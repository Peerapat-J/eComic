begin;
select plan(18);

insert into auth.users (id, email, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000601', 'super@example.com', '{"full_name":"Super"}'),
  ('00000000-0000-0000-0000-000000000602', 'content@example.com', '{"full_name":"Content"}'),
  ('00000000-0000-0000-0000-000000000603', 'reviewer@example.com', '{"full_name":"Reviewer"}'),
  ('00000000-0000-0000-0000-000000000604', 'reports@example.com', '{"full_name":"Reports"}'),
  ('00000000-0000-0000-0000-000000000605', 'reader@example.com', '{"full_name":"Reader"}');

update public.profiles
set role = 'super_admin'
where id = '00000000-0000-0000-0000-000000000601';

update public.profiles
set role = 'content_admin'
where id = '00000000-0000-0000-0000-000000000602';

update public.profiles
set role = 'certificate_reviewer'
where id = '00000000-0000-0000-0000-000000000603';

update public.profiles
set role = 'report_viewer'
where id = '00000000-0000-0000-0000-000000000604';

insert into public.series (id, slug, title, status, published_at)
values ('00000000-0000-0000-0000-000000000611', 'admin-series', 'เรื่องสำหรับผู้ดูแล', 'published', now());

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000605', true);

select is_empty(
  $$select id from public.profiles where id <> auth.uid()$$,
  'regular authenticated user cannot list administrator profiles'
);

select throws_ok(
  $$insert into public.series (slug, title) values ('reader-write', 'not allowed')$$,
  '42501', null, 'regular authenticated user cannot write content'
);

select is(
  public.has_admin_permission('view_reports'),
  false,
  'a profile without an admin role has no report permission'
);

select throws_ok(
  $$select * from public.get_basic_dashboard(null)$$,
  '42501',
  'not authorized',
  'a profile without an admin role cannot call the dashboard RPC'
);

select throws_ok(
  $$
    select * from public.save_admin_episode(
      '00000000-0000-0000-0000-000000000621',
      '00000000-0000-0000-0000-000000000611',
      'reader-write',
      'not allowed',
      '',
      null,
      1,
      0,
      'draft',
      '[{"id":"00000000-0000-0000-0000-000000000631","image_path":"reader.png","alt_text":null,"page_number":1}]'
    )
  $$,
  '42501',
  'not authorized',
  'regular authenticated user cannot call the admin episode save RPC'
);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000602', true);

select lives_ok(
  $$insert into public.series (slug, title) values ('content-write', 'allowed')$$,
  'content admin can create content'
);

select ok(
  public.has_admin_permission('manage_content'),
  'content admin can manage content'
);

select ok(
  not public.has_admin_permission('view_reports'),
  'content admin cannot view reports'
);

select lives_ok(
  $$
    select * from public.save_admin_episode(
      '00000000-0000-0000-0000-000000000621',
      '00000000-0000-0000-0000-000000000611',
      'atomic-save',
      'บันทึกแบบอะตอมมิก',
      '',
      'cover.png',
      1,
      0,
      'draft',
      '[{"id":"00000000-0000-0000-0000-000000000631","image_path":"first.png","alt_text":"หน้าแรก","page_number":1},{"id":"00000000-0000-0000-0000-000000000632","image_path":"second.png","alt_text":"หน้าสอง","page_number":2}]'
    )
  $$,
  'content admin can save an episode and its pages atomically'
);

select is(
  (
    select string_agg(image_path, ',' order by page_number)
    from public.episode_pages
    where episode_id = '00000000-0000-0000-0000-000000000621'
  ),
  'first.png,second.png',
  'atomic episode save persists every page in display order'
);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000603', true);

select ok(
  public.has_admin_permission('review_certificates'),
  'certificate reviewer can review certificates'
);

select ok(
  not public.has_admin_permission('manage_content'),
  'certificate reviewer cannot manage content'
);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000604', true);

select ok(
  public.has_admin_permission('view_reports'),
  'report viewer can view reports'
);

select lives_ok(
  $$select * from public.get_basic_dashboard(null)$$,
  'report viewer can call the dashboard RPC'
);

select is_empty(
  $$select id from public.audit_logs$$,
  'report viewer cannot read audit logs'
);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000601', true);

select ok(
  public.has_admin_permission('manage_admins'),
  'super admin can manage administrators'
);

select results_eq(
  $$
    select actor_id::text, action, entity_type
    from public.audit_logs
    where entity_type = 'series'
  $$,
  $$values ('00000000-0000-0000-0000-000000000602'::text, 'insert'::text, 'series'::text)$$,
  'super admin can read the content admin audit log'
);

select results_eq(
  $$
    update public.profiles
    set display_name = 'Updated by Super Admin'
    where id = '00000000-0000-0000-0000-000000000602'
    returning display_name
  $$,
  $$values ('Updated by Super Admin'::text)$$,
  'super admin can update administrator profiles'
);

select * from finish();
rollback;
