// Student portal → Holiday Plan: the Hifz and Muraja'ah plan the teacher set
// for a school holiday, shared out day by day (src/hifz/holidayPlan.js).
// The student sees only today's lessons, with a tick for each; a lesson not
// ticked by its day moves on to today, on top of today's own. The whole
// holiday isn't listed (too much to take in), but can be downloaded as a PDF to tick on paper.

import { useState, useEffect, useCallback, useMemo } from "react";
import { CalendarDays, Check, BookOpenText, RotateCw, Coffee, Download, PartyPopper } from "lucide-react";
import { TP } from "../shared.jsx";
import { usePortalLang } from "../portalLang.jsx";
import { maldivesToday } from "../dates.js";
import { schedule, describeLesson, surahNote, describeLines, toggleDone } from "./holidayPlan.js";

// The student's holiday plans that are on now, coming up, or ended in the
// last two weeks (newest first). null while loading; [] when none.
// Loaded again when the student comes back to the app or gets internet back,
// so a plan the teacher has just set shows without closing the app; a failed
// load keeps what was there. repo: src/hifz/holidayRepo.js.
export function useHolidayPlans(repo, studentIds) {
  const [plans, setPlans] = useState(null);
  const key = (studentIds || []).filter(Boolean).join(",");
  const load = useCallback(async () => {
    if (!repo || !key) { setPlans([]); return; }
    const since = new Date(Date.parse(`${maldivesToday()}T00:00:00Z`) - 14 * 86400000).toISOString().slice(0, 10);
    try { setPlans(await repo.list(key.split(","), { since })); } catch { setPlans((p) => p || []); }
  }, [repo, key]);
  useEffect(() => {
    load();
    const onShow = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("online", load);
    return () => { document.removeEventListener("visibilitychange", onShow); window.removeEventListener("online", load); };
  }, [load]);
  return [plans, load, setPlans];
}

// The plan to open first: the one on now, else the next one, else the latest.
export function pickPlan(plans, today) {
  if (!plans?.length) return null;
  return plans.find((p) => p.start_date <= today && p.end_date >= today)
    || [...plans].filter((p) => p.start_date > today).sort((a, b) => a.start_date.localeCompare(b.start_date))[0]
    || plans[0];
}

// The words for each kind of lesson.
const WORDS = {
  hifz: { name: "Hifz" },
  muraja: { name: "Muraja'ah" },
};

