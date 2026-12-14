-- Apply after client_account.sql. All commands execute in one database transaction.
begin;
alter table public.tracking_entries add column calories integer check(calories between 0 and 20000),
 add column minutes integer check(minutes between 1 and 1440), add column notes text;
alter table public.goals add column target integer check(target > 0), add column progress integer not null default 0 check(progress >= 0);
alter table public.sessions drop constraint sessions_status_check,
 add check(status in ('requested','booked','proposed','denied','cancelled','completed')),
 drop constraint sessions_coach_id_starts_at_key, drop constraint sessions_client_id_starts_at_key,
 add column rating integer check(rating between 1 and 5), add column review text;
drop index public.sessions_active_availability;
create unique index sessions_active_availability on public.sessions(availability_id) where status in ('requested','booked','proposed');
create unique index active_instructor_start on public.sessions(coach_id,starts_at) where status in ('requested','booked','proposed');
create unique index active_client_start on public.sessions(client_id,starts_at) where status in ('requested','booked','proposed');
alter table public.instructor_availability add column fee numeric(10,2) not null default 0 check(fee>=0);
alter table public.payments add column method text;
alter table public.plans add column listed boolean not null default false;
alter table public.workout_items add column video_url text check(video_url ~ '^https://');
create table public.dashboard_messages(id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users on delete cascade,
 title text not null, created_at timestamptz not null default now(), seen boolean not null default false);
alter table public.dashboard_messages enable row level security;
revoke all on public.dashboard_messages from public,anon,authenticated;
grant select,delete,update(seen) on public.dashboard_messages to authenticated;
create policy own_messages on public.dashboard_messages to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
create table public.app_settings(id boolean primary key default true check(id), motivation text not null);
insert into public.app_settings values(true,'');
alter table public.app_settings enable row level security;
revoke all on public.app_settings from public,anon,authenticated;
grant select on public.app_settings to authenticated;
create policy read_settings on public.app_settings for select to authenticated using(true);

