-- The workshop review form for the Digital Hunaru workshops
-- (quran-materials-2026-12): one more answer, which workshop the person
-- attended (worksheets | ppt | both; the choices' keys in
-- src/workshops/workshops.js). Required for that workshop only; it stays
-- empty for the others. The rest of submit_workshop_review is as in
-- 20261126_workshop_reviews.sql. The questions' wording is in
-- src/workshops/reviewQuestions.js.
--
-- The old function is dropped first, so the API doesn't see two of them. The
-- form's calls without p_attended still work.

begin;

alter table public.workshop_reviews
  add column if not exists attended text check (attended in ('worksheets', 'ppt', 'both'));

drop function if exists public.submit_workshop_review(text, text, text, text, text, text, text, text, text);

create or replace function public.submit_workshop_review(
  p_key text,
  p_topics text, p_flow text, p_presenter text, p_presentation text, p_length text,
  p_next_workshop text, p_next_topic text, p_comment text, p_attended text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  w text;
begin
  select workshop into w from public.workshop_review_form_settings where id = 1 and is_open and form_key = p_key;
  if w is null then
    raise exception 'review form link is closed or invalid' using errcode = 'P0001';
  end if;
  if w = 'quran-materials-2026-12' and p_attended is null then
    raise exception 'workshop attended is missing' using errcode = 'P0001';
  end if;
  -- At most 120 answers an hour from the whole site, against floods.
  if (select count(*) from workshop_reviews where created_at > now() - interval '1 hour') >= 120 then
    raise exception 'too many reviews' using errcode = 'P0001';
  end if;
  insert into public.workshop_reviews (workshop, topics, flow, presenter, presentation, length, next_workshop, next_topic, comment, attended)
  values (w, p_topics, p_flow, p_presenter, p_presentation, p_length,
    p_next_workshop, nullif(btrim(p_next_topic), ''), btrim(p_comment),
    case when w = 'quran-materials-2026-12' then p_attended end);
end;
$$;

grant execute on function public.submit_workshop_review(text, text, text, text, text, text, text, text, text, text) to anon, authenticated;

commit;
