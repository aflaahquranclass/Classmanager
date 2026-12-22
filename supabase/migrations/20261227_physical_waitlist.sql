-- Waiting list for the physical classes: when a physical time is full (its
-- capacity reached), the physical form still shows it, marked full, and the
-- visitor can put their name on its waiting list without paying the
-- registration fee (no slip). A waiting-list entry is a class registration
-- with status 'waitlist' and no slip; it doesn't take a place. The admin
-- sees it under Registrations → Applications → Waiting list and accepts it
-- when a place opens.

alter table public.class_registrations drop constraint class_registrations_status_check;
alter table public.class_registrations add constraint class_registrations_status_check
  check (status = any (array['pending', 'accepted', 'rejected', 'waitlist']));
alter table public.class_registrations alter column slip_path drop not null;
alter table public.class_registrations add constraint class_registrations_slip_check
  check (slip_path is not null or status = 'waitlist' or registration_fee is null);

-- Places taken: waiting or accepted (not the waiting list).
create or replace function public.web_class_taken(p_id uuid)
 returns integer
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select count(*)::integer from class_registrations where web_class_id = p_id and status in ('pending', 'accepted');
$function$;

-- As before, and full physical times too (is_full), for their waiting list.
drop function public.public_class_times();
create function public.public_class_times()
 returns table(id uuid, category text, age_group text, days jsonb, start_time text, end_time text, registration_fee numeric, monthly_fee numeric, note text, reading_level text, mode text, is_full boolean)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select w.id, w.category, w.age_group, w.days, w.start_time, w.end_time, w.registration_fee, w.monthly_fee, w.note, w.reading_level, w.mode,
         not public.web_class_has_room(w)
  from public.web_classes w
  where w.is_open and (
    (public.web_class_has_room(w)
      and not exists (select 1 from public.web_classes p where p.id = w.opens_after and public.web_class_has_room(p)))
    or (w.mode = 'physical' and not public.web_class_has_room(w))
  )
  order by w.start_time, w.days::text;
$function$;
grant execute on function public.public_class_times() to anon, authenticated, service_role;

-- Puts a visitor on a full physical time's waiting list: no slip, no fee.
create or replace function public.join_waitlist(p_form text, p_class_id uuid, p_name text, p_nic text, p_age smallint, p_atoll_island text, p_viber text, p_agreed boolean default false)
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
  select * into w from web_classes where id = p_class_id and is_open and mode = 'physical'
    and (p_form = 'physical' or p_form = category || '-' || case age_group when 'children' then 'school' else 'adults' end)
    for update;
  if not found then
    raise exception 'class is not open for registration' using errcode = 'P0001';
  end if;
  if public.web_class_has_room(w) then
    raise exception 'class has room' using errcode = 'P0001';
  end if;
  if w.category = 'hifz' and p_agreed is not true then
    raise exception 'rules agreement missing' using errcode = 'P0001';
  end if;
  if (w.age_group = 'children' and p_age > 15) or (w.age_group = 'adults' and p_age < 16) then
    raise exception 'age does not fit this class' using errcode = 'P0001';
  end if;
  if exists (select 1 from class_registrations where upper(btrim(nic)) = upper(btrim(p_nic))
             and (status = 'pending' or (status = 'waitlist' and web_class_id = w.id))) then
    raise exception 'registration already waiting for this ID card' using errcode = 'P0001';
  end if;
  if (select count(*) from class_registrations where created_at > now() - interval '1 hour') >= 30 then
    raise exception 'too many registrations, try again later' using errcode = 'P0001';
  end if;
  insert into class_registrations (web_class_id, form, category, mode, status, registration_fee, monthly_fee, class_label, name, nic, age, atoll_island, viber, slip_path, rules_agreed_at)
  values (
    w.id, p_form, w.category, w.mode, 'waitlist', null, w.monthly_fee,
    case w.category when 'tajweed' then 'Tajweed (Tilawa)' when 'akurufili' then 'Akuru fili' else initcap(w.category) end
      || ' · ' || case when w.age_group = 'children' then 'School students (15 and under)' else 'Adults (16+)' end
      || ' · ' || (select string_agg(d, ', ') from jsonb_array_elements_text(w.days) d)
      || ' ' || w.start_time || coalesce('–' || w.end_time, ''),
    btrim(p_name), upper(btrim(p_nic)), p_age, btrim(p_atoll_island), btrim(p_viber), null,
    case when p_agreed is true then now() end
  );
end;
$function$;
revoke execute on function public.join_waitlist(text, uuid, text, text, smallint, text, text, boolean) from public;
grant execute on function public.join_waitlist(text, uuid, text, text, smallint, text, text, boolean) to anon, authenticated, service_role;

-- The admins' alert says when it is a waiting-list entry.
create or replace function public.alert_admins_new_registration()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  perform alert_admins(
    case when new.status = 'waitlist' then 'New waiting list entry' else 'New class registration' end,
    new.name || ' (age ' || new.age || ', ' || new.atoll_island || ') '
      || case when new.status = 'waitlist' then 'joined the waiting list for ' else 'registered for ' end
      || new.class_label || '. Check it under Registrations.',
    case when new.status = 'waitlist' then 'Waiting list — ' else 'Registration — ' end || new.name
  );
  return null;
end;
$function$;
