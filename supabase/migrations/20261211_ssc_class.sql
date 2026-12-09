-- SSC Quran class (/register/ssc): preparation for the SSC Quran exam, for
-- school students from grade 6 up (no age limit). Its form asks whether the
-- student can read the Quran by looking (reading_level) and their grade, and
-- has one form key, 'ssc-school' (school students only).
--
-- Class size: a website class time can hold a number of students
-- (capacity; empty = no limit). Sign-ups waiting or accepted for it count;
-- rejected ones don't. A full time is no longer offered.
-- Second set: a time can be offered only once another time is full or
-- hidden (opens_after). The SSC class meets 3 days a week: Set 1 (Sun, Tue,
-- Thu) at 14:30, 18:30 and 20:00, 8 students each; Set 2 (Mon, Wed, Sat)
-- at the same time shows once Set 1 at that time is full.
--
-- submit_registration is otherwise as in 20261204_web_class_start_time_only.sql.

alter table public.web_classes drop constraint web_classes_category_check;
alter table public.web_classes add constraint web_classes_category_check check (category in ('tajweed', 'hifz', 'foundation', 'ssc'));
alter table public.web_classes
  add column if not exists capacity smallint check (capacity > 0),
  add column if not exists opens_after uuid references public.web_classes(id) on delete set null;

alter table public.registration_forms drop constraint registration_forms_form_check;
alter table public.registration_forms add constraint registration_forms_form_check check (form in (
  'all', 'tajweed', 'hifz', 'foundation',
  'hifz-school', 'hifz-adults', 'tajweed-school', 'tajweed-adults', 'foundation-school', 'foundation-adults',
  'ssc-school'
));
insert into public.registration_forms (form, is_open) values ('ssc-school', true) on conflict (form) do nothing;

alter table public.class_registrations
  add column if not exists grade smallint check (grade between 1 and 12),
  add column if not exists reading_level text check (reading_level in ('reads', 'learning'));
create index if not exists class_registrations_web_class_idx on public.class_registrations (web_class_id) where status <> 'rejected';

-- Sign-ups that hold a place in a website class time.
create or replace function public.web_class_taken(p_id uuid)
returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::integer from class_registrations where web_class_id = p_id and status <> 'rejected';
$$;
revoke all on function public.web_class_taken(uuid) from public, anon;
grant execute on function public.web_class_taken(uuid) to authenticated;

-- Has room: shown and not full.
create or replace function public.web_class_has_room(w public.web_classes)
returns boolean
language sql stable security definer set search_path = public as $$
  select w.is_open and (w.capacity is null or public.web_class_taken(w.id) < w.capacity);
$$;
revoke all on function public.web_class_has_room(public.web_classes) from public, anon;

create or replace function public.public_class_times()
returns table (id uuid, category text, age_group text, days jsonb, start_time text, end_time text, registration_fee numeric, monthly_fee numeric, note text)
language sql stable security definer set search_path = public as $$
  select w.id, w.category, w.age_group, w.days, w.start_time, w.end_time, w.registration_fee, w.monthly_fee, w.note
  from public.web_classes w
  where public.web_class_has_room(w)
    and not exists (select 1 from public.web_classes p where p.id = w.opens_after and public.web_class_has_room(p))
  order by w.start_time, w.days::text;
$$;
grant execute on function public.public_class_times() to anon, authenticated;

drop function if exists public.submit_registration(text, uuid, text, text, smallint, text, text, text, boolean);

create function public.submit_registration(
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
  -- Locked, so two sign-ups can't both take the last place.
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
  insert into class_registrations (web_class_id, form, category, registration_fee, monthly_fee, class_label, name, nic, age, atoll_island, viber, slip_path, rules_agreed_at, grade, reading_level)
  values (
    w.id, p_form, w.category, w.registration_fee, w.monthly_fee,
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
revoke all on function public.submit_registration(text, uuid, text, text, smallint, text, text, text, boolean, smallint, text) from public;
grant execute on function public.submit_registration(text, uuid, text, text, smallint, text, text, text, boolean, smallint, text) to anon, authenticated, service_role;

-- The SSC class times: Set 1 Sun, Tue, Thu; Set 2 Mon, Wed, Sat at the same
-- time once Set 1 is full. 100 registration, 500 a month, 8 students each.
with set1 as (
  insert into public.web_classes (category, age_group, days, start_time, registration_fee, monthly_fee, capacity)
  select 'ssc', 'children', '["Sun","Tue","Thu"]'::jsonb, t, 100, 500, 8
  from unnest(array['14:30', '18:30', '20:00']) t
  where not exists (select 1 from public.web_classes where category = 'ssc')
  returning id, start_time
)
insert into public.web_classes (category, age_group, days, start_time, registration_fee, monthly_fee, capacity, opens_after)
select 'ssc', 'children', '["Mon","Wed","Sat"]'::jsonb, s.start_time, 100, 500, 8, s.id from set1 s;

notify pgrst, 'reload schema';
