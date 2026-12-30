-- A view-only login for the partner in the physical classes (Aalim Khaalid):
-- profiles.role = 'partner'. The partner has no access to any table. All they
-- get is partner_overview(): the physical classes, their students, fees and
-- registrations, plus the number of students and teachers in both parts
-- (numbers only: no online names or money). Page: src/partner/PartnerPortal.jsx.

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('admin', 'teacher', 'staff', 'student', 'partner'));

-- A student belongs to the part of their class; with no class they count as
-- online (src/classModes.js).
create or replace function public.partner_overview()
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
begin
  if not exists (select 1 from profiles where id = auth.uid() and role in ('partner', 'admin')) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'counts', jsonb_build_object(
      'students', (select jsonb_build_object(
          'total', count(*),
          'online', count(*) filter (where coalesce(c.mode, 'online') = 'online'),
          'physical', count(*) filter (where c.mode = 'physical'))
        from students s left join classes c on c.id = s.class_id),
      -- A teacher who teaches in both parts counts in each, once in the total.
      'teachers', (select jsonb_build_object(
          'total', count(*),
          'online', count(*) filter (where exists (select 1 from classes c where c.teacher_id = t.id and c.mode = 'online')),
          'physical', count(*) filter (where exists (select 1 from classes c where c.teacher_id = t.id and c.mode = 'physical')))
        from teachers t)
    ),
    'classes', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'days', c.days, 'startTime', c.start_time, 'endTime', c.end_time,
        'teacher', t.name) order by c.start_time, c.name)
      from classes c left join teachers t on t.id = c.teacher_id
      where c.mode = 'physical'), '[]'::jsonb),
    'students', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'name', s.name, 'code', s.student_code, 'phone', s.phone, 'fee', s.fee,
        'classId', s.class_id, 'className', c.name, 'joinedMonth', s.joined_month) order by s.name)
      from students s join classes c on c.id = s.class_id
      where c.mode = 'physical'), '[]'::jsonb),
    -- The physical classes began in December 2026. A removed student's payment
    -- keeps the part it was for (class_mode) and has no student_id.
    'payments', coalesce((select jsonb_agg(jsonb_build_object(
        'studentId', p.student_id, 'month', p.month, 'paid', p.paid, 'amount', p.amount_paid,
        'paidDate', p.paid_date, 'fee', p.fee))
      from payments p
      left join students s on s.id = p.student_id
      left join classes c on c.id = s.class_id
      where p.month >= '2026-12'
        and ((p.student_id is not null and c.mode = 'physical')
          or (p.student_id is null and p.class_mode = 'physical'))), '[]'::jsonb),
    'registrations', coalesce((select jsonb_agg(jsonb_build_object(
        'id', r.id, 'name', r.name, 'age', r.age, 'island', r.atoll_island, 'classLabel', r.class_label,
        'status', r.status, 'createdAt', r.created_at) order by r.created_at desc)
      from class_registrations r where r.mode = 'physical'), '[]'::jsonb)
  );
end;
$function$;

revoke all on function public.partner_overview() from public, anon;
grant execute on function public.partner_overview() to authenticated;
