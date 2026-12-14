begin;

alter table public.goals
  add column starts_on date,
  add constraint goals_date_order check (due_on >= starts_on),
  add column duration_days integer generated always as (due_on - starts_on + 1) stored;

alter table public.plans
  add column diet_type text,
  add constraint plans_diet_type_check
    check (diet_type is null or (kind = 'diet' and char_length(btrim(diet_type)) between 1 and 80));

commit;
