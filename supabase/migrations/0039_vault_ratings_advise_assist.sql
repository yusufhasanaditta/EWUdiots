-- v2.43: Study Library peer ratings and Advising Assist access.
-- 1. Peer ratings: 1–5 stars, one per student per file; nobody rates their own upload. The "verified" count is ratings
--    from students whose ID card an admin has checked (app_metadata.card_verified), shown next to the plain average.
create table if not exists public.resource_ratings (
  resource_id uuid not null references public.resources (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  verified boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (resource_id, user_id)
);
alter table public.resource_ratings enable row level security;
drop policy if exists "read ratings" on public.resource_ratings;
create policy "read ratings" on public.resource_ratings for select to authenticated using (true);
drop policy if exists "rate others" on public.resource_ratings;
create policy "rate others" on public.resource_ratings for insert to authenticated
  with check (user_id = auth.uid() and not exists (select 1 from public.resources r where r.id = resource_id and r.user_id = auth.uid()));
drop policy if exists "change own rating" on public.resource_ratings;
create policy "change own rating" on public.resource_ratings for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "remove own rating" on public.resource_ratings;
create policy "remove own rating" on public.resource_ratings for delete to authenticated using (user_id = auth.uid());
revoke all on public.resource_ratings from anon;
grant select, insert, update, delete on public.resource_ratings to authenticated;

-- The rater can't claim "verified": it comes from their own account.
create or replace function public.stamp_rating_verified() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.user_id := auth.uid();
  new.verified := coalesce((select (raw_app_meta_data ->> 'card_verified')::boolean from auth.users where id = auth.uid()), false);
  return new;
end $$;
revoke execute on function public.stamp_rating_verified() from public, anon;
drop trigger if exists stamp_rating_verified on public.resource_ratings;
create trigger stamp_rating_verified before insert or update on public.resource_ratings for each row execute function public.stamp_rating_verified();

drop view if exists public.resources_ranked;
create view public.resources_ranked with (security_invoker = true) as
  select r.id, r.course, r.type, r.title, r.file_path, r.size_bytes, r.created_at, (r.user_id = auth.uid()) as mine,
         r.faculty, r.section, r.semester, r.topic, r.description, r.link, r.source, r.uploader_name, r.uploader_role, r.ext_id, r.visibility, r.verified,
         (select count(*) from public.resource_votes v where v.resource_id = r.id) as votes,
         (select round(avg(x.stars)::numeric, 2) from public.resource_ratings x where x.resource_id = r.id) as rating,
         (select count(*) from public.resource_ratings x where x.resource_id = r.id) as ratings,
         (select count(*) from public.resource_ratings x where x.resource_id = r.id and x.verified) as verified_ratings,
         (select x.stars from public.resource_ratings x where x.resource_id = r.id and x.user_id = auth.uid()) as my_rating
  from public.resources r where r.status = 'published';
grant select on public.resources_ranked to anon, authenticated;

-- 2. Advising Assist: who may use it. The on/off switch and the portal request live in site_settings key 'autoadvise'
--    (admins with features.edit write it, everyone reads it). Users with users.manage grant or take back access.
create table if not exists public.auto_advise_access (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '' check (length(email) <= 200),
  granted_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.auto_advise_access enable row level security;
drop policy if exists "see own or manage" on public.auto_advise_access;
create policy "see own or manage" on public.auto_advise_access for select to authenticated
  using (user_id = auth.uid() or public.is_admin() or public.can('users.manage'));
drop policy if exists "managers grant" on public.auto_advise_access;
create policy "managers grant" on public.auto_advise_access for insert to authenticated with check (public.is_admin() or public.can('users.manage'));
drop policy if exists "managers revoke" on public.auto_advise_access;
create policy "managers revoke" on public.auto_advise_access for delete to authenticated using (public.is_admin() or public.can('users.manage'));
revoke all on public.auto_advise_access from anon;
grant select, insert, delete on public.auto_advise_access to authenticated;

drop policy if exists "write settings" on public.site_settings;
create policy "write settings" on public.site_settings for all to authenticated
  using (case when key in ('features', 'maintenance', 'autoadvise') then public.can('features.edit') else public.can('site.edit') end)
  with check (case when key in ('features', 'maintenance', 'autoadvise') then public.can('features.edit') else public.can('site.edit') end);
-- The request may only go to a portal /api/ path that adds (the app checks this again before sending).
alter table public.site_settings drop constraint if exists autoadvise_safe;
alter table public.site_settings add constraint autoadvise_safe check (key <> 'autoadvise' or (
  jsonb_typeof(value) = 'object'
  and (value -> 'path' is null or ((value ->> 'path') ~ '^/api/[A-Za-z]+/[A-Za-z]+(/(\{[A-Za-z]+\}|[A-Za-z0-9]+))*$' and (value ->> 'path') !~* 'drop|delete|remove|withdraw'))
  and (value -> 'body' is null or jsonb_typeof(value -> 'body') = 'object')));
insert into public.site_settings (key, value) values ('autoadvise', '{"on": false}'::jsonb) on conflict (key) do nothing;
