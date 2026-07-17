create type public.content_status as enum ('draft', 'published');

create table public.series (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title text not null check (char_length(trim(title)) > 0),
  description text,
  cover_image_path text check (cover_image_path is null or cover_image_path ~ '^https?://'),
  display_order integer not null default 0 check (display_order >= 0),
  status public.content_status not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  check ((status = 'published' and published_at is not null) or status = 'draft')
);

create table public.episodes (
  id uuid primary key default gen_random_uuid(),
  series_id uuid not null references public.series (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title text not null check (char_length(trim(title)) > 0),
  description text,
  cover_image_path text check (cover_image_path is null or cover_image_path ~ '^https?://'),
  episode_number integer not null check (episode_number > 0),
  display_order integer not null default 0 check (display_order >= 0),
  status public.content_status not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (series_id, slug),
  unique (series_id, episode_number),
  check ((status = 'published' and published_at is not null) or status = 'draft')
);

create table public.episode_pages (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes (id) on delete cascade,
  image_path text not null check (char_length(trim(image_path)) > 0),
  alt_text text,
  page_number integer not null check (page_number > 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (episode_id, page_number)
);

create index episodes_public_read_order_idx
  on public.episodes (series_id, display_order, episode_number)
  where status = 'published';

create index episode_pages_read_order_idx
  on public.episode_pages (episode_id, page_number);

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create trigger set_series_updated_at
before update on public.series
for each row execute function public.set_updated_at();

create trigger set_episodes_updated_at
before update on public.episodes
for each row execute function public.set_updated_at();

create trigger set_episode_pages_updated_at
before update on public.episode_pages
for each row execute function public.set_updated_at();

alter table public.series enable row level security;
alter table public.episodes enable row level security;
alter table public.episode_pages enable row level security;

create policy "Public can read published series"
on public.series
for select
to anon, authenticated
using (status = 'published');

create policy "Public can read episodes in published series"
on public.episodes
for select
to anon, authenticated
using (
  status = 'published'
  and exists (
    select 1
    from public.series
    where series.id = episodes.series_id
      and series.status = 'published'
  )
);

create policy "Public can read pages in published episodes"
on public.episode_pages
for select
to anon, authenticated
using (
  exists (
    select 1
    from public.episodes
    join public.series on series.id = episodes.series_id
    where episodes.id = episode_pages.episode_id
      and episodes.status = 'published'
      and series.status = 'published'
  )
);
