-- SSC students who registered in December 2026 also start paying in
-- January 2027, like the Hifz students (20261220_hifz_fees_from_january.sql).
-- Alim Khalid (AQC0149, the one SSC registration accepted so far) was moved
-- to 2027-01 by hand; this catches any other accepted this month and makes
-- accept_registration do the same for SSC registrations accepted in December.

update public.students s
   set joined_month = '2027-01'
  from public.class_registrations r
 where r.student_id = s.id
   and r.category = 'ssc'
   and r.status = 'accepted'
   and s.joined_month = '2026-12';

create or replace function public.accept_registration(p_id uuid, p_class_id uuid, p_monthly_fee numeric)
returns uuid
language plpgsql security definer set search_path = public as $$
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

  -- Hifz and SSC students who join in December 2026 start paying in January 2027.
  v_fee_from := case
    when r.category in ('hifz', 'ssc') and to_char(v_today, 'YYYY-MM') = '2026-12' then '2027-01'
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
    insert into other_income (month, description, amount, income_date)
    values (to_char(v_today, 'YYYY-MM'), 'Registration fee — ' || r.name || ' (' || c.name || ')', r.registration_fee, v_today);
  end if;

  update class_registrations set status = 'accepted', class_id = c.id, student_id = v_student, reviewed_at = now() where id = p_id;
  return v_student;
end;
$$;
revoke all on function public.accept_registration(uuid, uuid, numeric) from public, anon;
grant execute on function public.accept_registration(uuid, uuid, numeric) to authenticated;
