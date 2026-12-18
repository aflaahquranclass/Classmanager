-- Holiday plans (Teacher portal → Holiday plan; Student portal → Holiday Plan).
--
-- For a school holiday the teacher gives each student where to start Hifz and
-- Muraja'ah (page/line), how much to do each day (lines or pages) and the
-- rest days. Each day carries on from the day before
-- (src/hifz/holidayPlan.js). The student ticks each lesson as done; a lesson
-- not ticked by its day moves on to the next day.
--
-- plan: { restDays: [0..6], hifz: Track | null, muraja: Track | null }
--   Track: { from: {page, line}, perDay: int, unit: 'lines' | 'pages' }
-- done: { hifz: { "<lesson index>": "YYYY-MM-DD" }, muraja: { ... } }
--
-- Teachers manage their own students' plans. Students read their own and
-- change only `done`, through mark_holiday_lesson().

create table public.holiday_plans (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  teacher_id uuid references public.teachers(id) on delete set null,
  title text not null default 'Holiday plan' check (char_length(title) between 1 and 80),
  start_date date not null,
  end_date date not null,
  plan jsonb not null check (jsonb_typeof(plan) = 'object' and pg_column_size(plan) < 4000),
  done jsonb not null default '{}'::jsonb check (jsonb_typeof(done) = 'object' and pg_column_size(done) < 32000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date and end_date - start_date <= 120)
);

create index holiday_plans_student_idx on public.holiday_plans (student_id, end_date desc);
create index holiday_plans_teacher_idx on public.holiday_plans (teacher_id, start_date desc);

alter table public.holiday_plans enable row level security;

-- Students: their own plans (every student record on their login).
create policy "Students read their own holiday plans" on public.holiday_plans
  for select to authenticated
  using (student_id in (select id from public.students where user_id = (select auth.uid())));

-- Teachers: plans for their own students.
create policy "Teachers manage their students' holiday plans" on public.holiday_plans
  for all to authenticated
  using (student_id in (select id from public.students where teacher_id = (select public.current_teacher_id())))
  with check (student_id in (select id from public.students where teacher_id = (select public.current_teacher_id())));

create policy "Admins manage holiday plans" on public.holiday_plans
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on public.holiday_plans from anon;
grant select, insert, update, delete on public.holiday_plans to authenticated;

-- A student ticks (p_date = the day it was done) or unticks (p_date null) one
-- lesson. The date must be within the holiday and not after today.
create or replace function public.mark_holiday_lesson(p_plan uuid, p_track text, p_index int, p_date date)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  r public.holiday_plans;
  today date := (now() at time zone 'Indian/Maldives')::date;
  next_done jsonb;
begin
  if p_track not in ('hifz', 'muraja') or p_index < 0 or p_index > 400 then
    raise exception 'Not a lesson.';
  end if;
  select * into r from public.holiday_plans
   where id = p_plan and student_id in (select id from public.students where user_id = auth.uid())
   for update;
  if not found then raise exception 'Plan not found.'; end if;
  if p_date is not null and (p_date < r.start_date or p_date > least(today, r.end_date)) then
    raise exception 'That day is outside the holiday.';
  end if;

  next_done := coalesce(r.done, '{}'::jsonb);
  if not (next_done ? p_track) then next_done := jsonb_set(next_done, array[p_track], '{}'::jsonb); end if;
  if p_date is null then
    next_done := next_done #- array[p_track, p_index::text];
  else
    next_done := jsonb_set(next_done, array[p_track, p_index::text], to_jsonb(p_date::text));
  end if;

  update public.holiday_plans set done = next_done, updated_at = now() where id = r.id;
  return next_done;
end;
$$;

revoke all on function public.mark_holiday_lesson(uuid, text, int, date) from public, anon;
grant execute on function public.mark_holiday_lesson(uuid, text, int, date) to authenticated;