create function fitness_private.workflow_directory(actor uuid, role_name text, action text, p jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if action='directory' then
 return coalesce((select jsonb_agg(jsonb_build_object('id',i.user_id,'title',i.display_name,'speciality',i.speciality,'plans',
 (select coalesce(jsonb_agg(jsonb_build_object('id',pl.id,'title',pl.title,'kind',pl.kind,
 'workout_items',(select coalesce(jsonb_agg(jsonb_build_object('title',it.title,'position',it.position,'instructions',it.instructions,'video_url',it.video_url)),'[]') from public.workout_items it where it.plan_id=pl.id),
 'nutrition_items',(select coalesce(jsonb_agg(jsonb_build_object('title',it.title,'position',it.position,'instructions',it.instructions)),'[]') from public.nutrition_items it where it.plan_id=pl.id))),'[]')
 from public.plans pl where pl.author_id=i.user_id and pl.listed),'slots',
 (select coalesce(jsonb_agg(to_jsonb(a) order by a.starts_at),'[]') from public.instructor_availability a where a.instructor_id=i.user_id and a.starts_at>now()
 and not exists(select from public.sessions s where s.availability_id=a.id and s.status in ('requested','booked','proposed'))))) from public.instructor_profiles i),'[]');
 else raise exception 'Action unavailable'; end if;
 return jsonb_build_object('ok',true);
end; $$;
revoke all on function fitness_private.workflow_directory(uuid,text,text,jsonb) from public,anon,authenticated;

create function fitness_private.workflow_progress(actor uuid, role_name text, action text, p jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 ident uuid := nullif(p->>'id','')::uuid;
 label text := nullif(trim(p->>'title'),'');
begin
 if role_name='client' and action='goal' then
 if label is null or coalesce((p->>'target')::integer,0)<1 then raise exception 'Enter a title and positive target'; end if;
 if ident is null then insert into public.goals(client_id,title,goal_type,starts_on,due_on,target) values(actor,label,p->>'kind',current_date,(p->>'due')::date,(p->>'target')::integer);
 else update public.goals set title=label,goal_type=p->>'kind',due_on=(p->>'due')::date,target=(p->>'target')::integer,
 progress=(p->>'progress')::integer,completed_at=case when (p->>'progress')::integer >= (p->>'target')::integer then coalesce(completed_at,now()) end where id=ident and client_id=actor; if not found then raise exception 'Goal unavailable'; end if; end if;
 elsif role_name='client' and action='removeGoal' then delete from public.goals where id=ident and client_id=actor; if not found then raise exception 'Goal unavailable'; end if;
 elsif role_name='client' and action='weight' then
 update public.client_profiles set weight_kg=(p->>'weight')::numeric where owner_id=actor;
 if not found then raise exception 'Complete profile setup first'; end if;
 insert into public.measurements(client_id,height_cm,weight_kg) select actor,height_cm,weight_kg from public.client_profiles where owner_id=actor;
 elsif role_name='client' and action='log' then
 if p->>'kind'='meal' and p->>'calories' is null or p->>'kind'='workout' and p->>'minutes' is null then raise exception 'Enter the amount'; end if;
 insert into public.tracking_entries(owner_id,kind,title,calories,minutes,notes) values(actor,p->>'kind',label,(p->>'calories')::integer,(p->>'minutes')::integer,left(p->>'notes',2000));
 else raise exception 'Action unavailable'; end if;
 return jsonb_build_object('ok',true);
end; $$;
revoke all on function fitness_private.workflow_progress(uuid,text,text,jsonb) from public,anon,authenticated;

create function fitness_private.workflow_availability(actor uuid, role_name text, action text, p jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 ident uuid := nullif(p->>'id','')::uuid;
 slot public.instructor_availability;
 label text := nullif(trim(p->>'title'),'');
begin
 if role_name in ('fitness_coach','nutritionist') and action='professional' then
 insert into public.instructor_profiles(user_id,display_name,speciality) values(actor,label,left(p->>'speciality',500))
 on conflict(user_id) do update set display_name=excluded.display_name,speciality=excluded.speciality;
 elsif role_name in ('fitness_coach','nutritionist') and action='slot' then
 perform 1 from public.instructor_profiles where user_id=actor for update;
 if not found then raise exception 'Save your instructor profile first'; end if;
 if (p->>'start')::timestamptz <= now() or exists(select from public.instructor_availability where instructor_id=actor and starts_at<(p->>'end')::timestamptz and ends_at>(p->>'start')::timestamptz) then raise exception 'Choose a future, non-overlapping slot'; end if;
 insert into public.instructor_availability(instructor_id,starts_at,ends_at,fee) values(actor,(p->>'start')::timestamptz,(p->>'end')::timestamptz,(p->>'fee')::numeric);
 elsif role_name in ('fitness_coach','nutritionist') and action='withdraw' then
 select * into strict slot from public.instructor_availability where id=ident and instructor_id=actor for update;
 if exists(select from public.sessions where availability_id=ident and status in ('requested','proposed','booked')) then raise exception 'This slot has an appointment'; end if;
 delete from public.instructor_availability where id=ident;
 else raise exception 'Action unavailable'; end if;
 return jsonb_build_object('ok',true);
end; $$;
revoke all on function fitness_private.workflow_availability(uuid,text,text,jsonb) from public,anon,authenticated;

create function fitness_private.workflow_plans(actor uuid, role_name text, action text, p jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 ident uuid := nullif(p->>'id','')::uuid;
 plan_row public.plans;
 item jsonb;
 item_position integer := 0;
 recipient uuid;
 label text := nullif(trim(p->>'title'),'');
begin
 if (role_name in ('fitness_coach','nutritionist') and action='plan') or (role_name='client' and action='adopt') then
 if action='adopt' then recipient:=actor; ident:=null;
 else
 select c.user_id into strict recipient from public.clients c join auth.users u on u.id=c.user_id where lower(u.email)=lower(trim(p->>'email')); end if;
 if label is null or coalesce(jsonb_array_length(p->'items'),0) < 1 then raise exception 'Enter a plan title and at least one item'; end if;
 if ident is null then insert into public.plans(author_id,client_id,kind,title) values(actor,recipient,case when role_name='nutritionist' or (action='adopt' and p->>'kind'='diet') then 'diet' else 'workout' end,label) returning * into plan_row;
 else update public.plans set title=label,client_id=recipient where id=ident and author_id=actor returning * into strict plan_row;
 delete from public.workout_items where plan_id=ident; delete from public.nutrition_items where plan_id=ident; end if;
 update public.plans set listed=action='plan' and coalesce((p->>'listed')::boolean,false) where id=plan_row.id;
 for item in select value from jsonb_array_elements(p->'items') loop
 item_position:=item_position+1;
 if plan_row.kind='diet' then insert into public.nutrition_items(plan_id,position,title,instructions) values(plan_row.id,item_position,item->>'title',item->>'instructions');
 else insert into public.workout_items(plan_id,position,title,instructions,video_url) values(plan_row.id,item_position,item->>'title',item->>'instructions',nullif(item->>'video_url','')); end if;
 end loop;
 insert into public.dashboard_messages(owner_id,title) values(recipient,'Plan assigned: '||label);
 else raise exception 'Action unavailable'; end if;
 return jsonb_build_object('ok',true);
end; $$;
revoke all on function fitness_private.workflow_plans(uuid,text,text,jsonb) from public,anon,authenticated;

create function fitness_private.workflow_checkout(actor uuid, role_name text, action text, p jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 ident uuid := nullif(p->>'id','')::uuid;
 slot public.instructor_availability;
 session_row public.sessions;
 label text := nullif(trim(p->>'title'),'');
begin
 if role_name='client' and action='book' then
 perform 1 from public.clients where user_id=actor for update;
 select * into strict slot from public.instructor_availability where id=ident and starts_at>now() for update;
 if exists(select from public.sessions where coach_id=slot.instructor_id and status in ('requested','proposed','booked') and starts_at<slot.ends_at and coalesce(ends_at,starts_at+interval '1 minute')>slot.starts_at) then raise exception 'This instructor is already booked'; end if;
 if p->>'method' is null or p->>'method' not in ('Demo card','Demo wallet') then raise exception 'Choose a simulated payment method'; end if;
 if exists(select from public.sessions where client_id=actor and status in ('requested','booked','proposed') and starts_at<slot.ends_at and coalesce(ends_at,starts_at+interval '1 minute')>slot.starts_at) then raise exception 'You already have an appointment at this time'; end if;
 if p->>'decision'='decline' and slot.fee>0 then
 insert into public.payments(payer_id,reference,amount,currency,payment_status,method) values(actor,gen_random_uuid()::text,slot.fee,'EGP','failed',p->>'method');
 return jsonb_build_object('paid',false); end if;
 insert into public.sessions(client_id,coach_id,title,starts_at,ends_at,availability_id,status) values(actor,slot.instructor_id,coalesce(label,'Coaching session'),slot.starts_at,slot.ends_at,slot.id,'requested') returning * into session_row;
 if slot.fee>0 then insert into public.payments(payer_id,reference,amount,currency,appointment_id,payment_status,method)
 values(actor,session_row.id::text,slot.fee,'EGP',session_row.id,'paid',p->>'method'); end if;
 insert into public.dashboard_messages(owner_id,title) values(slot.instructor_id,'New appointment request: '||session_row.title);
 else raise exception 'Action unavailable'; end if;
 return jsonb_build_object('ok',true);
end; $$;
revoke all on function fitness_private.workflow_checkout(uuid,text,text,jsonb) from public,anon,authenticated;

create function fitness_private.workflow_appointments(actor uuid, role_name text, action text, p jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 ident uuid := nullif(p->>'id','')::uuid;
 slot public.instructor_availability;
 session_row public.sessions;
begin
 if action in ('accept','deny','propose','cancel','review','reschedule') then
 select * into strict session_row from public.sessions where id=ident and actor in (client_id,coach_id) for update;
 perform 1 from public.clients where user_id=session_row.client_id for update;
 if action='reschedule' and actor=session_row.client_id and session_row.status='booked' and session_row.starts_at>now() then
 update public.sessions set status='requested' where id=ident;
 elsif action='review' and actor=session_row.client_id and session_row.status in ('booked','completed') and coalesce(session_row.ends_at,session_row.starts_at)<=now() then
 update public.sessions set rating=(p->>'rating')::integer,review=left(p->>'review',1000),status='completed' where id=ident;
 elsif action='cancel' and session_row.status in ('requested','proposed','booked') and session_row.starts_at>now() then update public.sessions set status='cancelled' where id=ident;
 elsif action in ('accept','deny') and session_row.starts_at>now() and ((actor=session_row.coach_id and session_row.status='requested') or (actor=session_row.client_id and session_row.status='proposed')) then
 update public.sessions set status=case when action='accept' then 'booked' else 'denied' end where id=ident;
 elsif action='propose' and actor=session_row.coach_id and session_row.status in ('requested','booked','proposed') then
 select * into strict slot from public.instructor_availability where id=(p->>'slot')::uuid and instructor_id=actor and starts_at>now() for update;
 if exists(select from public.sessions where id<>ident and coach_id=actor and status in ('requested','proposed','booked') and starts_at<slot.ends_at and coalesce(ends_at,starts_at+interval '1 minute')>slot.starts_at) then raise exception 'This time is already reserved'; end if;
 if exists(select from public.sessions where id<>ident and client_id=session_row.client_id and status in ('requested','booked','proposed') and starts_at<slot.ends_at and coalesce(ends_at,starts_at+interval '1 minute')>slot.starts_at) then raise exception 'Client already has an appointment then'; end if;
 update public.sessions set availability_id=slot.id,starts_at=slot.starts_at,ends_at=slot.ends_at,status='proposed' where id=ident;
 else raise exception 'This appointment action is unavailable'; end if;
 if action in ('cancel','deny') then update public.payments set payment_status='refunded' where appointment_id=ident and payment_status='paid'; end if;
 insert into public.dashboard_messages(owner_id,title) values(case when actor=session_row.client_id then session_row.coach_id else session_row.client_id end,session_row.title||' · '||action);
 else raise exception 'Action unavailable'; end if;
 return jsonb_build_object('ok',true);
end; $$;
revoke all on function fitness_private.workflow_appointments(uuid,text,text,jsonb) from public,anon,authenticated;

create function fitness_private.workflow_account(actor uuid, role_name text, action text, p jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 ident uuid := nullif(p->>'id','')::uuid;
 session_row public.sessions;
 label text := nullif(trim(p->>'title'),'');
begin
 if action='message' and label is not null then
 select * into strict session_row from public.sessions where id=ident and actor in (client_id,coach_id) and status in ('requested','proposed','booked','completed');
 insert into public.dashboard_messages(owner_id,title) values(case when actor=session_row.client_id then session_row.coach_id else session_row.client_id end,session_row.title||' · '||left(label,1500));
 elsif role_name='client' and action='deleteAccount' and p->>'confirmation'='DELETE' then delete from auth.users where id=actor;
 elsif role_name='admin' and action='settings' and label is not null then update public.app_settings set motivation=left(label,300);
 else raise exception 'Action unavailable'; end if;
 return jsonb_build_object('ok',true);
end; $$;
revoke all on function fitness_private.workflow_account(uuid,text,text,jsonb) from public,anon,authenticated;

create table fitness_private.command_receipts (
 actor_id uuid not null references auth.users on delete cascade,
 request_id text not null check(length(request_id) between 1 and 80),
 result jsonb not null,
 primary key(actor_id,request_id)
);
revoke all on fitness_private.command_receipts from public,anon,authenticated;

create function fitness_private.dashboard_command(action text, p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 role_name text;
 command_result jsonb;
 receipt_key text:=p->>'requestId';
begin
 select coalesce(raw_app_meta_data->>'app_role','client') into role_name from auth.users where id=actor and email_confirmed_at is not null;
 if role_name is null then raise exception 'Confirm your account first'; end if;
 if receipt_key is not null and action not in ('directory','deleteAccount') then
   perform pg_advisory_xact_lock(hashtextextended(actor::text||receipt_key,0));
   select r.result into command_result from fitness_private.command_receipts r
   where r.actor_id=actor and r.request_id=receipt_key;
   if found then return command_result; end if;
 end if;
 if role_name='coach' then role_name:='fitness_coach'; end if;
 case
  when action in ('directory') then
    command_result:=fitness_private.workflow_directory(actor,role_name,action,p);
  when action in ('goal', 'removeGoal', 'weight', 'log') then
    command_result:=fitness_private.workflow_progress(actor,role_name,action,p);
  when action in ('professional', 'slot', 'withdraw') then
    command_result:=fitness_private.workflow_availability(actor,role_name,action,p);
  when action in ('plan', 'adopt') then
    command_result:=fitness_private.workflow_plans(actor,role_name,action,p);
  when action in ('book') then
    command_result:=fitness_private.workflow_checkout(actor,role_name,action,p);
  when action in ('accept', 'deny', 'propose', 'cancel', 'review', 'reschedule') then
    command_result:=fitness_private.workflow_appointments(actor,role_name,action,p);
  when action in ('message', 'deleteAccount', 'settings') then
    command_result:=fitness_private.workflow_account(actor,role_name,action,p);
  else raise exception 'Unknown action';
 end case;
 if receipt_key is not null and action not in ('directory','deleteAccount') then
 insert into fitness_private.command_receipts values(actor,receipt_key,command_result); end if;
 return command_result;
end; $$;
revoke all on function fitness_private.dashboard_command(text,jsonb) from public,anon;
grant execute on function fitness_private.dashboard_command(text,jsonb) to authenticated;
create function public.dashboard_command(action text,p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select fitness_private.dashboard_command(action,p) $$;
revoke all on function public.dashboard_command(text,jsonb) from public,anon;
grant execute on function public.dashboard_command(text,jsonb) to authenticated;
create policy own_payment_history on public.payments for select to authenticated using(payer_id=auth.uid());
grant select on public.payments to authenticated;
create index dashboard_messages_owner_created on public.dashboard_messages(owner_id,created_at desc);
alter policy own_messages on public.dashboard_messages using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
alter policy own_payment_history on public.payments using(payer_id=(select auth.uid()));
commit;




