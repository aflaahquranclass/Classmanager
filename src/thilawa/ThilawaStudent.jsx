// Student portal: Thilawa (reading the Quran by looking). Each screen has one
// job: Progress (levels, Khatam, lessons, the teacher's notes), the reading
// the teacher set (ticked when done) and free reading. The class Mushaf is
// the Class page (ClassThilawa.jsx); the dashboard is ThilawaHome.jsx.
// Uses the .hz-* styles from HifzTracker.jsx plus the .th-* styles below.

import { useState, useEffect } from "react";
import { useBackLayer } from "../useBackNav.js";
import { AudioLines, Gauge, StickyNote, ListChecks, BookMarked, CheckCircle2, ChevronLeft, ChevronRight, Trophy, ArrowRight, Circle, CalendarDays, Highlighter, BookOpen, Clock } from "lucide-react";
import MushafPage, { MushafPresent, MushafPager } from "./MushafPage.jsx";
import { SURAHS, JUZ_START_PAGES } from "../hifz/quran.js";
import SurahSelect from "../hifz/SurahSelect.jsx";
import { TOTAL_PAGES, describePages, pageLabel, pagesIn, levelLabel, pagesWithMarks, mistakeCategory, mistakeColors } from "./engine.js";
import { LetterChips } from "./LettersPanel.jsx";
import { markPageRead, unmarkPage, completeAssignment, reopenAssignment } from "./service.js";
import { usePortalLang } from "../portalLang.jsx";

export const fmtDate = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export const THILAWA_HADITH = {
  short: "Every letter I read is a reward, multiplied by ten",
  text: "Whoever reads a letter from the Book of Allah receives a reward for it, and the reward is multiplied by ten. I do not say that Alif-Lam-Mim is one letter: Alif is a letter, Lam is a letter and Mim is a letter.",
  source: "( Sunan at-Tirmidhi 2910 )",
};

