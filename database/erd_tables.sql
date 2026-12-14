-- Apply after schema.sql, client_onboarding.sql, admin_dashboard.sql and admin_operations.sql.
begin;

create table public.clients (
  user_id uuid primary key references auth.users(id) on delete cascade,
  first_name text check (char_length(first_name) between 1 and 80),
  last_name text check (char_length(last_name) between 1 and 80),
  phone_number text,
  registered_at timestamptz not null default now()
);

-- Supabase Auth owns email addresses, passwords, verification codes and roles.
create function fitness_private.register_confirmed_client()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null
    and not new.is_anonymous
    and coalesce(new.raw_app_meta_data ->> 'app_role', 'client') = 'client'
  then
    insert into public.clients (user_id, first_name, last_name, registered_at)
    values (new.id,
      nullif(left(btrim(new.raw_user_meta_data ->> 'first_name'), 80), ''),
      nullif(left(btrim(new.raw_user_meta_data ->> 'last_name'), 80), ''),
      new.email_confirmed_at)
    on conflict (user_id) do nothing;
  end if;
  return null;
end;
$$;
revoke all on function fitness_private.register_confirmed_client() from public, anon, authenticated;
create trigger register_confirmed_client
after insert or update of email_confirmed_at, raw_app_meta_data on auth.users
for each row execute function fitness_private.register_confirmed_client();

-- Also cover existing confirmed clients and preserve completed profile rows on an upgrade.
insert into public.clients (user_id, first_name, last_name, registered_at)
select u.id, nullif(left(btrim(u.raw_user_meta_data ->> 'first_name'), 80), ''),
  nullif(left(btrim(u.raw_user_meta_data ->> 'last_name'), 80), ''),
  coalesce(u.email_confirmed_at, u.created_at, now())
from auth.users u
where (u.email_confirmed_at is not null and not u.is_anonymous
       and coalesce(u.raw_app_meta_data ->> 'app_role', 'client') = 'client')
   or exists (select 1 from public.client_profiles p where p.owner_id = u.id)
on conflict (user_id) do nothing;

alter table public.client_profiles add constraint client_profile_registered_client
  foreign key (owner_id) references public.clients(user_id) on delete cascade;

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(user_id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  goal_type text not null check (goal_type in ('fitness', 'nutrition', 'habit')),
  created_at timestamptz not null default now(),
  due_on date,
  completed_at timestamptz,
  from_onboarding boolean not null default false
);
create index goals_client on public.goals(client_id, created_at desc);
create unique index goals_one_onboarding_goal on public.goals(client_id) where from_onboarding;

create table public.measurements (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(user_id) on delete cascade,
  measured_at timestamptz not null default now(),
  height_cm numeric not null check (height_cm between 50 and 275),
  weight_kg numeric not null check (weight_kg between 10 and 650),
  bmi numeric generated always as (round(weight_kg / ((height_cm / 100) ^ 2), 1)) stored,
  from_onboarding boolean not null default false
);
create index measurements_client on public.measurements(client_id, measured_at desc);
create unique index measurements_one_onboarding_entry on public.measurements(client_id) where from_onboarding;

-- Preserve the existing profile response while creating independent history records.
create function fitness_private.record_onboarding()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.goals (client_id, title, goal_type, created_at, from_onboarding)
  values (new.owner_id, new.primary_goal,
    case new.primary_goal
      when 'Eat more balanced meals' then 'nutrition'
      when 'Build a routine' then 'habit'
      else 'fitness'
    end, new.completed_at, true);

  insert into public.measurements (client_id, measured_at, height_cm, weight_kg, from_onboarding)
  values (new.owner_id, new.completed_at, new.height_cm, new.weight_kg, true);
  return null;
end;
$$;
revoke all on function fitness_private.record_onboarding() from public, anon, authenticated;
create trigger record_onboarding after insert on public.client_profiles
for each row execute function fitness_private.record_onboarding();

insert into public.goals (client_id, title, goal_type, created_at, from_onboarding)
select owner_id, primary_goal,
  case primary_goal when 'Eat more balanced meals' then 'nutrition'
    when 'Build a routine' then 'habit' else 'fitness' end,
  completed_at, true
