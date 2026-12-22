-- The physical classes' registration form (/register/physical): the visitor
-- chooses school students or adults, then the class, then one of its
-- physical times. School students: Akuru fili, Kalima, Thilawa (tajweed) and
-- Hifz; adults: Thilawa and Hifz. Akuru fili and Kalima are new class types,
-- physical only. The admin opens and closes the form under Admin →
-- Registrations → Form links (it starts closed until its times are added).

alter table public.web_classes drop constraint web_classes_category_check;
alter table public.web_classes add constraint web_classes_category_check
  check (category = any (array['tajweed', 'hifz', 'foundation', 'ssc', 'akurufili', 'kalima']));
alter table public.web_classes add constraint web_classes_physical_only_check
  check (category not in ('akurufili', 'kalima') or mode = 'physical');

alter table public.registration_forms drop constraint registration_forms_form_check;
alter table public.registration_forms add constraint registration_forms_form_check
  check (form = any (array['all', 'tajweed', 'hifz', 'foundation', 'hifz-school', 'hifz-adults', 'tajweed-school',
    'tajweed-adults', 'foundation-school', 'foundation-adults', 'ssc-school', 'physical']));
insert into public.registration_forms (form, is_open) values ('physical', false) on conflict (form) do nothing;

-- As before, and the physical form takes any physical time.
create or replace function public.submit_registration(p_form text, p_class_id uuid, p_name text, p_nic text, p_age smallint, p_atoll_island text, p_viber text, p_slip_path text, p_agreed boolean default false, p_grade smallint default null, p_level text default null)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  w web_classes;
begin
  if not exists (select 1 from registration_forms where form = p_form and is_open) then
    raise exception 'registration form is closed' using errcode = 'P0001';
  end if;
  select * into w from web_classes where id = p_class_id and is_open and (
    p_form = 'all' or p_form = category
    or p_form = category || '-' || case age_group when 'children' then 'school' else 'adults' end
    or (p_form = 'physical' and mode = 'physical')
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
    case w.category when 'tajweed' then 'Tajweed (Tilawa)' when 'ssc' then 'SSC Quran' when 'akurufili' then 'Akuru fili'
      else initcap(w.category) end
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
$function$;
