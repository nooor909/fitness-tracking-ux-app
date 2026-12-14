-- Run in a disposable database with the project schema installed.
begin;
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,is_anonymous) values
 ('00000000-0000-4000-8000-000000000001','client@example.test',now(),'{}',false),
 ('00000000-0000-4000-8000-000000000002','coach@example.test',now(),'{"app_role":"fitness_coach"}',false);
insert into public.client_profiles(owner_id,display_name,primary_goal,height_cm,weight_kg,app_focus)
 values('00000000-0000-4000-8000-000000000001','Test Client','Build strength',170,65,'Both');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
select public.dashboard_command('professional','{"title":"Test Coach","speciality":"Strength"}');
select public.dashboard_command('slot',jsonb_build_object('start',now()+interval '1 day','end',now()+interval '25 hours','fee',100));
select public.dashboard_command('slot',jsonb_build_object('start',now()+interval '2 days','end',now()+interval '49 hours','fee',100));
select public.dashboard_command('plan','{"email":"client@example.test","title":"Weekly workout","items":[{"title":"Walk","instructions":"Walk outdoors"}]}');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select public.dashboard_command('log','{"kind":"meal","title":"Lunch","calories":450}');
select public.dashboard_command('weight','{"weight":67,"requestId":"test-weight"}');
select public.dashboard_command('weight','{"weight":67,"requestId":"test-weight"}');
select public.dashboard_command('goal','{"title":"Walks","target":3,"kind":"fitness"}');
select public.dashboard_command('adopt','{"kind":"diet","title":"Sample meals","items":[{"title":"Salad","instructions":"Mix ingredients"}]}');
select public.dashboard_command('goal',jsonb_build_object('id',(select id from public.goals where title='Walks'),'title','Walks','kind','fitness','target',3,'progress',3));
select public.dashboard_command('book',jsonb_build_object('id',public.dashboard_command('directory','{}')->0->'slots'->0->>'id','method','Demo card','decision','decline'));
do $$ begin
 assert (select count(*)=1 from public.payments where payment_status='failed');
 assert (select count(*)=0 from public.sessions);
 assert (select count(*)=1 from public.goals where completed_at is not null);
 assert (select count(*)=1 from public.nutrition_items);
 begin
  perform public.dashboard_command('settings','{"title":"Unauthorized"}');
  raise exception 'Unexpected settings permission' using errcode='XX000';
 exception when raise_exception then null; end;
end $$;
select public.dashboard_command('book',jsonb_build_object('id',public.dashboard_command('directory','{}')->0->'slots'->0->>'id','method','Demo wallet','title','Consultation'));
do $$ begin
 assert (select count(*)=1 from public.payments where amount=100 and payment_status='paid');
 assert (select count(*)=2 from public.measurements);
 assert (select count(*)=1 from public.workout_items);
 assert (select count(*)=1 from public.sessions where status='requested');
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
select public.dashboard_command('propose',jsonb_build_object('id',(select id from public.sessions limit 1),'slot',public.dashboard_command('directory','{}')->0->'slots'->0->>'id'));
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select public.dashboard_command('accept',jsonb_build_object('id',(select id from public.sessions limit 1)));
select public.dashboard_command('cancel',jsonb_build_object('id',(select id from public.sessions limit 1)));
do $$ begin
 assert (select count(*)=1 from public.payments where payment_status='refunded');
 assert (select count(*)=1 from public.sessions where status='cancelled');
end $$;
rollback;


