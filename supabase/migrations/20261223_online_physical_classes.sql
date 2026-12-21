-- The Quran class runs in two parts: online classes and physical classes.
-- Their money is kept apart (the physical class is a partnership), so every
-- class, website class time, registration, income, expense and salary
-- adjustment now says which part it belongs to: mode 'online' or 'physical'.
-- Everything that was there before is online.
--
-- - classes.mode: set in Admin → Classes. A student belongs to the part of
--   their class (a student with no class counts as online).
-- - web_classes.mode: set in Registrations → Website classes. The website's
--   registration form asks online or physical when a class has times in both.
-- - class_registrations.mode: the part of the time the visitor chose.
-- - other_income.mode / class_expenses.mode: Finance → Expenses & income,
--   recorded in the part shown. Accepting a registration records its fee in
--   the part of the class the student was added to.
-- - expense_submissions.mode: chosen on the public expense form; approving
--   keeps it.
-- - payments.class_mode: kept with the other details of a removed student,
--   so their paid fee stays in the right part.
-- - teacher_salary_adjustments.mode: a teacher who teaches in both parts has
--   a separate salary sheet in each.

alter table public.classes
  add column if not exists mode text not null default 'online' check (mode in ('online', 'physical'));
alter table public.web_classes
  add column if not exists mode text not null default 'online' check (mode in ('online', 'physical'));
alter table public.class_registrations
  add column if not exists mode text not null default 'online' check (mode in ('online', 'physical'));
alter table public.other_income
  add column if not exists mode text not null default 'online' check (mode in ('online', 'physical'));
alter table public.class_expenses
  add column if not exists mode text not null default 'online' check (mode in ('online', 'physical'));
alter table public.expense_submissions
  add column if not exists mode text not null default 'online' check (mode in ('online', 'physical'));
alter table public.payments
  add column if not exists class_mode text check (class_mode in ('online', 'physical'));

alter table public.teacher_salary_adjustments
  add column if not exists mode text not null default 'online' check (mode in ('online', 'physical'));
alter table public.teacher_salary_adjustments drop constraint if exists teacher_salary_adjustments_pkey;
alter table public.teacher_salary_adjustments add primary key (teacher_id, month, mode);

-- Removed students' payments keep the part of their class too.
create or replace function public.payments_keep_removed_student()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  update public.payments set
    student_name = old.name,
    student_code = old.student_code,
    teacher_id = old.teacher_id,
    teacher_share_percent = old.teacher_share_percent,
    class_id = old.class_id,
    class_name = old.class_name,
    class_mode = coalesce((select c.mode from public.classes c where c.id = old.class_id), 'online'),
    fee = old.fee
  where student_id = old.id;
  return old;
end;
$$;
revoke all on function public.payments_keep_removed_student() from public, anon, authenticated;

-- Deleting a class takes its students with it (Admin → Classes → Remove), so
-- the payments of those students learn the class's part first.
create or replace function public.payments_keep_class_mode()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  update public.payments p set class_mode = old.mode
  from public.students s
  where s.class_id = old.id and p.student_id = s.id and p.class_mode is null;
  update public.payments set class_mode = old.mode where class_id = old.id and class_mode is null;
  return old;
end;
$$;
revoke all on function public.payments_keep_class_mode() from public, anon, authenticated;
drop trigger if exists payments_keep_class_mode on public.classes;
create trigger payments_keep_class_mode before delete on public.classes
  for each row execute function public.payments_keep_class_mode();

-- The website's class times say online or physical.
drop function if exists public.public_class_times();
create function public.public_class_times()
returns table (id uuid, category text, age_group text, days jsonb, start_time text, end_time text, registration_fee numeric, monthly_fee numeric, note text, reading_level text, mode text)
language sql stable security definer set search_path = public as $$
  select w.id, w.category, w.age_group, w.days, w.start_time, w.end_time, w.registration_fee, w.monthly_fee, w.note, w.reading_level, w.mode
  from public.web_classes w
  where public.web_class_has_room(w)
    and not exists (select 1 from public.web_classes p where p.id = w.opens_after and public.web_class_has_room(p))
  order by w.start_time, w.days::text;
$$;
grant execute on function public.public_class_times() to anon, authenticated;

