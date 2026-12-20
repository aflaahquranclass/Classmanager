-- Expense record form (Admin → Finance → Expenses & income): each class
-- expense now keeps its details and a photo / PDF of the bill.
--   category        not used (the forms ask only for a description)
--   paid_to         shop or person paid
--   payment_method  Cash / Card / Transfer
--   bill_number     not used (the forms take only the bill photo / PDF)
--   bill_path       file in the private expense-bills bucket
--   notes           anything else
-- Older rows keep working: every new column is optional.

alter table public.class_expenses
  add column if not exists category text,
  add column if not exists paid_to text,
  add column if not exists payment_method text,
  add column if not exists bill_number text,
  add column if not exists bill_path text,
  add column if not exists notes text;

-- Bill images / PDFs, private, admins only. Files live under <month>/…
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('expense-bills', 'expense-bills', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do nothing;

create policy "expense-bills: admins upload" on storage.objects for insert
  to authenticated with check (bucket_id = 'expense-bills' and (select public.is_admin()));
create policy "expense-bills: admins view" on storage.objects for select
  to authenticated using (bucket_id = 'expense-bills' and (select public.is_admin()));
create policy "expense-bills: admins delete" on storage.objects for delete
  to authenticated using (bucket_id = 'expense-bills' and (select public.is_admin()));