const CSS = `
  .hp { display: flex; flex-direction: column; gap: 14px; --hp-line: #E6EEF6; --hp-ok: #1E8A5A; --hp-muted: ${TP.secondaryText}; }
  .hp-card { background: #FFFFFF; border: 1px solid var(--hp-line); border-radius: 18px; box-shadow: 0 1px 2px rgba(16,40,70,0.04), 0 6px 20px rgba(16,40,70,0.05); padding: 18px; }
  .hp-head { display: flex; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
  .hp-head h2 { margin: 0; display: flex; align-items: center; gap: 10px; font-size: 19px; color: #0F2F8A; }
  .hp-head h2 svg { color: ${TP.blue}; }
  .hp-sub { margin: 4px 0 0; font-size: 13.5px; color: var(--hp-muted); }
  .hp-grow { flex: 1; min-width: 0; }
  .hp-btn { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 14px; border-radius: 12px; border: 1px solid ${TP.border}; background: #FFFFFF; color: ${TP.navy}; font: inherit; font-weight: 700; font-size: 14px; cursor: pointer; }
  .hp-btn:hover { background: #F5F9FD; }
  .hp-btn:focus-visible, .hp-tick:focus-visible, .hp-pick:focus-visible { outline: 2px solid ${TP.blue}; outline-offset: 2px; }
  .hp-progress { margin-top: 14px; }
  .hp-progress-head { display: flex; justify-content: space-between; font-size: 13px; color: var(--hp-muted); margin-bottom: 6px; }
  .hp-progress-head b { color: ${TP.navy}; }
  .hp-bar { height: 10px; border-radius: 999px; background: #E8EFF6; overflow: hidden; }
  .hp-bar > div { height: 100%; border-radius: inherit; background: linear-gradient(90deg, ${TP.gradStart}, ${TP.blue} 55%, #22D3E0); transition: width 0.5s ease; }
  .hp-alert { margin-top: 12px; padding: 10px 12px; border-radius: 12px; font-size: 13.5px; background: #FFF7E8; color: #7A5410; }
  .hp-picks { display: flex; gap: 8px; flex-wrap: wrap; }
  .hp-pick { border: 1px solid ${TP.border}; background: #FFFFFF; border-radius: 999px; padding: 7px 14px; font: inherit; font-size: 13.5px; font-weight: 600; color: ${TP.navy}; cursor: pointer; }
  .hp-pick[aria-pressed="true"] { background: ${TP.blue}; border-color: ${TP.blue}; color: #FFFFFF; }

  .hp-today { background: linear-gradient(135deg, ${TP.gradStart} 0%, ${TP.blue} 100%); color: #FFFFFF; border: none; }
  .hp-today h3 { margin: 0 0 12px; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.85; }
  .hp-today .hp-lesson { background: rgba(255,255,255,0.12); border-color: rgba(255,255,255,0.22); }
  .hp-today .hp-label, .hp-today .hp-lsub { color: rgba(255,255,255,0.82); }
  .hp-today .hp-main { color: #FFFFFF; font-size: 17px; }
  .hp-today .hp-tick { border-color: rgba(255,255,255,0.75); background: transparent; }
  .hp-today .hp-tick[aria-pressed="true"] { background: #FFFFFF; color: var(--hp-ok); border-color: #FFFFFF; }
  .hp-today .hp-carry { background: #FFE7B3; color: #6B4A0C; }
  .hp-note { display: flex; align-items: center; gap: 10px; font-size: 16px; font-weight: 600; margin: 0; }

  .hp-lessons { display: grid; gap: 8px; }
  .hp-lesson { display: flex; align-items: center; gap: 12px; border: 1px solid var(--hp-line); border-radius: 12px; padding: 10px 12px; background: #FAFCFE; }
  .hp-label { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 11.5px; font-weight: 700; color: var(--hp-muted); text-transform: uppercase; letter-spacing: 0.05em; }
  .hp-main { display: block; margin-top: 2px; font-size: 15.5px; font-weight: 700; color: ${TP.navy}; overflow-wrap: anywhere; }
  .hp-lsub { display: block; font-size: 12.5px; color: var(--hp-muted); margin-top: 1px; }
  .hp-carry { font-size: 10.5px; font-weight: 700; color: #7A5410; background: #FFF4DC; border-radius: 999px; padding: 1px 7px; text-transform: none; letter-spacing: 0; }
  .hp-tick { flex-shrink: 0; width: 42px; height: 42px; border-radius: 50%; border: 2px solid ${TP.border}; background: #FFFFFF; color: transparent; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; transition: background 0.15s, border-color 0.15s; }
  .hp-tick[aria-pressed="true"] { background: var(--hp-ok); border-color: var(--hp-ok); color: #FFFFFF; }
  .hp-tick:disabled { cursor: default; opacity: 0.45; }

  .hp-done .hp-main { text-decoration: line-through; text-decoration-color: rgba(30,138,90,0.5); }
  .hp-error { color: #C2453D; font-size: 13.5px; margin: 0; }
`;