-- A registration keeps the part of the time chosen.
create or replace function public.submit_registration(
  p_form text, p_class_id uuid, p_name text, p_nic text, p_age smallint,
  p_atoll_island text, p_viber text, p_slip_path text, p_agreed boolean default false,
  p_grade smallint default null, p_level text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  w web_classes;
begin
  if not exists (select 1 from registration_forms where form = p_form and is_open) then
    raise exception 'registration form is closed' using errcode = 'P0001';
  end if;
  select * into w from web_classes where id = p_class_id and is_open and (
    p_form = 'all' or p_form = category
    or p_form = category || '-' || case age_group when 'children' then 'school' else 'adults' end
  ) for update;
  if not found then
    raise exception 'class is not open for registration' using errcode = 'P0001';
  end if;
  if w.capacity is not null and public.web_class_taken(w.id) >= w.capacity then
    raise exception 'class is full' using errcode = 'P0001';
  end if;
  if w.category = 'hifz' and p_agreed is not true then
    raise exception 'rules agreement missing' using errcode = 'P0001';
  end if;
  if w.category = 'ssc' then
    if p_grade is null or p_grade not between 6 and 10 then
      raise exception 'grade does not fit this class' using errcode = 'P0001';
    end if;
    if p_level is null or p_level not in ('reads', 'learning') then
      raise exception 'reading level missing' using errcode = 'P0001';
    end if;
  elsif (w.age_group = 'children' and p_age > 15) or (w.age_group = 'adults' and p_age < 16) then
    raise exception 'age does not fit this class' using errcode = 'P0001';
  end if;
  if w.reading_level is not null and p_level is distinct from w.reading_level then
    raise exception 'reading level does not fit this class' using errcode = 'P0001';
  end if;
  if p_slip_path !~ '^new/[A-Za-z0-9._-]+$' or not exists (select 1 from storage.objects where bucket_id = 'registration-slips' and name = p_slip_path) then
    raise exception 'payment slip is missing' using errcode = 'P0001';
  end if;
  if exists (select 1 from class_registrations where slip_path = p_slip_path) then
    raise exception 'payment slip is already used' using errcode = 'P0001';
  end if;
  if exists (select 1 from class_registrations where status = 'pending' and upper(btrim(nic)) = upper(btrim(p_nic))) then
    raise exception 'registration already waiting for this ID card' using errcode = 'P0001';
  end if;
  if (select count(*) from class_registrations where created_at > now() - interval '1 hour') >= 30 then
    raise exception 'too many registrations, try again later' using errcode = 'P0001';
  end if;
  insert into class_registrations (web_class_id, form, category, mode, registration_fee, monthly_fee, class_label, name, nic, age, atoll_island, viber, slip_path, rules_agreed_at, grade, reading_level)
  values (
    w.id, p_form, w.category, w.mode, w.registration_fee, w.monthly_fee,
    case w.category when 'tajweed' then 'Tajweed (Tilawa)' when 'ssc' then 'SSC Quran' else initcap(w.category) end
      || ' · ' || case
        when w.category = 'ssc' then 'Grade ' || p_grade || ', ' || case p_level when 'reads' then 'reads by looking' else 'can''t read by looking yet' end
        when w.age_group = 'children' then 'School students (15 and under)' else 'Adults (16+)' end
      || ' · ' || (select string_agg(d, ', ') from jsonb_array_elements_text(w.days) d)
      || ' ' || w.start_time || coalesce('–' || w.end_time, ''),
    btrim(p_name), upper(btrim(p_nic)), p_age, btrim(p_atoll_island), btrim(p_viber), p_slip_path,
    case when p_agreed is true then now() end,
    case when w.category = 'ssc' then p_grade end,
    case when w.category = 'ssc' then p_level end
  );
end;
$$;

-- Accepting records the registration fee in the part of the class the
-- student was added to.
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
    insert into other_income (month, description, amount, income_date, mode)
    values (to_char(v_today, 'YYYY-MM'), 'Registration fee — ' || r.name || ' (' || c.name || ')', r.registration_fee, v_today, c.mode);
  end if;

  update class_registrations set status = 'accepted', class_id = c.id, student_id = v_student, reviewed_at = now() where id = p_id;
  return v_student;
end;
$$;
revoke all on function public.accept_registration(uuid, uuid, numeric) from public, anon;
grant execute on function public.accept_registration(uuid, uuid, numeric) to authenticated;

-- The public expense form says which part the expense was for.
create or replace function public.submit_expense(p_expense jsonb, p_bill_path text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_contact text := btrim(coalesce(p_expense->>'contact', ''));
  v_amount text := btrim(coalesce(p_expense->>'amount', ''));
  v_date text := btrim(coalesce(p_expense->>'expense_date', ''));
  v_mode text := coalesce(nullif(btrim(coalesce(p_expense->>'mode', '')), ''), 'online');
begin
  if char_length(btrim(coalesce(p_expense->>'submitted_by', ''))) not between 2 and 80
    or v_contact !~ '^[+0-9 -]{7,20}$'
    or char_length(btrim(coalesce(p_expense->>'description', ''))) not between 2 and 200
    or v_amount !~ '^\d{1,6}(\.\d{1,2})?$' or v_amount::numeric <= 0
    or v_date !~ '^\d{4}-\d{2}-\d{2}$'
    or v_mode not in ('online', 'physical')
    or char_length(coalesce(p_expense->>'paid_to', '')) > 120
    or char_length(coalesce(p_expense->>'payment_method', '')) > 40
    or char_length(coalesce(p_expense->>'bill_number', '')) > 60
    or char_length(coalesce(p_expense->>'notes', '')) > 500 then
    raise exception 'expense details are not valid' using errcode = 'P0001';
  end if;
  if v_date::date > (now() at time zone 'Indian/Maldives')::date + 1 or v_date::date < date '2020-01-01' then
    raise exception 'expense details are not valid' using errcode = 'P0001';
  end if;
  if p_bill_path !~ '^new/[A-Za-z0-9._-]+$' or not exists (select 1 from storage.objects where bucket_id = 'expense-bills' and name = p_bill_path) then
    raise exception 'bill is missing' using errcode = 'P0001';
  end if;
  if (select count(*) from expense_submissions where created_at > now() - interval '1 hour') >= 100 then
    raise exception 'too many expenses' using errcode = 'P0001';
  end if;
  if (select count(*) from expense_submissions
      where created_at > now() - interval '1 hour'
        and regexp_replace(contact, '[^0-9]', '', 'g') = regexp_replace(v_contact, '[^0-9]', '', 'g')) >= 10 then
    raise exception 'too many expenses' using errcode = 'P0001';
  end if;
  insert into expense_submissions (submitted_by, contact, description, amount, expense_date, paid_to, payment_method, bill_number, bill_path, notes, mode)
  values (
    btrim(p_expense->>'submitted_by'), v_contact, btrim(p_expense->>'description'),
    v_amount::numeric, v_date::date,
    nullif(btrim(coalesce(p_expense->>'paid_to', '')), ''),
    nullif(btrim(coalesce(p_expense->>'payment_method', '')), ''),
    nullif(btrim(coalesce(p_expense->>'bill_number', '')), ''),
    p_bill_path,
    nullif(btrim(coalesce(p_expense->>'notes', '')), ''),
    v_mode
  );
end;
$$;

-- Approving keeps the part the expense was sent for, unless the admin
-- changes it (p_mode).
drop function if exists public.approve_expense_submission(uuid);
create or replace function public.approve_expense_submission(p_id uuid, p_mode text default null)
returns class_expenses
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  s expense_submissions;
  e class_expenses;
begin
  if not is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  if p_mode is not null and p_mode not in ('online', 'physical') then
    raise exception 'unknown class part' using errcode = 'P0001';
  end if;
  select * into s from expense_submissions where id = p_id and status = 'pending' for update;
  if not found then
    raise exception 'this expense was already checked' using errcode = 'P0001';
  end if;
  insert into class_expenses (month, description, amount, expense_date, paid_to, payment_method, bill_number, bill_path, notes, mode)
  values (to_char(s.expense_date, 'YYYY-MM'), s.description, s.amount, s.expense_date, s.paid_to, s.payment_method, s.bill_number, s.bill_path,
          trim(both ' ' from concat_ws(' · ', 'Sent by ' || s.submitted_by || ' (' || s.contact || ')', s.notes)),
          coalesce(p_mode, s.mode))
  returning * into e;
  update expense_submissions set status = 'approved', mode = coalesce(p_mode, s.mode), expense_id = e.id, reviewed_at = now() where id = p_id;
  return e;
end;
$$;
revoke all on function public.approve_expense_submission(uuid, text) from public, anon;
grant execute on function public.approve_expense_submission(uuid, text) to authenticated;
