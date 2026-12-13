-- Exams, round two.
--
-- 1. The exam type moves from the exam (exam_sessions) to each student in it
--    (exam_candidates), so one student can take a New juz part and a
--    Muraja'ah part in the same sitting: two rows, one per part, each marked
--    and passed on its own.
-- 2. Thilawa exams: an exam is a Hifz exam or a Thilawa exam (exam_sessions.kind).
--    A Thilawa part has a page range of the Mushaf instead of juz; the
--    examiner marks mistakes on those pages.
-- 3. notified_at: when the exam message (date, time, examiner) went to the student.
-- 4. Students read their own finished exams' reports (my_exam_report).

alter table public.exam_sessions
  add column kind text not null default 'hifz' check (kind in ('hifz', 'thilawa'));

alter table public.exam_candidates
  add column exam_type text,
  add column from_page int,
  add column to_page int,
  add column notified_at timestamptz;

update public.exam_candidates c set exam_type = s.exam_type
  from public.exam_sessions s where s.id = c.session_id;

alter table public.exam_candidates
  alter column exam_type set not null,
  add constraint exam_candidates_exam_type_check check (exam_type in ('muraja', 'new_juz', 'thilawa')),
  drop constraint exam_candidates_juz_check,
  add constraint exam_candidates_part_check check (
    case when exam_type = 'thilawa'
      then from_page between 1 and 604 and to_page between from_page and 604
      else cardinality(juz) > 0 and 1 <= all(juz) and 30 >= all(juz)
    end),
  drop constraint exam_candidates_session_id_student_id_key,
  add constraint exam_candidates_session_student_type_key unique (session_id, student_id, exam_type);

-- A row added without a type (the app before this change) takes its exam's.
create or replace function public.exam_candidate_default_type()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.exam_type is null then
    select exam_type into new.exam_type from public.exam_sessions where id = new.session_id;
  end if;
  return new;
end $$;
create trigger exam_candidates_default_type before insert on public.exam_candidates
  for each row execute function public.exam_candidate_default_type();

-- The session's own exam_type is no longer used for new exams.
comment on column public.exam_sessions.exam_type is 'Unused since 2026-12-13: the type is per student (exam_candidates.exam_type).';

-- What a student may see about their own exams: when, with whom, which juz
-- or pages and the result. Never the questions before the exam.
drop function public.my_exam_schedule();
create function public.my_exam_schedule()
returns table (
  id uuid, title text, kind text, exam_type text, exam_date date, start_time time, end_time time,
  teacher_name text, juz int[], from_page int, to_page int, status text, final_result text, has_report boolean
) language sql stable security definer set search_path = public as $$
  select c.id, s.title, s.kind, c.exam_type, s.exam_date, c.start_time, c.end_time, t.name, c.juz,
         c.from_page, c.to_page, c.status, c.final_result, c.report_id is not null
    from public.exam_candidates c
    join public.exam_sessions s on s.id = c.session_id
    left join public.teachers t on t.id = c.teacher_id
   where c.student_id = public.current_student_id()
   order by s.exam_date desc, c.start_time, c.exam_type;
$$;
revoke execute on function public.my_exam_schedule() from anon, public;
grant execute on function public.my_exam_schedule() to authenticated;

-- A finished exam's marked report, for the student it belongs to:
-- { exam_date, final_result, comments, questions }.
create or replace function public.my_exam_report(p_candidate uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
           'exam_date', e.exam_date, 'final_result', e.final_result,
           'comments', e.recitation_comments, 'questions', e.questions)
    from public.exam_candidates c
    join public.hifz_exams e on e.id = c.report_id
   where c.id = p_candidate
     and c.status = 'completed'
     and c.student_id = public.current_student_id();
$$;
revoke execute on function public.my_exam_report(uuid) from anon, public;
grant execute on function public.my_exam_report(uuid) to authenticated;
