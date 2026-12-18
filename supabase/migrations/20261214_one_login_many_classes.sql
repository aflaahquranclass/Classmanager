-- One portal login for a student who is in more than one class.
--
-- A student in both a Hifz class and a Thilawa class has a student record
-- (and Student ID) for each class, so each class keeps its own fee, teacher,
-- attendance and payments. Until now each record needed its own login.
--
-- Now a record can be set to sign in with another record's Student ID
-- (login_student_id). Both records then share that login (students.user_id),
-- and the portal shows both classes after one sign-in.
--
-- 1. students.login_student_id, and user_id no longer unique.
-- 2. Triggers keep a linked record's user_id the same as its main record's.
-- 3. my_student_ids() / my_student_class_ids(): every record of the signed-in
--    student. Row-level security and the student functions use these instead
--    of current_student_id() (one record).
-- 4. my_students(): all of the signed-in student's records, for the portal.

-- 1. ------------------------------------------------------------------------
alter table public.students
  add column if not exists login_student_id uuid references public.students(id) on delete set null;
alter table public.students drop constraint if exists students_login_not_self;
alter table public.students add constraint students_login_not_self check (login_student_id <> id);
create index if not exists students_login_student_id_idx on public.students (login_student_id);

alter table public.students drop constraint if exists students_user_id_key;
create index if not exists students_user_id_idx on public.students (user_id);

comment on column public.students.login_student_id is
  'Signs in to the student portal with this other record''s Student ID (same student, another class).';

-- 2. ------------------------------------------------------------------------
-- Linking: one level only (a main record and the records linked to it), and
-- the linked record takes the main record's login. Unlinking takes the shared
-- login away from the record that was linked.
create or replace function public.students_login_link()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if new.login_student_id is not null then
    if exists (select 1 from public.students where id = new.login_student_id and login_student_id is not null) then
      raise exception 'That student already signs in with another Student ID. Link to the main record instead.';
    end if;
    if exists (select 1 from public.students where login_student_id = new.id) then
      raise exception 'Other records sign in with this Student ID, so it can''t sign in with another one.';
    end if;
    new.user_id := (select user_id from public.students where id = new.login_student_id);
  elsif tg_op = 'UPDATE' and old.login_student_id is not null then
    -- Unlinked: the shared login belongs to the main record.
    if new.user_id is not distinct from old.user_id then new.user_id := null; end if;
  end if;
  return new;
end $$;

drop trigger if exists students_login_link on public.students;
create trigger students_login_link
  before insert or update of login_student_id on public.students
  for each row execute function public.students_login_link();

-- The main record got (or lost) a login: its linked records follow.
create or replace function public.students_login_follow()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  update public.students set user_id = new.user_id
   where login_student_id = new.id and user_id is distinct from new.user_id;
  return null;
end $$;

drop trigger if exists students_login_follow on public.students;
create trigger students_login_follow
  after update of user_id on public.students
  for each row when (new.login_student_id is null and old.user_id is distinct from new.user_id)
  execute function public.students_login_follow();

-- 3. ------------------------------------------------------------------------
create or replace function public.my_student_ids()
returns setof uuid
language sql
stable
security definer
set search_path to 'public'
as $$
  select id from public.students where user_id = auth.uid();
$$;

create or replace function public.my_student_class_ids()
returns setof uuid
language sql
stable
security definer
set search_path to 'public'
as $$
  select class_id from public.students where user_id = auth.uid() and class_id is not null;
$$;

-- Still one record (the main one) for anything that wants a single id.
create or replace function public.current_student_id()
returns uuid
language sql
stable
security definer
set search_path to 'public'
as $$
  select id from public.students where user_id = auth.uid()
   order by (login_student_id is not null), created_at limit 1;
$$;

create or replace function public.current_student_class_id()
returns uuid
language sql
stable
security definer
set search_path to 'public'
as $$
  select class_id from public.students where user_id = auth.uid()
   order by (login_student_id is not null), created_at limit 1;
$$;

revoke execute on function public.my_student_ids() from public, anon;
revoke execute on function public.my_student_class_ids() from public, anon;
grant execute on function public.my_student_ids() to authenticated;
grant execute on function public.my_student_class_ids() to authenticated;

-- Row-level security: "student_id = current_student_id()" becomes
-- "student_id in my_student_ids()" (and the same for class_id), in every
-- policy of the public schema.
do $$
declare
  r record;
  q text;
  c text;
  stmt text;
