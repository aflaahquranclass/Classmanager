-- Opens sign-up for the school-holiday workshop for teachers and parents
-- (aflaahqc.com/workshop/quran-materials): making Quran PPTs, worksheets,
-- student books and short videos, 20–24 December 2026, MVR 575 a person.
-- It has no age limit, so each person is name, permanent address and Viber
-- number only; no age is asked or stored.
--
-- submit_workshop_registration now checks age per workshop: the prayer
-- session (namaadhu-2026-11) still needs an age of 10–16; the new workshop
-- takes none. Everything else is as in 20261121_workshop_signup_limits.sql.
-- The prayer session stays closed (no fee listed, as in
-- 20261127_close_namaadhu_signup.sql). Keep in step with src/workshops/workshops.js.

create or replace function public.workshop_fee(p_workshop text)
returns numeric
language sql immutable set search_path = public as $$
  select case p_workshop
    when 'quran-materials-2026-12' then 575::numeric
  end
$$;

create or replace function public.submit_workshop_registration(
  p_workshop text, p_students jsonb, p_slip_path text
) returns void
language plpgsql security definer set search_path = public as $$
declare
  fee numeric := workshop_fee(p_workshop);
  last_day date := case p_workshop
    when 'namaadhu-2026-11' then date '2026-11-19'
    when 'quran-materials-2026-12' then date '2026-12-19'
  end;
  -- Age range per workshop; null for a workshop that doesn't ask for age.
  min_age int := case p_workshop when 'namaadhu-2026-11' then 10 end;
  max_age int := case p_workshop when 'namaadhu-2026-11' then 16 end;
  s jsonb;
  n int;
  clean jsonb := '[]'::jsonb;
  first_viber text;
begin
  if fee is null or last_day is null or (now() at time zone 'Indian/Maldives')::date > last_day then
    raise exception 'workshop is not open' using errcode = 'P0001';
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
      or coalesce(s->>'viber', '') !~ '^[+0-9 -]{7,20}$'
      or (min_age is not null and (coalesce(s->>'age', '') !~ '^\d{1,2}$' or (s->>'age')::int not between min_age and max_age)) then
      raise exception 'student details are not valid' using errcode = 'P0001';
    end if;
    clean := clean || case when min_age is null
      then jsonb_build_object('name', btrim(s->>'name'), 'address', btrim(s->>'address'), 'viber', btrim(s->>'viber'))
      else jsonb_build_object('name', btrim(s->>'name'), 'age', (s->>'age')::int, 'address', btrim(s->>'address'), 'viber', btrim(s->>'viber'))
    end;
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
  insert into workshop_registrations (workshop, students, student_count, fee_per_student, total, slip_path)
  values (p_workshop, clean, n, fee, fee * n, p_slip_path);
end;
$$;
grant execute on function public.submit_workshop_registration(text, jsonb, text) to anon, authenticated;