from public.client_profiles;
insert into public.measurements (client_id, measured_at, height_cm, weight_kg, from_onboarding)
select owner_id, completed_at, height_cm, weight_kg, true
from public.client_profiles;

create table public.instructor_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  speciality text,
  experience_years integer check (experience_years >= 0),
  phone_number text,
  managed_by uuid references auth.users(id) on delete set null
);
create index instructor_profiles_manager on public.instructor_profiles(managed_by);

create table public.instructor_availability (
  id uuid primary key default gen_random_uuid(),
  instructor_id uuid not null references public.instructor_profiles(user_id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  unique (instructor_id, starts_at)
);
alter table public.sessions
  add column ends_at timestamptz check (ends_at > starts_at),
  add column appointment_type text,
  add column appointment_place text,
  add column status text not null default 'booked' check (status in ('booked', 'completed', 'cancelled')),
  add column availability_id uuid references public.instructor_availability(id) on delete set null;
create unique index sessions_active_availability on public.sessions(availability_id)
  where availability_id is not null and status <> 'cancelled';
create index sessions_availability on public.sessions(availability_id);

alter table public.plans
  add column duration_days integer check (duration_days > 0),
  add column created_at timestamptz not null default now(),
  add constraint plans_id_kind unique (id, kind);
create index plans_by_client on public.plans(client_id);
create index plans_by_author on public.plans(author_id);

create table public.workout_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null,
  plan_kind text generated always as ('workout'::text) stored,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  position integer not null check (position > 0),
  workout_type text,
  duration_minutes integer check (duration_minutes > 0),
  instructions text,
  foreign key (plan_id, plan_kind) references public.plans(id, kind) on delete cascade,
  unique (plan_id, position)
);
create table public.nutrition_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null,
  plan_kind text generated always as ('diet'::text) stored,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  position integer not null check (position > 0),
  meal_type text,
  instructions text,
  foreign key (plan_id, plan_kind) references public.plans(id, kind) on delete cascade,
  unique (plan_id, position)
);

alter table public.payments
  add column appointment_id uuid references public.sessions(id) on delete set null,
  add column payment_status text not null default 'pending'
    check (payment_status in ('pending', 'paid', 'failed', 'refunded')),
  add constraint payments_reviewer foreign key (approved_by) references auth.users(id) on delete set null;
create index payments_by_payer on public.payments(payer_id);
create index payments_by_appointment on public.payments(appointment_id);
create index payments_by_reviewer on public.payments(approved_by);
create index workout_items_plan_kind on public.workout_items(plan_id, plan_kind);
create index nutrition_items_plan_kind on public.nutrition_items(plan_id, plan_kind);

alter table public.clients enable row level security;
alter table public.goals enable row level security;
alter table public.measurements enable row level security;
alter table public.instructor_profiles enable row level security;
alter table public.instructor_availability enable row level security;
alter table public.workout_items enable row level security;
alter table public.nutrition_items enable row level security;

revoke all on public.clients, public.goals, public.measurements, public.instructor_profiles,
  public.instructor_availability, public.workout_items, public.nutrition_items
  from public, anon, authenticated;
grant select on public.clients, public.goals, public.measurements, public.instructor_profiles,
  public.instructor_availability, public.workout_items, public.nutrition_items to authenticated;

create policy read_own_client on public.clients for select to authenticated
  using (user_id = (select auth.uid()));
create policy read_own_goals on public.goals for select to authenticated
  using (client_id = (select auth.uid()));
create policy read_own_measurements on public.measurements for select to authenticated
  using (client_id = (select auth.uid()));
create policy read_own_instructor_profile on public.instructor_profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy read_own_availability on public.instructor_availability for select to authenticated
  using (instructor_id = (select auth.uid()));
-- The plans policy also applies to the lookup inside each policy.
create policy read_workout_items_of_visible_plan on public.workout_items for select to authenticated
  using (exists (select 1 from public.plans p where p.id = plan_id));
create policy read_nutrition_items_of_visible_plan on public.nutrition_items for select to authenticated
  using (exists (select 1 from public.plans p where p.id = plan_id));

commit;
