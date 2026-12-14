alter table public.dashboard_messages
 add column session_id uuid references public.sessions(id) on delete set null,
 add column plan_id uuid references public.plans(id) on delete set null,
 add column event_type text not null default 'legacy',
 add constraint notification_one_target check(num_nonnulls(session_id,plan_id)<=1);
create index notification_session_fk on public.dashboard_messages(session_id);
create index notification_plan_fk on public.dashboard_messages(plan_id);
create index payment_report_dates on public.payments(created_at desc) where payment_status <> 'refunded';
create index log_dates on public.admin_logs(created_at desc,id desc);
create function fitness_private.active_instructor(uid uuid) returns text language sql stable security invoker set search_path='' as $$
 select case raw_app_meta_data->>'app_role' when 'coach' then 'fitness_coach' when 'fitness_coach' then 'fitness_coach' when 'nutritionist' then 'nutritionist' end
 from auth.users where id=uid and email_confirmed_at is not null and deleted_at is null and (banned_until is null or banned_until<=now())
$$;
revoke all on function fitness_private.active_instructor(uuid) from public,anon,authenticated;

create function fitness_private.dashboard_reads(actor uuid,role_name text,action text,p jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 first_day date;
 last_day date;
 skip_rows integer;
begin
 if action='myClients' and role_name in ('fitness_coach','nutritionist') then
 return (with linked as (
 select client_id from public.sessions where coach_id=actor and status in ('requested','proposed','booked','completed')
 union select client_id from public.plans where author_id=actor)
 select coalesce(jsonb_agg(jsonb_build_object('id',l.client_id,'display_name',coalesce(cp.display_name,nullif(concat_ws(' ',c.first_name,c.last_name),''),'Client')) order by cp.display_name,l.client_id),'[]')
 from linked l join public.clients c on c.user_id=l.client_id join auth.users u on u.id=l.client_id left join public.client_profiles cp on cp.owner_id=l.client_id
 where coalesce(u.raw_app_meta_data->>'app_role','client')='client' and u.deleted_at is null);
 end if;
 if role_name<>'admin' then raise exception 'Admin access required' using errcode='42501'; end if;
 first_day:=coalesce((p->>'from')::date,'-infinity'::date);
 last_day:=coalesce((p->>'to')::date,'infinity'::date);
 if first_day>last_day then raise exception 'Invalid date range'; end if;
 skip_rows:=greatest((p->>'offset')::integer,0);
 if action='paymentReport' then
 return (select coalesce(jsonb_agg(to_jsonb(r) order by r.day desc,r.currency,r.method,r.payment_status),'[]') from (
 select (created_at at time zone 'Africa/Cairo')::date as day,currency,method,payment_status,count(*) as transactions,sum(amount) as amount,
 coalesce(sum(amount) filter(where payment_status='paid'),0) as paid_amount
 from public.payments where payment_status<>'refunded'
 and created_at >= (first_day::timestamp at time zone 'Africa/Cairo') and created_at < ((last_day+1)::timestamp at time zone 'Africa/Cairo')
 group by 1,2,3,4) r);
 elsif action='auditLog' then
 return (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc,r.id desc),'[]') from (
 select id,event,subject,created_at from public.admin_logs
 where created_at >= (first_day::timestamp at time zone 'Africa/Cairo') and created_at < ((last_day+1)::timestamp at time zone 'Africa/Cairo')
 and (nullif(p->>'event','') is null or event=p->>'event')
 order by created_at desc,id desc limit 50 offset skip_rows) r);
 elsif action='accounts' then
 return (select coalesce(jsonb_agg(to_jsonb(r) order by r.email,r.id),'[]') from (
 select id,email,email_confirmed_at is not null as confirmed,coalesce(nullif(raw_app_meta_data->>'app_role','coach'),case when raw_app_meta_data->>'app_role'='coach' then 'fitness_coach' else 'client' end) as role
 from auth.users where deleted_at is null and not is_anonymous and strpos(lower(email),lower(coalesce(p->>'email','')))>0
 and (nullif(p->>'role','') is null or coalesce(fitness_private.active_instructor(id),raw_app_meta_data->>'app_role','client')=p->>'role')
 order by email,id limit 50 offset skip_rows) r);
 end if;
 raise exception 'Action unavailable';
