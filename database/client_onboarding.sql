-- Apply once to a fresh or existing Supabase project. Profiles are created at
-- the end of onboarding, so an absent row means setup is still needed.
begin;
create table public.client_profiles (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(trim(display_name)) between 1 and 80),
  primary_goal text not null check (primary_goal in ('Build strength', 'Improve endurance', 'Eat more balanced meals', 'Build a routine')),
  height_cm numeric not null check (height_cm between 50 and 275),
  weight_kg numeric not null check (weight_kg between 10 and 650),
  bmi numeric generated always as (round(weight_kg / ((height_cm / 100) ^ 2), 1)) stored,
  app_focus text not null check (app_focus in ('Workouts', 'Nutrition', 'Both')),
  completed_at timestamptz not null default now()
);
alter table public.client_profiles enable row level security;
revoke all on public.client_profiles from public, anon, authenticated;
grant select on public.client_profiles to authenticated;
grant insert (owner_id, display_name, primary_goal, height_cm, weight_kg, app_focus)
  on public.client_profiles to authenticated;
create policy read_own_client_profile on public.client_profiles for select to authenticated
  using (owner_id = (select auth.uid()));
create policy complete_own_client_profile on public.client_profiles for insert to authenticated
  with check (owner_id = (select auth.uid())
    and coalesce((select auth.jwt()) -> 'app_metadata' ->> 'app_role', 'client') = 'client'
    and coalesce((select auth.jwt()) ->> 'is_anonymous', 'false') = 'false');
commit;
