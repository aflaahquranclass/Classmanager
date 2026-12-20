-- Public expense form (aflaahqc.com/expense), like the registration form:
-- anyone with the link (teachers, staff) can send an expense they paid for the
-- class, with a photo / PDF of the bill. It waits as 'pending' until the admin
-- checks it under Admin → Finance → Expenses & income. Approving adds it to
-- the class expenses (class_expenses) of the month of its date.
--
-- Bills go into the private expense-bills bucket under new/: visitors can add
-- a file, never read it back. Visitors never read or write the table directly
-- — only through submit_expense, which checks every field.

create table public.expense_submissions (
  id uuid primary key default gen_random_uuid(),
  submitted_by text not null check (char_length(submitted_by) between 2 and 80),
  contact text not null check (contact ~ '^[+0-9 -]{7,20}$'),
  description text not null check (char_length(description) between 2 and 200),
  amount numeric not null check (amount > 0 and amount < 1000000),
  expense_date date not null,
  paid_to text check (char_length(paid_to) <= 120),
  payment_method text check (char_length(payment_method) <= 40),
  bill_number text check (char_length(bill_number) <= 60),
  bill_path text not null unique,
  notes text check (char_length(notes) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  admin_note text check (char_length(admin_note) <= 500),
  expense_id uuid references public.class_expenses(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index expense_submissions_idx on public.expense_submissions (status, created_at desc);

alter table public.expense_submissions enable row level security;
create policy "expense_submissions: admins" on public.expense_submissions for all
  to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- Bill uploads from the website: at most 60 an hour across all visitors.
create or replace function public.expense_bill_upload_allowed()
returns boolean
language sql stable security definer set search_path = public as $$
  select count(*) < 60 from storage.objects
  where bucket_id = 'expense-bills' and name like 'new/%' and created_at > now() - interval '1 hour';
$$;
revoke all on function public.expense_bill_upload_allowed() from public;
grant execute on function public.expense_bill_upload_allowed() to anon, authenticated;

create policy "expense-bills: anyone uploads under new" on storage.objects for insert
  to anon, authenticated with check (
    bucket_id = 'expense-bills'
    and (storage.foldername(name))[1] = 'new'
    and public.expense_bill_upload_allowed()
  );

create or replace function public.submit_expense(p_expense jsonb, p_bill_path text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_contact text := btrim(coalesce(p_expense->>'contact', ''));
  v_amount text := btrim(coalesce(p_expense->>'amount', ''));
  v_date text := btrim(coalesce(p_expense->>'expense_date', ''));
begin
  if char_length(btrim(coalesce(p_expense->>'submitted_by', ''))) not between 2 and 80
    or v_contact !~ '^[+0-9 -]{7,20}$'
    or char_length(btrim(coalesce(p_expense->>'description', ''))) not between 2 and 200
    or v_amount !~ '^\d{1,6}(\.\d{1,2})?$' or v_amount::numeric <= 0
    or v_date !~ '^\d{4}-\d{2}-\d{2}$'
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
  -- Against floods: 100 an hour from the whole site, 10 an hour from one number.
  if (select count(*) from expense_submissions where created_at > now() - interval '1 hour') >= 100 then
    raise exception 'too many expenses' using errcode = 'P0001';
  end if;
  if (select count(*) from expense_submissions
      where created_at > now() - interval '1 hour'
        and regexp_replace(contact, '[^0-9]', '', 'g') = regexp_replace(v_contact, '[^0-9]', '', 'g')) >= 10 then
    raise exception 'too many expenses' using errcode = 'P0001';
  end if;
  insert into expense_submissions (submitted_by, contact, description, amount, expense_date, paid_to, payment_method, bill_number, bill_path, notes)
  values (
    btrim(p_expense->>'submitted_by'), v_contact, btrim(p_expense->>'description'),
    v_amount::numeric, v_date::date,
    nullif(btrim(coalesce(p_expense->>'paid_to', '')), ''),
    nullif(btrim(coalesce(p_expense->>'payment_method', '')), ''),
    nullif(btrim(coalesce(p_expense->>'bill_number', '')), ''),
    p_bill_path,
    nullif(btrim(coalesce(p_expense->>'notes', '')), '')
  );
end;
$$;
revoke all on function public.submit_expense(jsonb, text) from public;
grant execute on function public.submit_expense(jsonb, text) to anon, authenticated;

-- Admin approves: the submission becomes a class expense in the month of its
-- date, keeping its bill. Returns the new class_expenses row.
create or replace function public.approve_expense_submission(p_id uuid)
returns public.class_expenses
language plpgsql security definer set search_path = public as $$
declare
  s expense_submissions;
  e class_expenses;
begin
  if not is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  select * into s from expense_submissions where id = p_id and status = 'pending' for update;
  if not found then
    raise exception 'this expense was already checked' using errcode = 'P0001';
  end if;
  insert into class_expenses (month, description, amount, expense_date, paid_to, payment_method, bill_number, bill_path, notes)
  values (to_char(s.expense_date, 'YYYY-MM'), s.description, s.amount, s.expense_date, s.paid_to, s.payment_method, s.bill_number, s.bill_path,
          trim(both ' ' from concat_ws(' · ', 'Sent by ' || s.submitted_by || ' (' || s.contact || ')', s.notes)))
  returning * into e;
  update expense_submissions set status = 'approved', expense_id = e.id, reviewed_at = now() where id = p_id;
  return e;
end;
$$;
revoke all on function public.approve_expense_submission(uuid) from public, anon;
grant execute on function public.approve_expense_submission(uuid) to authenticated;

-- A phone alert to the admins for each new expense sent from the website.
create or replace function public.alert_admins_new_expense()
returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  perform alert_admins(
    'New expense to check',
    new.submitted_by || ' sent an expense: ' || new.description || ' (MVR ' || new.amount || '). Check the bill.',
    'Expense — ' || new.submitted_by
  );
  return null;
end;
$$;
revoke all on function public.alert_admins_new_expense() from public, anon, authenticated;

drop trigger if exists alert_admins_new_expense on public.expense_submissions;
create trigger alert_admins_new_expense after insert on public.expense_submissions
  for each row execute function public.alert_admins_new_expense();
