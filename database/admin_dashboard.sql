-- Apply after schema.sql. Existing installations can run this file directly.
begin;
create schema if not exists fitness_private;
revoke all on schema fitness_private from public, anon, authenticated;
grant usage on schema fitness_private to authenticated;

create or replace function fitness_private.admin_overview()
returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from auth.users
    where id = (select auth.uid()) and raw_app_meta_data ->> 'app_role' = 'admin'
  ) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'clients', (select count(*) from auth.users where coalesce(raw_app_meta_data ->> 'app_role', 'client') = 'client'),
    'fitnessCoaches', (select count(*) from auth.users where raw_app_meta_data ->> 'app_role' in ('fitness_coach', 'coach')),
    'nutritionists', (select count(*) from auth.users where raw_app_meta_data ->> 'app_role' = 'nutritionist'),
    'upcomingSessions', (select count(*) from public.sessions where starts_at >= now()),
    'plans', (select count(*) from public.plans)
  );
end;
$$;
revoke all on function fitness_private.admin_overview() from public, anon, authenticated;
grant execute on function fitness_private.admin_overview() to authenticated;

create or replace function public.admin_overview()
returns jsonb language sql security invoker set search_path = ''
as $$ select fitness_private.admin_overview() $$;
revoke all on function public.admin_overview() from public, anon, authenticated;
grant execute on function public.admin_overview() to authenticated;
commit;