export const thilawaCss = () => `
  .th-levels { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 14px; }
  .th-level { background: #F7FAFD; border: 1px solid #E1EDF8; border-radius: 14px; padding: 14px; display: flex; flex-direction: column; gap: 8px; }
  .th-level-head { display: flex; align-items: center; gap: 10px; }
  .th-level-head svg { color: #176FD1; flex-shrink: 0; }
  .th-level-head strong { flex: 1; color: #123B67; font-size: 15px; }
  .th-level-val { font-size: 22px; font-weight: 700; color: #1452A8; }
  .th-level-word { font-size: 13px; font-weight: 700; color: #1D5FA8; }
  .th-up { color: #1E8A5A; font-size: 12px; font-weight: 700; }
  .th-down { color: #A5432C; font-size: 12px; font-weight: 700; }
  .th-bar-tajweed > div { background: linear-gradient(90deg, #6A3FA0, #9C6ADE 55%, #C9A8F0); }
  .th-bar-fluency > div { background: linear-gradient(90deg, #0F7A78, #18A9BD 55%, #7FE0D0); }
  .th-notes { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 10px; }
  .th-notes li { background: #FFFBF0; border: 1px solid #F1E0B0; border-radius: 12px; padding: 12px 14px; color: #123B67; font-size: 15px; line-height: 1.5; white-space: pre-wrap; }
  .th-notes small { display: block; margin-top: 6px; color: #8A6A22; font-size: 12px; }
  .th-list { display: flex; flex-direction: column; gap: 12px; }
  .th-item { border: 1px solid #DCEBF8; border-radius: 16px; padding: 14px 16px; background: #FFFFFF; display: flex; gap: 12px; align-items: flex-start; }
  .th-item-done { background: linear-gradient(160deg, #ECFAF4, #FFFFFF 60%); border-color: #9FD9BE; }
  .th-tick { flex-shrink: 0; width: 44px; height: 44px; border-radius: 12px; border: 2px solid #BBDCF0; background: #FFFFFF; color: #8FADC0; display: flex; align-items: center; justify-content: center; cursor: pointer; }
  .th-tick[aria-pressed="true"] { background: #1E8A5A; border-color: #1E8A5A; color: #FFFFFF; }
  .th-tick:disabled { opacity: 0.55; cursor: default; }
  .th-tick:focus-visible { outline: 2px solid #176FD1; outline-offset: 2px; }
  .th-item-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
  .th-item-title { font-weight: 700; color: #123B67; font-size: 16px; }
  .th-instr { color: #123B67; font-size: 14px; background: #F3F8FD; border-radius: 10px; padding: 8px 10px; white-space: pre-wrap; }
  .th-meta { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; font-size: 13px; color: #567493; }
  .th-due-late { color: #A5432C; font-weight: 700; }
  .th-reader { display: flex; flex-direction: column; gap: 12px; }
  .th-reader-nav { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .th-reader-title { text-align: center; font-weight: 700; color: #123B67; font-size: 15px; flex: 1; min-width: 0; }
  .th-reader-title small { display: block; font-weight: 400; color: #567493; font-size: 13px; }
  .th-read-btn { width: 100%; }
  .th-out { color: #8A5A00; font-weight: 600; }
  .hz-btn.th-back { min-height: 0; padding: 0 4px; font-size: 13px; }
  .th-read-done { background: #1E8A5A !important; box-shadow: 0 8px 18px rgba(30,138,90,0.25) !important; }
  .th-pick { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-top: 12px; }
  .th-today { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
  .th-today span { background: #DDF5E9; color: #156B45; border-radius: 999px; padding: 3px 10px; font-size: 12px; font-weight: 700; }
  .th-khatam { display: flex; align-items: baseline; gap: 10px; margin-bottom: 8px; }
  .th-khatam b { font-size: 28px; color: #1452A8; }
  .th-khatam span { font-size: 14px; color: #567493; }
  .th-lessons { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; }
  .th-lessons li { display: flex; align-items: center; gap: 12px; padding: 10px 2px; border-top: 1px solid #EEF3F8; }
  .th-lessons li:first-child { border-top: none; }
  .th-lesson-date { flex-shrink: 0; width: 96px; font-size: 13px; color: #567493; }
  .th-lessons li > div { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .th-lessons b { font-size: 15px; color: #123B67; overflow-wrap: anywhere; }
  .th-lesson-letters { font: 600 16px/1.4 "Noto Naskh Arabic", "Geeza Pro", serif; color: #E8650A; }
  .th-badge-words { background: #FCE4E4; color: #B23B3B; display: inline-flex; align-items: center; gap: 4px; }
  .th-hadith { background: linear-gradient(135deg, #FFFBF0, #FFFFFF); border: 1px solid #F1E0B0; border-radius: 14px; padding: 14px 16px; color: #5C4410; font-size: 14px; line-height: 1.6; }
  .th-hadith b { display: block; color: #7A5410; margin-bottom: 4px; }
  @media (max-width: 520px) {
    .th-pick { grid-template-columns: 1fr; }
    /* Phones: the Read / Open button drops under the text instead of squeezing the teacher's instructions into a thin column. */
    .th-item { flex-wrap: wrap; }
    .th-item-body { flex: 1 1 180px; }
    .th-tick ~ .hz-btn { margin-left: 56px; }
    .th-reader-card { padding: 12px 6px; }
    .th-reader-card > .hz-row, .th-reader-card > .th-instr, .th-reader-card > .hz-error { margin-left: 8px !important; margin-right: 8px !important; }
    .th-reader .mp-page { padding: 4% 2.5% 2%; border-radius: 10px; }
    .th-reader-nav .hz-btn span { display: none; }
  }
`;

