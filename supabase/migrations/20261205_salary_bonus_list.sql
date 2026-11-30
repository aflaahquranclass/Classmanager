-- Finance → Salaries: a teacher can get more than one bonus in a month, each
-- with its own reason. `bonuses` holds them as [{ "amount": 50, "note": "…" }].
-- `bonus` stays as their total (and `bonus_note` their reasons joined) so the
-- older single-bonus rows keep working.

alter table public.teacher_salary_adjustments
  add column if not exists bonuses jsonb not null default '[]'::jsonb;

update public.teacher_salary_adjustments
  set bonuses = jsonb_build_array(jsonb_build_object('amount', bonus, 'note', coalesce(bonus_note, '')))
  where bonus <> 0 and bonuses = '[]'::jsonb;
