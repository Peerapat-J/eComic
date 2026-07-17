begin;
select plan(4);

insert into public.series (id, slug, title, status, published_at)
values
  ('00000000-0000-0000-0000-000000000001', 'public-series', 'เรื่องเผยแพร่', 'published', now()),
  ('00000000-0000-0000-0000-000000000002', 'draft-series', 'เรื่องร่าง', 'draft', null);

insert into public.episodes (id, series_id, slug, title, episode_number, status, published_at)
values
  ('00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000001', 'public-episode', 'ตอนเผยแพร่', 1, 'published', now()),
  ('00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000002', 'hidden-episode', 'ตอนซ่อน', 1, 'published', now());

insert into public.episode_pages (episode_id, image_path, page_number)
values
  ('00000000-0000-0000-0000-000000000011', 'public/1.jpg', 1),
  ('00000000-0000-0000-0000-000000000012', 'hidden/1.jpg', 1);

set local role anon;

select results_eq(
  'select slug from public.series order by slug',
  $$values ('public-series'::text)$$,
  'anonymous reader only sees published series'
);

select results_eq(
  'select slug from public.episodes order by slug',
  $$values ('public-episode'::text)$$,
  'anonymous reader cannot see episodes in a draft series'
);

select results_eq(
  'select image_path from public.episode_pages order by image_path',
  $$values ('public/1.jpg'::text)$$,
  'anonymous reader cannot see pages in hidden content'
);

select throws_ok(
  $$insert into public.series (slug, title) values ('not-allowed', 'not allowed')$$,
  '42501',
  null,
  'anonymous reader cannot create series'
);

select * from finish();
rollback;
