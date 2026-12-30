-- Sign-up for the holiday workshops reopened for 27 Dec, the first workshop
-- day, until 20:00 Maldives time (the class starts at 21:00). Only the closing
-- time changes in submit_workshop_registration; the rest is as in
-- 20261210_quran_materials_new_dates.sql. Keep in step with lastDay and
-- closesAt in src/workshops/workshops.js.

create or replace function public.submit_workshop_registration(
  p_workshop text, p_students jsonb, p_slip_path text, p_choice text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  fee numeric := workshop_fee(p_workshop, p_choice);
  last_day date := case p_workshop
    when 'namaadhu-2026-11' then date '2026-11-19'
    when 'quran-materials-2026-12' then date '2026-12-27'
  end;
  -- For a workshop that closes at a set time on its last day.
  closes_at timestamptz := case p_workshop
    when 'quran-materials-2026-12' then timestamptz '2026-12-27 20:00:00+05'
  end;
  -- Age range per workshop; null for a workshop that doesn't ask for age.
  min_age int := case p_workshop when 'namaadhu-2026-11' then 10 end;
  max_age int := case p_workshop when 'namaadhu-2026-11' then 16 end;
  s jsonb;
  n int;
  person jsonb;
  clean jsonb := '[]'::jsonb;
  first_viber text;
begin
  if last_day is null or (now() at time zone 'Indian/Maldives')::date > last_day
    or now() >= closes_at then
    raise exception 'workshop is not open' using errcode = 'P0001';
  end if;
  if fee is null then
    raise exception 'student details are not valid' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_students) <> 'array' then
    raise exception 'students missing' using errcode = 'P0001';
  end if;
  n := jsonb_array_length(p_students);
  if n < 1 or n > 10 then
    raise exception 'students missing' using errcode = 'P0001';
  end if;
  for s in select * from jsonb_array_elements(p_students) loop
    if char_length(btrim(coalesce(s->>'name', ''))) not between 2 and 80
      or char_length(btrim(coalesce(s->>'address', ''))) not between 2 and 120
      or btrim(coalesce(s->>'viber', '')) !~ '^[79][0-9]{6}$'
      or (nullif(btrim(coalesce(s->>'phone', '')), '') is not null and btrim(s->>'phone') !~ '^[79][0-9]{6}$')
      or (min_age is not null and (coalesce(s->>'age', '') !~ '^\d{1,2}$' or (s->>'age')::int not between min_age and max_age)) then
      raise exception 'student details are not valid' using errcode = 'P0001';
    end if;
    person := jsonb_build_object('name', btrim(s->>'name'), 'address', btrim(s->>'address'), 'viber', btrim(s->>'viber'));
    if min_age is not null then
      person := person || jsonb_build_object('age', (s->>'age')::int);
    end if;
    if nullif(btrim(coalesce(s->>'phone', '')), '') is not null then
      person := person || jsonb_build_object('phone', btrim(s->>'phone'));
    end if;
    clean := clean || person;
  end loop;
  if p_slip_path !~ '^new/[A-Za-z0-9._-]+$' or not exists (select 1 from storage.objects where bucket_id = 'registration-slips' and name = p_slip_path) then
    raise exception 'payment slip is missing' using errcode = 'P0001';
  end if;
  -- Against floods: 300 sign-ups an hour from the whole site, and 5 an hour
  -- from one Viber number.
  if (select count(*) from workshop_registrations where created_at > now() - interval '1 hour') >= 300 then
    raise exception 'too many sign-ups' using errcode = 'P0001';
  end if;
  first_viber := regexp_replace(clean->0->>'viber', '[^0-9]', '', 'g');
  if (select count(*) from workshop_registrations
      where created_at > now() - interval '1 hour'
        and regexp_replace(students->0->>'viber', '[^0-9]', '', 'g') = first_viber) >= 5 then
    raise exception 'too many sign-ups' using errcode = 'P0001';
  end if;
  insert into workshop_registrations (workshop, choice, students, student_count, fee_per_student, total, slip_path)
  values (p_workshop, p_choice, clean, n, fee, fee * n, p_slip_path);
end;
$$;
grant execute on function public.submit_workshop_registration(text, jsonb, text, text) to anon, authenticated;
