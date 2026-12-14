begin;

alter table public.client_profiles
  add column if not exists session_reminders boolean not null default true;

grant update (display_name, primary_goal, height_cm, weight_kg, app_focus, session_reminders)
  on public.client_profiles to authenticated;

create policy update_own_client_profile on public.client_profiles for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and coalesce((select auth.jwt()) -> 'app_metadata' ->> 'app_role', 'client') = 'client'
    and coalesce((select auth.jwt()) ->> 'is_anonymous', 'false') = 'false'
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-photos', 'profile-photos', false, 2097152, array['image/jpeg','image/png','image/webp']);

create policy manage_own_profile_photo on storage.objects for all to authenticated
  using (bucket_id = 'profile-photos' and name = (select auth.uid())::text || '/avatar')
  with check (bucket_id = 'profile-photos' and name = (select auth.uid())::text || '/avatar');

commit;