end; $$;
revoke all on function fitness_private.dashboard_reads(uuid,text,text,jsonb) from public,anon,authenticated;
create or replace function fitness_private.workflow_directory(actor uuid, role_name text, action text, p jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if action='directory' then
 return coalesce((select jsonb_agg(jsonb_build_object('id',i.user_id,'role',fitness_private.active_instructor(i.user_id),'title',i.display_name,'speciality',i.speciality,'plans',
 (select coalesce(jsonb_agg(jsonb_build_object('id',pl.id,'title',pl.title,'kind',pl.kind,
 'workout_items',(select coalesce(jsonb_agg(jsonb_build_object('title',it.title,'position',it.position,'instructions',it.instructions,'video_url',it.video_url)),'[]') from public.workout_items it where it.plan_id=pl.id),
 'nutrition_items',(select coalesce(jsonb_agg(jsonb_build_object('title',it.title,'position',it.position,'instructions',it.instructions)),'[]') from public.nutrition_items it where it.plan_id=pl.id))),'[]')
 from public.plans pl where pl.author_id=i.user_id and pl.listed and pl.kind=case when fitness_private.active_instructor(i.user_id)='nutritionist' then 'diet' else 'workout' end),'slots',
 (select coalesce(jsonb_agg(to_jsonb(a) order by a.starts_at),'[]') from public.instructor_availability a where a.instructor_id=i.user_id and a.starts_at>now()
 and not exists(select from public.sessions s where s.coach_id=i.user_id and s.starts_at<a.ends_at and coalesce(s.ends_at,s.starts_at+interval '1 minute')>a.starts_at and s.status in ('requested','booked','proposed'))))) from public.instructor_profiles i where fitness_private.active_instructor(i.user_id) is not null),'[]');
 else raise exception 'Action unavailable'; end if;
 return jsonb_build_object('ok',true);
end; $$;
create or replace function fitness_private.workflow_plans(actor uuid, role_name text, action text, p jsonb)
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
 select c.user_id into strict recipient from public.clients c join auth.users u on u.id=c.user_id where (case when nullif(p->>'clientId','') is not null then c.user_id=(p->>'clientId')::uuid and
 (exists(select from public.sessions s where s.client_id=c.user_id and s.coach_id=actor and s.status in ('requested','booked','proposed','completed')) or exists(select from public.plans pl where pl.client_id=c.user_id and pl.author_id=actor))
 else lower(u.email)=lower(trim(p->>'email')) end) and coalesce(u.raw_app_meta_data->>'app_role','client')='client' and u.deleted_at is null and u.email_confirmed_at is not null; end if;
 if label is null or coalesce(jsonb_array_length(p->'items'),0) < 1 then raise exception 'Enter a plan title and at least one item'; end if;
 if ident is null then insert into public.plans(author_id,client_id,kind,title) values(actor,recipient,case when role_name='nutritionist' or (action='adopt' and p->>'kind'='diet') then 'diet' else 'workout' end,label) returning * into plan_row;
 else update public.plans set title=label,client_id=recipient where id=ident and author_id=actor and client_id=recipient and kind=case when role_name='nutritionist' then 'diet' else 'workout' end returning * into strict plan_row;
 delete from public.workout_items where plan_id=ident; delete from public.nutrition_items where plan_id=ident; end if;
 update public.plans set listed=action='plan' and coalesce((p->>'listed')::boolean,false) where id=plan_row.id;
 for item in select value from jsonb_array_elements(p->'items') loop
 item_position:=item_position+1;
 if plan_row.kind='diet' then insert into public.nutrition_items(plan_id,position,title,instructions) values(plan_row.id,item_position,item->>'title',item->>'instructions');
 else insert into public.workout_items(plan_id,position,title,instructions,video_url) values(plan_row.id,item_position,item->>'title',item->>'instructions',nullif(item->>'video_url','')); end if;
 end loop;
 insert into public.dashboard_messages(owner_id,plan_id,event_type,title) values(recipient,plan_row.id,case when ident is null then 'assigned' else 'updated' end,case when ident is null then 'Plan assigned: ' else 'Plan updated: ' end||label);
 else raise exception 'Action unavailable'; end if;
 return jsonb_build_object('ok',true);
end; $$;
create or replace function fitness_private.workflow_checkout(actor uuid, role_name text, action text, p jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 ident uuid := nullif(p->>'id','')::uuid;
 slot public.instructor_availability;
 session_row public.sessions;
 label text := nullif(trim(p->>'title'),'');
begin
 if role_name='client' and action='book' then
 perform 1 from public.clients where user_id=actor for update;
 select * into strict slot from public.instructor_availability where id=ident and starts_at>now() and fitness_private.active_instructor(instructor_id) is not null for update;
 if exists(select from public.sessions where coach_id=slot.instructor_id and status in ('requested','proposed','booked') and starts_at<slot.ends_at and coalesce(ends_at,starts_at+interval '1 minute')>slot.starts_at) then raise exception 'This instructor is already booked'; end if;
 if p->>'method' is null or p->>'method' not in ('Demo card','Demo wallet') then raise exception 'Choose a simulated payment method'; end if;
 if exists(select from public.sessions where client_id=actor and status in ('requested','booked','proposed') and starts_at<slot.ends_at and coalesce(ends_at,starts_at+interval '1 minute')>slot.starts_at) then raise exception 'You already have an appointment at this time'; end if;
 if p->>'decision'='decline' and slot.fee>0 then
 insert into public.payments(payer_id,reference,amount,currency,payment_status,method) values(actor,gen_random_uuid()::text,slot.fee,'EGP','failed',p->>'method');
 return jsonb_build_object('paid',false); end if;
 insert into public.sessions(client_id,coach_id,title,starts_at,ends_at,availability_id,status) values(actor,slot.instructor_id,coalesce(label,'Coaching session'),slot.starts_at,slot.ends_at,slot.id,'requested') returning * into session_row;
 if slot.fee>0 then insert into public.payments(payer_id,reference,amount,currency,appointment_id,payment_status,method)
 values(actor,session_row.id::text,slot.fee,'EGP',session_row.id,'paid',p->>'method'); end if;
 insert into public.dashboard_messages(owner_id,session_id,event_type,title) values(slot.instructor_id,session_row.id,'requested','New appointment request: '||session_row.title);
 else raise exception 'Action unavailable'; end if;
 return jsonb_build_object('ok',true);
end; $$;
create or replace function fitness_private.workflow_appointments(actor uuid, role_name text, action text, p jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 ident uuid := nullif(p->>'id','')::uuid;
 slot public.instructor_availability;
 session_row public.sessions;
begin
 if action in ('accept','deny','propose','cancel','review','reschedule') then
 select * into strict session_row from public.sessions where id=ident and actor in (client_id,coach_id) for update;
 if (actor=session_row.coach_id and role_name not in ('fitness_coach','nutritionist')) or (actor=session_row.client_id and role_name<>'client') then raise exception 'Action unavailable'; end if;
 perform 1 from public.clients where user_id=session_row.client_id for update;
 if action='reschedule' and actor=session_row.client_id and session_row.status='booked' and session_row.starts_at>now() then
 update public.sessions set status='requested' where id=ident;
 elsif action='review' and actor=session_row.client_id and session_row.status in ('booked','completed') and coalesce(session_row.ends_at,session_row.starts_at)<=now() then
 if p->>'rating' is null then raise exception 'Rating required'; end if;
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
 insert into public.dashboard_messages(session_id,event_type,owner_id,title) values(ident,action,case when actor=session_row.client_id then session_row.coach_id else session_row.client_id end,session_row.title||' · '||action);
 else raise exception 'Action unavailable'; end if;
 return jsonb_build_object('ok',true);
end; $$;
create or replace function fitness_private.workflow_account(actor uuid, role_name text, action text, p jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if role_name='client' and action='deleteAccount' and p->>'confirmation'='DELETE' then delete from auth.users where id=actor;

 else raise exception 'Action unavailable'; end if;
 return jsonb_build_object('ok',true);
end; $$;
create or replace function fitness_private.dashboard_command(action text, p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 role_name text;
 command_result jsonb;
 receipt_key text:=p->>'requestId';
begin
 select coalesce(raw_app_meta_data->>'app_role','client') into role_name from auth.users where id=actor and email_confirmed_at is not null and deleted_at is null and (banned_until is null or banned_until<=now());
 if role_name is null then raise exception 'Confirm your account first'; end if;
 if action in ('paymentReport','auditLog','accounts','myClients') then
 return fitness_private.dashboard_reads(actor,case when role_name='coach' then 'fitness_coach' else role_name end,action,p);
 end if;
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
  when action='deleteAccount' then
    command_result:=fitness_private.workflow_account(actor,role_name,action,p);
  else raise exception 'Unknown action';
 end case;
 if receipt_key is not null and action not in ('directory','deleteAccount') then
 insert into fitness_private.command_receipts values(actor,receipt_key,command_result); end if;
 return command_result;
end; $$;

create function fitness_private.log_dashboard_event() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='sessions' then
 insert into public.admin_logs(event,subject) values ('appointment '||new.status,new.id);
 elsif tg_table_name='payments' then
 if new.payment_status in ('paid','failed','pending') then
 insert into public.admin_logs(event,subject) values ('payment '||new.payment_status,new.id);
 end if;
 elsif tg_table_name='instructor_availability' then
 insert into public.admin_logs(event,subject) values(case when tg_op='DELETE' then 'availability withdrawn' else 'availability added' end,case when tg_op='DELETE' then old.instructor_id else new.instructor_id end);
 elsif tg_table_name='plans' and new.author_id<>new.client_id then
 insert into public.admin_logs(event,subject) values(case when tg_op='INSERT' then 'plan assigned' else 'plan updated' end,new.id);
 end if;
 return null;
end; $$;
revoke all on function fitness_private.log_dashboard_event() from public,anon,authenticated;
create trigger session_audit after insert or update of status on public.sessions for each row execute function fitness_private.log_dashboard_event();
create trigger payment_audit after insert or update of payment_status on public.payments for each row execute function fitness_private.log_dashboard_event();
create trigger availability_audit after insert or delete on public.instructor_availability for each row execute function fitness_private.log_dashboard_event();
create trigger assignment_audit after insert or update of title,client_id on public.plans for each row execute function fitness_private.log_dashboard_event();
