-- Slip and bill uploads: allow files up to 20 MB (was 5 MB for slips, 10 MB
-- for bills). Big phone photos are still shrunk in the browser first.
update storage.buckets set file_size_limit = 20971520
where id in ('payment-slips', 'registration-slips', 'expense-bills');
