-- Physical classes' fees (src/feeOffers.js): January 2027 is 50% off.
-- 1. my_student() also gives the class's part (class_mode), so the student
--    portal can show January's half fee for a physical class. (The live
--    database has my_student(), not my_students(): the portal uses it when
--    my_students() is missing.)
-- 2. The physical classes start in January: a physical student accepted in
--    December 2026 pays from January 2027 (as Hifz and SSC already do).

drop function if exists public.my_student();
create function public.my_student()
returns table(id uuid, name text, student_code text, class_id uuid, class_name text, fee numeric, joined_month text, programs text[], class_mode text)
language sql
stable
security definer
set search_path to 'public'
as $$
  select s.id, s.name, s.student_code, s.class_id, s.class_name, s.fee, s.joined_month, s.programs, coalesce(c.mode, 'online')
    from public.students s left join public.classes c on c.id = s.class_id
   where s.user_id = auth.uid();
$$;
revoke execute on function public.my_student() from public, anon;
grant execute on function public.my_student() to authenticated, service_role;

create or replace function public.accept_registration(p_id uuid, p_class_id uuid, p_monthly_fee numeric)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  r class_registrations;
  c classes;
  v_today date := (now() at time zone 'Indian/Maldives')::date;
  v_student uuid;
  v_existing text;
  v_fee_from text;
begin
  if not public.is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  if p_monthly_fee is null or p_monthly_fee < 0 then
    raise exception 'monthly fee is missing' using errcode = 'P0001';
  end if;
  select * into r from class_registrations where id = p_id for update;
  if not found then raise exception 'registration not found' using errcode = 'P0001'; end if;
  if r.status <> 'pending' then raise exception 'registration is not waiting' using errcode = 'P0001'; end if;
  select * into c from classes where id = p_class_id;
  if not found then raise exception 'class not found' using errcode = 'P0001'; end if;
  select coalesce(s.student_code, '') || ' ' || s.name into v_existing
    from students s where upper(btrim(s.nic)) = upper(btrim(r.nic)) limit 1;
  if v_existing is not null then
    raise exception 'ID card number % is already on student %', r.nic, btrim(v_existing) using errcode = 'P0001';
  end if;

  v_fee_from := case
    when (r.category in ('hifz', 'ssc') or c.mode = 'physical') and to_char(v_today, 'YYYY-MM') = '2026-12' then '2027-01'
    else to_char(v_today, 'YYYY-MM')
  end;

  insert into students (name, nic, atoll_island, class_id, class_name, fee, phone, teacher_id, teacher_share_percent, schedule, joined_month)
  values (
    r.name, upper(btrim(r.nic)), r.atoll_island, c.id, c.name, p_monthly_fee, r.viber, c.teacher_id, 60,
    case when jsonb_array_length(c.days) > 0 and c.start_time is not null and c.end_time is not null
      then jsonb_build_object('days', c.days, 'startTime', c.start_time, 'endTime', c.end_time) end,
    v_fee_from
  )
  returning id into v_student;

  if coalesce(r.registration_fee, 0) > 0 then
    insert into other_income (month, description, amount, income_date, mode)
    values (to_char(v_today, 'YYYY-MM'), 'Registration fee — ' || r.name || ' (' || c.name || ')', r.registration_fee, v_today, c.mode);
  end if;

  update class_registrations set status = 'accepted', class_id = c.id, student_id = v_student, reviewed_at = now() where id = p_id;
  return v_student;
end;
$function$;