// plans / setPlans: from useHolidayPlans (the portal loads them to know
// whether to show the menu entry).
export default function HolidayPlanStudent({ repo, plans: list, setPlans, studentName, studentCode }) {
  const { t, q, date } = usePortalLang();
  const today = maldivesToday();
  const [openId, setOpenId] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [savingPdf, setSavingPdf] = useState(false);
  const [local, setLocal] = useState({}); // plan id → done map, after a tick

  const row0 = useMemo(() => (list ? list.find((p) => p.id === openId) || pickPlan(list, today) : null), [list, openId, today]);
  const row = row0 ? { ...row0, done: local[row0.id] || row0.done } : null;
  const s = useMemo(() => (row ? schedule(row, today) : null), [row, today]);

  if (!list) return <div className="hp-card hp-sub">{t("Loading…")}</div>;
  if (!row) {
    return (
      <div className="hp"><style>{CSS}</style>
        <div className="hp-card"><p className="hp-note"><CalendarDays size={20} aria-hidden="true" />{t("Your teacher hasn't set a holiday plan for you yet.")}</p></div>
      </div>
    );
  }

  const started = today >= row.start_date;
  const ended = today > row.end_date;
  // Lessons are ticked on today (or the holiday's last day, once it's over).
  const tickDay = ended ? row.end_date : today;

  const tick = async (l) => {
    if (!started || busy) return;
    const key = `${l.track}:${l.index}`;
    setBusy(key); setError("");
    const before = row.done;
    const next = toggleDone(before, l.track, l.index, tickDay);
    setLocal((m) => ({ ...m, [row.id]: next }));
    let data = null;
    let e = null;
    try { data = await repo.mark(row.id, l.track, l.index, next[l.track][l.index] ? tickDay : null); } catch (err) { e = err; }
    if (e) { setLocal((m) => ({ ...m, [row.id]: before })); setError(t("Couldn't save. Check your internet and try again.")); }
    else {
      setLocal((m) => ({ ...m, [row.id]: data }));
      setPlans?.((ps) => ps?.map((p) => (p.id === row.id ? { ...p, done: data } : p)));
    }
    setBusy("");
  };

  const downloadPdf = async () => {
    setSavingPdf(true); setError("");
    try {
      const { downloadHolidayPdf } = await import("./holidayPdf.js");
      await downloadHolidayPdf({ studentName, studentCode, row });
    } catch { setError(t("Couldn't make the PDF. Please try again.")); }
    setSavingPdf(false);
  };

  const lesson = (l) => (
    <div key={`${l.track}${l.index}`} className={`hp-lesson ${l.done ? "hp-done" : ""}`}>
      <div className="hp-grow">
        <span className="hp-label">
          {l.track === "hifz" ? <BookOpenText size={14} aria-hidden="true" /> : <RotateCw size={14} aria-hidden="true" />}
          {t(WORDS[l.track].name)}
          {l.carried && <span className="hp-carry">{t("From {date}", { date: date(l.date, "wdm") })}</span>}
          {l.done && l.done !== l.date && <span className="hp-carry">{t("Planned for {date}", { date: date(l.date, "wdm") })}</span>}
        </span>
        <span className="hp-main">{q(describeLesson(l))}</span>
        <span className="hp-lsub">{surahNote(l)} · {q(describeLines(l.lines))}</span>
      </div>
      <button type="button" className="hp-tick" aria-pressed={!!l.done} disabled={!started || busy === `${l.track}:${l.index}`}
        aria-label={l.done ? t("Done. Tap to undo") : t("Mark as done")} onClick={() => tick(l)}>
        <Check size={22} strokeWidth={3} aria-hidden="true" />
      </button>
    </div>
  );

  const todayDay = s.days.find((d) => d.date === tickDay);
  const todayLessons = started ? (todayDay?.lessons || []) : [];
  const pct = s.total ? Math.round((s.finished / s.total) * 100) : 0;

  return (
    <div className="hp">
      <style>{CSS}</style>

      {list.length > 1 && (
        <div className="hp-picks" role="group" aria-label={t("Holiday plans")}>
          {list.map((p) => (
            <button key={p.id} type="button" className="hp-pick" aria-pressed={p.id === row.id} onClick={() => setOpenId(p.id)}>{p.title}</button>
          ))}
        </div>
      )}

      <section className="hp-card">
        <div className="hp-head">
          <div className="hp-grow">
            <h2><CalendarDays size={22} aria-hidden="true" />{row.title}</h2>
            <p className="hp-sub">{date(row.start_date, "dm")} – {date(row.end_date, "dmy")}</p>
          </div>
          <button type="button" className="hp-btn" disabled={savingPdf} onClick={downloadPdf}>
            <Download size={16} aria-hidden="true" />{t("Download PDF")}
          </button>
        </div>
        <div className="hp-progress">
          <div className="hp-progress-head"><span>{t("{done} of {total} lessons done", { done: s.finished, total: s.total })}</span><b>{pct}%</b></div>
          <div className="hp-bar"><div style={{ width: `${pct}%` }} /></div>
        </div>
        {s.behind > 0 && !ended && (
          <div className="hp-alert">{t(s.behind === 1 ? "{n} missed lesson moved to today." : "{n} missed lessons moved to today.", { n: s.behind })}</div>
        )}
        {error && <p className="hp-error" role="alert" style={{ marginTop: 10 }}>{error}</p>}
      </section>

      <section className="hp-card hp-today" aria-label={t("Today")}>
        <h3>{ended ? t("Still to finish") : t("Today")}</h3>
        {!started ? (
          <p className="hp-note"><CalendarDays size={20} aria-hidden="true" />{t("Your holiday plan starts on {date}.", { date: date(row.start_date, "wdm") })}</p>
        ) : todayLessons.length ? (
          <div className="hp-lessons">{todayLessons.map(lesson)}</div>
        ) : s.finished === s.total ? (
          <p className="hp-note"><PartyPopper size={20} aria-hidden="true" />{t("Every lesson is done. MashaAllah!")}</p>
        ) : (
          <p className="hp-note"><Coffee size={20} aria-hidden="true" />{t("Rest day")}</p>
        )}
      </section>
    </div>
  );
}