begin
  for r in
    select tablename, policyname, cmd, qual, with_check from pg_policies
     where schemaname = 'public'
       and (coalesce(qual, '') || coalesce(with_check, '')) ~ 'current_student_(class_)?id\(\)'
  loop
    q := r.qual; c := r.with_check;
    q := regexp_replace(q, '(\w+\.)?student_id = \( SELECT current_student_id\(\) AS current_student_id\)', '\1student_id IN ( SELECT my_student_ids() AS my_student_ids)', 'g');
    c := regexp_replace(c, '(\w+\.)?student_id = \( SELECT current_student_id\(\) AS current_student_id\)', '\1student_id IN ( SELECT my_student_ids() AS my_student_ids)', 'g');
    q := regexp_replace(q, 'class_id = \( SELECT current_student_class_id\(\) AS current_student_class_id\)', 'class_id IN ( SELECT my_student_class_ids() AS my_student_class_ids)', 'g');
    c := regexp_replace(c, 'class_id = \( SELECT current_student_class_id\(\) AS current_student_class_id\)', 'class_id IN ( SELECT my_student_class_ids() AS my_student_class_ids)', 'g');
    q := regexp_replace(q, 'class_id = current_student_class_id\(\)', 'class_id IN ( SELECT my_student_class_ids() AS my_student_class_ids)', 'g');
    c := regexp_replace(c, 'class_id = current_student_class_id\(\)', 'class_id IN ( SELECT my_student_class_ids() AS my_student_class_ids)', 'g');
    if (coalesce(q, '') || coalesce(c, '')) ~ 'current_student_(class_)?id\(\)' then
      raise exception 'Policy % on % uses current_student_id() in a way this migration does not rewrite: % / %', r.policyname, r.tablename, q, c;
    end if;
    stmt := format('alter policy %I on public.%I', r.policyname, r.tablename);
    if q is not null then stmt := stmt || format(' using (%s)', q); end if;
    if c is not null then stmt := stmt || format(' with check (%s)', c); end if;
    execute stmt;
  end loop;
end $$;

-- Payment slip files: each record's slips are in a folder named by its id.
alter policy "Students upload their own slips" on storage.objects
  with check ((bucket_id = 'payment-slips'::text) and ((storage.foldername(name))[1] in (select (public.my_student_ids())::text)));
alter policy "Students view their own slip files" on storage.objects
  using ((bucket_id = 'payment-slips'::text) and ((storage.foldername(name))[1] in (select (public.my_student_ids())::text)));

-- Exams of every record.
create or replace function public.my_exam_schedule()
returns table(id uuid, title text, kind text, exam_type text, exam_date date, start_time time without time zone, end_time time without time zone, teacher_name text, juz integer[], from_page integer, to_page integer, status text, final_result text, has_report boolean)
language sql
stable
security definer
set search_path to 'public'
as $$
  select c.id, s.title, s.kind, c.exam_type, s.exam_date, c.start_time, c.end_time, t.name, c.juz,
         c.from_page, c.to_page, c.status, c.final_result, c.report_id is not null
    from public.exam_candidates c
    join public.exam_sessions s on s.id = c.session_id
    left join public.teachers t on t.id = c.teacher_id
   where c.student_id in (select public.my_student_ids())
   order by s.exam_date desc, c.start_time, c.exam_type;
$$;

create or replace function public.my_exam_report(p_candidate uuid)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $$
  select jsonb_build_object(
           'exam_date', e.exam_date, 'final_result', e.final_result,
           'comments', e.recitation_comments, 'questions', e.questions)
    from public.exam_candidates c
    join public.hifz_exams e on e.id = c.report_id
   where c.id = p_candidate
     and c.status = 'completed'
     and c.student_id in (select public.my_student_ids());
$$;

-- 4. ------------------------------------------------------------------------
-- my_student() stays one row (the main record) so a portal that hasn't been
-- updated yet keeps working; my_students() is every record, main one first.
create or replace function public.my_student()
returns table(id uuid, name text, student_code text, class_id uuid, class_name text, fee numeric, joined_month text, programs text[])
language sql
stable
security definer
set search_path to 'public'
as $$
  select s.id, s.name, s.student_code, s.class_id, s.class_name, s.fee, s.joined_month, s.programs
    from public.students s where s.user_id = auth.uid()
   order by (s.login_student_id is not null), s.created_at limit 1;
$$;

create or replace function public.my_students()
returns table(id uuid, name text, student_code text, class_id uuid, class_name text, fee numeric, joined_month text, programs text[], is_main boolean)
language sql
stable
security definer
set search_path to 'public'
as $$
  select s.id, s.name, s.student_code, s.class_id, s.class_name, s.fee, s.joined_month, s.programs,
         s.login_student_id is null
    from public.students s where s.user_id = auth.uid()
   order by (s.login_student_id is not null), s.created_at;
$$;

revoke execute on function public.my_students() from public, anon;
grant execute on function public.my_students() to authenticated;
