-- Loans the physical classes (the partnership of Haathim Abdul Rahmaan and
-- Aalim Khaaid) borrow, and their repayments. Each partner owes half of what
-- is left to repay (src/partnership.js). Admin → Finance → Physical →
-- Partnership. Admins only.

create table if not exists public.partnership_loans (
  id uuid primary key default gen_random_uuid(),
  lender text not null check (char_length(btrim(lender)) between 1 and 120),
  description text check (char_length(description) <= 300),
  amount numeric not null check (amount > 0),
  loan_date date not null,
  created_at timestamptz not null default now()
);

create table if not exists public.partnership_loan_repayments (
  id uuid primary key default gen_random_uuid(),
  loan_id uuid not null references public.partnership_loans(id) on delete cascade,
  amount numeric not null check (amount > 0),
  paid_date date not null,
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists partnership_loan_repayments_loan_idx on public.partnership_loan_repayments (loan_id);

alter table public.partnership_loans enable row level security;
alter table public.partnership_loan_repayments enable row level security;
create policy "partnership_loans: admins" on public.partnership_loans for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "partnership_loan_repayments: admins" on public.partnership_loan_repayments for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.partnership_loans, public.partnership_loan_repayments from anon;
grant select, insert, update, delete on public.partnership_loans, public.partnership_loan_repayments to authenticated;