// One teacher-set level (0–100) with its bar.
export function LevelMeter({ kind, value, change = 0 }) {
  const { t } = usePortalLang();
  const info = kind === "tajweed" ? { title: t("Tajweed"), Icon: AudioLines } : { title: t("Reading fluency"), Icon: Gauge };
  const pct = value ?? 0;
  return (
    <div className="th-level">
      <div className="th-level-head">
        <info.Icon size={22} aria-hidden="true" />
        <strong>{info.title}</strong>
        <span className="th-level-val">{value == null ? "—" : `${value}%`}</span>
      </div>
      <div className={`hz-bar th-bar-${kind}`} role="progressbar" aria-label={t("{name} level", { name: info.title })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><div style={{ width: `${pct}%` }} /></div>
      <div className="hz-row">
        <span className="th-level-word">{t(levelLabel(value))}</span>
        {change > 0 && <span className="th-up">▲ {t("{n} since last time", { n: change })}</span>}
        {change < 0 && <span className="th-down">▼ {t("{n} since last time", { n: -change })}</span>}
      </div>
    </div>
  );
}

// ---------- progress ----------
// The student's progress, with no Mushaf (the Class page has it): their
// Tajweed and fluency levels, how far through the Quran their reading is
// (Khatam), their lessons with the teacher, and all of the teacher's notes.

export function ThilawaTracker({ data }) {
  const { t, q, date } = usePortalLang();
  if (!data) return <div className="hz"><div className="hz-card hz-muted">{t("Loading your Thilawa…")}</div></div>;
  const { levels, notes, progress, counts, lessons } = data;
  const last = levels.latest;
  const wordsIn = (l) => data.mistakes.filter((m) => m.assignmentId === l.id && !m.correctedAt);
  return (
    <div className="hz">
      <section className="hz-card" aria-label={t("Tajweed and fluency levels")}>
        <h2 className="hz-h2"><Trophy size={22} aria-hidden="true" />{t("My Levels")}</h2>
        <div className="th-levels">
          <LevelMeter kind="tajweed" value={last?.tajweed} change={levels.tajweedChange} />
          <LevelMeter kind="fluency" value={last?.fluency} change={levels.fluencyChange} />
        </div>
        {last && <p className="hz-muted" style={{ marginBottom: 0 }}>{date(last.assessedOn)}{last.comment && <> · “{last.comment}”</>}</p>}
      </section>

      <section className="hz-card" aria-label={t("Khatam")}>
        <h2 className="hz-h2"><BookMarked size={22} aria-hidden="true" />{t("Khatam")}{progress.khatams > 0 && <span className="hz-muted" style={{ fontWeight: 400 }}>· {t("{n} done", { n: progress.khatams })}</span>}</h2>
        <div className="th-khatam">
          <b>{progress.percent}%</b>
          <span>{t("{n} of {total} pages", { n: progress.count, total: TOTAL_PAGES })}</span>
        </div>
        <div className="hz-bar" role="progressbar" aria-label={t("Khatam")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent}><div style={{ width: `${progress.percent}%` }} /></div>
        <div className="th-meta" style={{ marginTop: 10 }}>
          <span>{t(counts.surahs === 1 ? "{n} surah" : "{n} surahs", { n: counts.surahs })}</span>
          <span>{t("{n} juz", { n: counts.juz })}</span>
        </div>
      </section>

      {lessons.length > 0 && (
        <section className="hz-card" aria-label={t("Lessons with your teacher")}>
          <h2 className="hz-h2"><BookOpen size={22} aria-hidden="true" />{t("Lessons")}</h2>
          <ul className="th-lessons">
            {lessons.map((l) => {
              const n = wordsIn(l).length;
              return (
                <li key={l.id}>
                  <span className="th-lesson-date">{date(l.checkedAt || l.createdAt)}</span>
                  <div>
                    <b>{l.instructions || q(describePages(l.fromPage, l.toPage).split(" · ")[0])}</b>
                    {l.letters?.length > 0 && <span className="th-lesson-letters" lang="ar">{l.letters.join(" ")}</span>}
                  </div>
                  {l.checkedAt
                    ? (n ? <span className="hz-badge th-badge-words"><Highlighter size={12} aria-hidden="true" /> {n}</span>
                      : <span className="hz-badge hz-badge-completed"><CheckCircle2 size={12} aria-hidden="true" /> {t("MashaAllah")}</span>)
                    : <span className="hz-badge hz-badge-pending">{t("In class")}</span>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {notes.length > 0 && (
        <section className="hz-card" aria-label={t("Teacher's notes")}>
          <h2 className="hz-h2"><StickyNote size={22} aria-hidden="true" />{t("Teacher's Notes")}</h2>
          <ul className="th-notes">
            {notes.map((n) => <li key={n.id} dir="auto">{n.body}<small>{date(n.createdAt)}</small></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}

// ---------- page reader ----------

// The Madinah Mushaf one page at a time. It opens on `page` and turns freely
// through the whole Mushaf; `from`–`to` is the part being read (counted in the
// title, with a way back when the reader goes past it). With onTick/onUntick each page can be
// ticked as read today. `header` goes above the page.
export function Reader({ from, to, page, onPage, readToday, onTick, onUntick, busy, footer, marks = [], letters = [], header = null, ayahMarks = null }) {
  const { t, q } = usePortalLang();
  const read = readToday?.has(page);
  // Like a printed Mushaf: the next page is to the left.
  const next = () => { if (page < TOTAL_PAGES) onPage(page + 1); };
  const prev = () => { if (page > 1) onPage(page - 1); };
  useEffect(() => { window.scrollTo?.({ top: 0, behavior: "smooth" }); }, [page]);
  const whole = from <= 1 && to >= TOTAL_PAGES;
  const inPart = page >= from && page <= to;
  return (
    <MushafPresent page={page} onNext={page < TOTAL_PAGES ? next : null} onPrev={page > 1 ? prev : null}><div className="th-reader">
      {header}
      <div className="th-reader-nav">
        <button className="hz-btn hz-btn-outline" disabled={page >= TOTAL_PAGES} onClick={next} aria-label={t("Next page")}><ChevronLeft size={18} aria-hidden="true" /><span>{t("Next")}</span></button>
        <div className="th-reader-title">{q(pageLabel(page))}
          {!whole && <small>{inPart
            ? (to > from ? t("Page {n} of {total} of the reading", { n: page - from + 1, total: to - from + 1 }) : t("The reading's page"))
            : <span className="th-out">{t("Past the reading")} · <button type="button" className="hz-btn hz-btn-ghost th-back" onClick={() => onPage(from)}>{t("back to page {n}", { n: from })}</button></span>}</small>}
        </div>
        <button className="hz-btn hz-btn-outline" disabled={page <= 1} onClick={prev} aria-label={t("Previous page")}><span>{t("Previous")}</span><ChevronRight size={18} aria-hidden="true" /></button>
      </div>
      <MushafPager page={page} onNext={page < TOTAL_PAGES ? next : null} onPrev={page > 1 ? prev : null}>
        {(p) => <MushafPage page={p} marks={marks} letters={letters} ayahMarks={ayahMarks} />}
      </MushafPager>
      {onTick && (read
        ? <button className="hz-btn hz-btn-primary th-read-btn th-read-done" disabled={busy} onClick={() => onUntick(page)} title={t("Tap to undo")}><CheckCircle2 size={18} aria-hidden="true" />{t("Read today · tap to undo")}</button>
        : <button className="hz-btn hz-btn-primary th-read-btn" disabled={busy} onClick={() => onTick(page)}><Circle size={18} aria-hidden="true" />{t("I've read this page")}</button>)}
      {footer}
    </div></MushafPresent>
  );
}

// Runs a save, then reloads; shows the error if it fails.
function useAction(refresh) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (fn) => {
    setBusy(true);
    setError("");
    try { await fn(); await refresh(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  return { busy, error, run };
}

// ---------- teacher's set reading ----------

export function AssignedReading({ repo, data, refresh }) {
  const { t, q, date } = usePortalLang();
  const { busy, error, run } = useAction(refresh);
  const [open, setOpen] = useState(null); // assignment being read
  const [page, setPage] = useState(1);
  useBackLayer(!!open, () => setOpen(null), "thilawa-reading");
  if (!data) return <div className="hz"><div className="hz-card hz-muted">{t("Loading…")}</div></div>;
  const { assignments, today, reading } = data;
  const toggle = (a) => run(() => (a.completedAt ? reopenAssignment(repo, a, reading) : completeAssignment(repo, a, today)));

  const marksOf = (a) => data.mistakes.filter((m) => m.assignmentId === a.id && !m.correctedAt && !m.tickedAt);
  const listenedLabel = (a) => {
    const n = data.mistakes.filter((m) => m.assignmentId === a.id && !m.correctedAt).length;
    return `${t("Teacher listened")} · ${n ? t(n === 1 ? "{n} word to correct" : "{n} words to correct", { n }) : t("no corrections")}`;
  };
  if (open) {
    const a = [...assignments, ...data.lessons].find((x) => x.id === open) || null;
    if (!a) { setOpen(null); return null; }
    const lesson = a.kind === "lesson";
    return (
      <div className="hz">
        <section className="hz-card th-reader-card" aria-label={t("Reading from your teacher")}>
          <div className="hz-row" style={{ marginBottom: 10 }}>
            <h2 className="hz-h2" style={{ margin: 0 }}><ListChecks size={22} aria-hidden="true" />{lesson ? `${t("Lesson")} · ` : ""}{q(describePages(a.fromPage, a.toPage))}</h2>
            <button className="hz-btn hz-btn-ghost" onClick={() => setOpen(null)}><ChevronLeft size={18} aria-hidden="true" />{t("All readings")}</button>
          </div>
          {a.instructions && <div className="th-instr" style={{ marginBottom: 12 }} dir="auto">{a.instructions}</div>}
          <LetterChips letters={a.letters} style={{ marginBottom: 12 }} inMushaf />
          {error && <div className="hz-error" role="alert" style={{ marginBottom: 12 }}>{error}</div>}
          {a.checkedAt && <div className="hz-muted" style={{ marginBottom: 10 }}><Highlighter size={14} aria-hidden="true" /> {listenedLabel(a)}. {t("Marked words are highlighted.")}</div>}
          <Reader from={a.fromPage} to={a.toPage} page={page} onPage={setPage} marks={marksOf(a)} letters={a.letters}
            footer={lesson ? null : a.completedAt
              ? <button className="hz-btn hz-btn-primary th-read-btn th-read-done" disabled={busy} onClick={() => toggle(a)}><CheckCircle2 size={18} aria-hidden="true" />{t("Done · tap to undo")}</button>
              : <button className="hz-btn hz-btn-primary th-read-btn" disabled={busy} onClick={() => toggle(a)}><CheckCircle2 size={18} aria-hidden="true" />{t("I've finished this reading")}</button>} />
        </section>
      </div>
    );
  }

  return (
    <div className="hz">
      <section className="hz-card" aria-label={t("Reading from your teacher")}>
        <h2 className="hz-h2"><ListChecks size={22} aria-hidden="true" />{t("Teacher's Reading")}</h2>
        {error && <div className="hz-error" role="alert" style={{ marginBottom: 12 }}>{error}</div>}
        {assignments.length === 0 ? <p className="hz-muted" style={{ margin: 0 }}>{t("Your teacher hasn't set any reading yet.")}</p> : (
          <div className="th-list">
            {assignments.map((a) => {
              const late = !a.completedAt && a.dueDate && a.dueDate < today;
              return (
                <article key={a.id} className={`th-item ${a.completedAt ? "th-item-done" : ""}`}>
                  <button className="th-tick" aria-pressed={!!a.completedAt} disabled={busy} onClick={() => toggle(a)}
                    aria-label={a.completedAt ? t("Untick {reading}", { reading: q(describePages(a.fromPage, a.toPage)) }) : t("Tick {reading} as read", { reading: q(describePages(a.fromPage, a.toPage)) })}>
                    <CheckCircle2 size={22} aria-hidden="true" />
                  </button>
                  <div className="th-item-body">
                    <span className="th-item-title">{q(describePages(a.fromPage, a.toPage))}</span>
                    {a.instructions && <div className="th-instr" dir="auto">{a.instructions}</div>}
                    <LetterChips letters={a.letters} />
                    <div className="th-meta">
                      <span>{t(a.toPage === a.fromPage ? "{n} page" : "{n} pages", { n: a.toPage - a.fromPage + 1 })}</span>
                      {a.dueDate && <span className={late ? "th-due-late" : undefined}><CalendarDays size={13} aria-hidden="true" /> {t(late ? "Was due {date}" : "Due {date}", { date: date(a.dueDate) })}</span>}
                      {a.completedAt && <span className="hz-badge hz-badge-completed">{t("Done {date}", { date: date(a.completedAt) })}</span>}
                      {a.completedAt && (a.checkedAt
                        ? <span className="hz-badge hz-badge-empty"><Highlighter size={12} aria-hidden="true" /> {listenedLabel(a)}</span>
                        : <span className="hz-badge hz-badge-pending"><Clock size={12} aria-hidden="true" /> {t("Waiting for your teacher to listen")}</span>)}
                    </div>
                  </div>
                  <button className="hz-btn hz-btn-outline" onClick={() => { setOpen(a.id); setPage(a.fromPage); }}>{t("Read")}</button>
                </article>
              );
            })}
          </div>
        )}
      </section>

    </div>
  );
}

// ---------- free reading ----------

export function FreeReading({ repo, data, refresh }) {
  const { t } = usePortalLang();
  const { busy, error, run } = useAction(refresh);
  const [page, setPage] = useState(null);
  useEffect(() => { if (data && page == null) setPage(data.nextFreePage); }, [data, page]);
  if (!data || page == null) return <div className="hz"><div className="hz-card hz-muted">{t("Loading…")}</div></div>;
  const { today, readToday, reading } = data;
  const surahIndex = SURAHS.reduce((found, s, i) => (s.startPage <= page ? i : found), 0);
  const juz = JUZ_START_PAGES.reduce((found, p, i) => (p <= page ? i + 1 : found), 1);
  const tick = (p) => run(async () => {
    await markPageRead(repo, p, today);
    if (p < TOTAL_PAGES) setPage(p + 1);
  });
  const untick = (p) => run(() => unmarkPage(repo, reading, p, today));
  const todayPages = [...readToday].sort((a, b) => a - b);

  return (
    <div className="hz">
      <section className="hz-card" aria-label={t("Choose where to read")}>
        <h2 className="hz-h2"><BookMarked size={22} aria-hidden="true" />{t("Free Reading")}</h2>
        <p className="hz-muted" style={{ margin: 0 }}>{t("Read anywhere you like, and tick each page you read.")}</p>
        <div className="th-pick">
          <div className="hz-field" style={{ marginTop: 0 }}><label htmlFor="th-free-surah">{t("Surah")}</label>
            <SurahSelect id="th-free-surah" value={SURAHS[surahIndex].number} onChange={(n) => setPage(SURAHS[n - 1].startPage)} />
          </div>
          <label className="hz-field" style={{ marginTop: 0 }}><span>{t("Juz")}</span>
            <select className="hz-select" value={juz} onChange={(e) => setPage(JUZ_START_PAGES[+e.target.value - 1])}>
              {JUZ_START_PAGES.map((p, i) => <option key={i} value={i + 1}>{t("Juz {n}", { n: i + 1 })}</option>)}
            </select>
          </label>
          <label className="hz-field" style={{ marginTop: 0 }}><span>{t("Page")}</span>
            <select className="hz-select" value={page} onChange={(e) => setPage(+e.target.value)}>
              {pagesIn(1, TOTAL_PAGES).map((p) => <option key={p} value={p}>{t("Page {n}", { n: p })}</option>)}
            </select>
          </label>
        </div>
        {page !== data.nextFreePage && <button className="hz-btn hz-btn-ghost" style={{ marginTop: 8 }} onClick={() => setPage(data.nextFreePage)}>{t("Carry on from page {n}", { n: data.nextFreePage })}</button>}
        {todayPages.length > 0 && <div className="th-today" aria-label={t("Pages read today")}>{todayPages.map((p) => <span key={p}>{t("p. {n}", { n: p })}</span>)}</div>}
      </section>
      <section className="hz-card th-reader-card" aria-label={t("Page {n}", { n: page })}>
        {error && <div className="hz-error" role="alert" style={{ marginBottom: 12 }}>{error}</div>}
        <Reader from={1} to={TOTAL_PAGES} page={page} onPage={setPage} readToday={readToday} onTick={tick} onUntick={untick} busy={busy} />
      </section>
    </div>
  );
}
