-- Run once on a fresh Supabase database.
begin;

create table public.tracking_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('workout', 'meal')),
  title text not null check (char_length(trim(title)) between 1 and 120),
  created_at timestamptz not null default now()
);
create index tracking_by_owner on public.tracking_entries(owner_id, created_at desc);
alter table public.tracking_entries enable row level security;
revoke all on public.tracking_entries from public, anon, authenticated;
grant select on public.tracking_entries to authenticated;
grant insert (owner_id, kind, title) on public.tracking_entries to authenticated;
create policy read_own_entries on public.tracking_entries for select to authenticated
  using (owner_id = (select auth.uid()));
create policy record_own_entries on public.tracking_entries for insert to authenticated
  with check (owner_id = (select auth.uid()));

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references auth.users on delete cascade,
  client_id uuid not null references auth.users on delete cascade,
  title text not null,
  starts_at timestamptz not null,
  check (coach_id <> client_id),
  unique (coach_id, starts_at),
  unique (client_id, starts_at)
);
alter table public.sessions enable row level security;
revoke all on public.sessions from public, anon, authenticated;
grant select on public.sessions to authenticated;
create policy read_own_sessions on public.sessions for select to authenticated
  using ((select auth.uid()) in (client_id, coach_id));

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users on delete cascade,
  client_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('workout', 'diet')),
  title text not null
);
alter table public.plans enable row level security;
revoke all on public.plans from public, anon, authenticated;
grant select on public.plans to authenticated;
create policy read_assigned_plans on public.plans for select to authenticated
  using ((select auth.uid()) in (client_id, author_id));

commit;
