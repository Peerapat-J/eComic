create type public.admin_role as enum (
  'super_admin',
  'content_admin',
  'certificate_reviewer',
  'report_viewer'
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.admin_role,
  display_name text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null check (action in ('insert', 'update', 'delete')),
  entity_type text not null,
  entity_id uuid not null,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index audit_logs_actor_created_at_idx
  on public.audit_logs (actor_id, created_at desc);

create index audit_logs_entity_created_at_idx
  on public.audit_logs (entity_type, entity_id, created_at desc);

create trigger set_profiles_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.audit_logs enable row level security;

create function public.current_admin_role()
returns public.admin_role
language sql
stable
security definer
set search_path = public
as $$
  select profiles.role
  from public.profiles
  where profiles.id = auth.uid()
$$;

create function public.has_admin_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case p_permission
    when 'manage_content' then public.current_admin_role() in ('super_admin', 'content_admin')
    when 'review_certificates' then public.current_admin_role() in ('super_admin', 'certificate_reviewer')
    when 'view_reports' then public.current_admin_role() in ('super_admin', 'report_viewer')
    when 'manage_admins' then public.current_admin_role() = 'super_admin'
    when 'view_audit_log' then public.current_admin_role() = 'super_admin'
    else false
  end
$$;

revoke execute on function public.current_admin_role() from public;
revoke execute on function public.has_admin_permission(text) from public;
grant execute on function public.current_admin_role() to authenticated;
grant execute on function public.has_admin_permission(text) to authenticated;

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do nothing;
  return new;
end;
$$;

insert into public.profiles (id, display_name)
select id, raw_user_meta_data ->> 'full_name'
from auth.users
on conflict (id) do nothing;

create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

create policy "Users can read their own profile"
on public.profiles
for select
to authenticated
using (id = auth.uid());

create policy "Super admins can read all profiles"
on public.profiles
for select
to authenticated
using (public.has_admin_permission('manage_admins'));

create policy "Super admins can change profiles"
on public.profiles
for update
to authenticated
using (public.has_admin_permission('manage_admins'))
with check (public.has_admin_permission('manage_admins'));

create policy "Super admins can read audit logs"
on public.audit_logs
for select
to authenticated
using (public.has_admin_permission('view_audit_log'));

create policy "Content admins can manage series"
on public.series
for all
to authenticated
using (public.has_admin_permission('manage_content'))
with check (public.has_admin_permission('manage_content'));

create policy "Content admins can manage episodes"
on public.episodes
for all
to authenticated
using (public.has_admin_permission('manage_content'))
with check (public.has_admin_permission('manage_content'));

create policy "Content admins can manage episode pages"
on public.episode_pages
for all
to authenticated
using (public.has_admin_permission('manage_content'))
with check (public.has_admin_permission('manage_content'));

create policy "Report viewers can read reader sessions"
on public.reader_sessions
for select
to authenticated
using (public.has_admin_permission('view_reports'));

create policy "Report viewers can read reading events"
on public.reading_events
for select
to authenticated
using (public.has_admin_permission('view_reports'));

create function public.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  row_id uuid;
begin
  if auth.uid() is null then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    row_id := old.id;
  else
    row_id := new.id;
  end if;
  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    before_data,
    after_data
  )
  values (
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    row_id,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger audit_series_changes
after insert or update or delete on public.series
for each row execute function public.write_audit_log();

create trigger audit_episode_changes
after insert or update or delete on public.episodes
for each row execute function public.write_audit_log();

create trigger audit_episode_page_changes
after insert or update or delete on public.episode_pages
for each row execute function public.write_audit_log();

create trigger audit_profile_changes
after update on public.profiles
for each row execute function public.write_audit_log();
