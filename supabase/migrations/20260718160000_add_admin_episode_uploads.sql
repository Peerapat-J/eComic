alter table public.series drop constraint series_cover_image_path_check;
alter table public.episodes drop constraint episodes_cover_image_path_check;

alter table public.series
  add constraint series_cover_image_path_check
  check (cover_image_path is null or char_length(trim(cover_image_path)) > 0);

alter table public.episodes
  add constraint episodes_cover_image_path_check
  check (cover_image_path is null or char_length(trim(cover_image_path)) > 0);

insert into storage.buckets (id, name, public)
values ('comic-pages', 'comic-pages', true)
on conflict (id) do nothing;

create policy "Content admins can manage comic images"
on storage.objects
for all
to authenticated
using (
  bucket_id = 'comic-pages'
  and public.has_admin_permission('manage_content')
)
with check (
  bucket_id = 'comic-pages'
  and public.has_admin_permission('manage_content')
);
