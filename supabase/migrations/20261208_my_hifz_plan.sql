-- My Hifz Plan (Student portal → My Hifz Plan): a student's own plan for a
-- month — how much to memorise each day (by ayah, line or page, from where to
-- where), the Muraja'ah for each day, rest days, and the days they ticked as
-- done. It is the student's own: only they can read or change it. Teachers
-- and admins get no policy here, so the plan isn't shared with them.
--
-- The whole month is one JSON document (src/hifz/myPlan.js describes it).
-- Until this migration is applied the portal keeps the plan in the browser.

create table public.student_hifz_plans (
  student_id uuid not null references public.students(id) on delete cascade,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  plan jsonb not null check (jsonb_typeof(plan) = 'object' and pg_column_size(plan) < 32000),
  updated_at timestamptz not null default now(),
  primary key (student_id, month)
);

alter table public.student_hifz_plans enable row level security;

create policy "Students read their own Hifz plans" on public.student_hifz_plans
  for select to authenticated using (student_id = (select public.current_student_id()));
create policy "Students add their own Hifz plans" on public.student_hifz_plans
  for insert to authenticated with check (student_id = (select public.current_student_id()));
create policy "Students change their own Hifz plans" on public.student_hifz_plans
  for update to authenticated using (student_id = (select public.current_student_id()))
  with check (student_id = (select public.current_student_id()));
create policy "Students remove their own Hifz plans" on public.student_hifz_plans
  for delete to authenticated using (student_id = (select public.current_student_id()));

revoke all on public.student_hifz_plans from anon;
grant select, insert, update, delete on public.student_hifz_plans to authenticated;
