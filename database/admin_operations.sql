begin;
create table public.payments (
 id uuid primary key default gen_random_uuid(),
 payer_id uuid references auth.users on delete set null,
 reference text unique not null,
 amount numeric(14,2) not null check(amount > 0),
 currency text not null check(currency ~ '^[A-Z]{3}$'),
 created_at timestamptz not null default now(),
 approved_at timestamptz,
 approved_by uuid
);
create table public.admin_logs (
 id bigint generated always as identity primary key,
 created_at timestamptz not null default now(),
 event text not null,
 subject uuid not null
);
alter table public.payments enable row level security;
alter table public.admin_logs enable row level security;
revoke all on public.payments, public.admin_logs from public, anon, authenticated;
grant select,update,insert on public.payments to service_role;
grant select on public.admin_logs to service_role;

create function fitness_private.record_change() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
   insert into public.admin_logs(event,subject) values ('account deleted',old.id);
 elsif tg_table_name='payments' then
   insert into public.admin_logs(event,subject) values ('payment approved',new.id);
 elsif tg_op='INSERT' then
   insert into public.admin_logs(event,subject) values ('account created',new.id);
 else
   insert into public.admin_logs(event,subject) values ('account role changed',new.id);
 end if;
 return null;
end;
$$;
revoke all on function fitness_private.record_change() from public,anon,authenticated;
create trigger account_lifecycle after insert or delete on auth.users
for each row execute function fitness_private.record_change();
create trigger account_role after update on auth.users for each row
when ((old.raw_app_meta_data->>'app_role') is distinct from (new.raw_app_meta_data->>'app_role'))
execute function fitness_private.record_change();
create trigger payment_review after update on public.payments for each row
when (old.approved_at is null and new.approved_at is not null)
execute function fitness_private.record_change();
commit;
