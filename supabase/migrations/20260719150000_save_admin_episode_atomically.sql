create or replace function public.save_admin_episode(
  p_id uuid,
  p_series_id uuid,
  p_slug text,
  p_title text,
  p_description text,
  p_cover_image_path text,
  p_episode_number integer,
  p_display_order integer,
  p_status public.content_status,
  p_pages jsonb
)
returns setof public.episodes
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved public.episodes;
begin
  if public.has_admin_permission('manage_content') is not true then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  if jsonb_typeof(p_pages) <> 'array' or jsonb_array_length(p_pages) = 0 then
    raise exception 'at least one comic page is required' using errcode = '22023';
  end if;

  insert into public.episodes (
    id,
    series_id,
    slug,
    title,
    description,
    cover_image_path,
    episode_number,
    display_order,
    status,
    published_at
  )
  values (
    p_id,
    p_series_id,
    trim(p_slug),
    trim(p_title),
    nullif(trim(p_description), ''),
    p_cover_image_path,
    p_episode_number,
    p_display_order,
    p_status,
    case when p_status = 'published' then timezone('utc', now()) else null end
  )
  on conflict (id) do update
  set
    series_id = excluded.series_id,
    slug = excluded.slug,
    title = excluded.title,
    description = excluded.description,
    cover_image_path = excluded.cover_image_path,
    episode_number = excluded.episode_number,
    display_order = excluded.display_order,
    status = excluded.status,
    published_at = case
      when excluded.status = 'published'
        then coalesce(public.episodes.published_at, excluded.published_at)
      else null
    end
  returning * into saved;

  delete from public.episode_pages
  where episode_id = saved.id;

  insert into public.episode_pages (
    id,
    episode_id,
    image_path,
    alt_text,
    page_number
  )
  select
    page.id,
    saved.id,
    trim(page.image_path),
    nullif(trim(page.alt_text), ''),
    page.page_number
  from jsonb_to_recordset(p_pages) as page(
    id uuid,
    image_path text,
    alt_text text,
    page_number integer
  )
  order by page.page_number;

  return next saved;
end;
$$;

revoke all on function public.save_admin_episode(
  uuid,
  uuid,
  text,
  text,
  text,
  text,
  integer,
  integer,
  public.content_status,
  jsonb
) from public;

grant execute on function public.save_admin_episode(
  uuid,
  uuid,
  text,
  text,
  text,
  text,
  integer,
  integer,
  public.content_status,
  jsonb
) to authenticated;
