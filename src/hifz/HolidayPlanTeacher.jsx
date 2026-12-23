// Teacher portal → Holiday plan. For a school holiday the teacher sets the
// dates and rest days once, then gives each student where to start Hifz and
// Muraja'ah (page/line) and how much each day (lines or pages). Each day
// carries on from the day before, so the end comes from the study days
// (src/hifz/holidayPlan.js); the schedule shows before it's saved. The student sees it in the portal
// (Holiday Plan), ticks each lesson, and can download it as a PDF; a missed lesson moves
// on to the next day. The teacher sees each student's progress here.

import { useState, useEffect, useMemo, useCallback } from "react";
import { CalendarRange, Plus, Download, Pencil, Trash2, BookOpenText, RotateCw, Check, X, Search } from "lucide-react";
import { confirmDialog, chooseDialog } from "../ConfirmDialog.jsx";
import { maldivesToday } from "../dates.js";
import { TOTAL_PAGES, LINES_PER_PAGE, UNITS_PER_PAGE, UNITS_PER_LINE } from "./quran.js";
import {
  TRACKS, TRACK_LABEL, WEEKDAYS, addDays, studyDays, datesBetween, weekdayOf, buildLessons, schedule, checkTrack, endOf, MAX_PER_DAY, positionOfAyah, firstAyahOnLine, lineIndex, describeAyah,
  describeLesson, surahNote, describeLines, trackSummary, fmtDay, fmtRange,
} from "./holidayPlan.js";
import SurahSelect from "./SurahSelect.jsx";
import { SURAH_AYAH_COUNTS } from "./ayahs.js";

const CSS = `
  .hpt { display: flex; flex-direction: column; gap: 16px; }
  .hpt-card { position: relative; z-index: 1; background: #FFFFFF; border: 1px solid #DCEBF8; border-radius: 16px; padding: 18px; box-shadow: 0 6px 18px rgba(18,59,103,0.06); }
  .hpt-h { margin: 0 0 12px; font-size: 16px; font-weight: 700; color: #123B67; display: flex; align-items: center; gap: 8px; }
  .hpt-muted { color: #567493; font-size: 13.5px; }
  .hpt-chips { display: flex; flex-wrap: wrap; gap: 8px; position: relative; z-index: 1; }
  .hpt-chip { display: inline-flex; align-items: center; gap: 6px; border: 1px solid #C7DDF4; background: #FFFFFF; border-radius: 999px; padding: 8px 14px; font: inherit; font-size: 13.5px; font-weight: 600; color: #123B67; cursor: pointer; }
  .hpt-chip small { font-weight: 500; color: #567493; }
  .hpt-chip[aria-pressed="true"] { background: #176FD1; border-color: #176FD1; color: #FFFFFF; }
  .hpt-chip[aria-pressed="true"] small { color: rgba(255,255,255,0.85); }
  .hpt-grid { display: grid; grid-template-columns: minmax(0, 2fr) repeat(2, minmax(0, 1fr)); gap: 12px; }
  .hpt-field { display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 700; color: #123B67; min-width: 0; }
  .hpt-input { height: 42px; box-sizing: border-box; border: 1px solid #C7DDF4; border-radius: 10px; padding: 0 12px; font: inherit; font-size: 14px; color: #123B67; background: #FFFFFF; width: 100%; }
  .hpt-input:focus { outline: 2px solid #176FD1; outline-offset: 0; border-color: transparent; }
  .hpt-num { width: 74px; }
  .hpt-days { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; align-items: center; }
  .hpt-day { border: 1px solid #C7DDF4; background: #FFFFFF; border-radius: 10px; padding: 7px 10px; font: inherit; font-size: 13px; font-weight: 600; color: #123B67; cursor: pointer; }
  .hpt-day[aria-pressed="true"] { background: #FFF1D6; border-color: #E8C27A; color: #7A5410; }
  .hpt-btn { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 40px; padding: 0 14px; border-radius: 11px; border: 1px solid #C7DDF4; background: #FFFFFF; color: #123B67; font: inherit; font-size: 14px; font-weight: 700; cursor: pointer; white-space: nowrap; }
  .hpt-btn:hover:not(:disabled) { background: #F3F8FD; }
  .hpt-btn:disabled { opacity: 0.5; cursor: default; }
  .hpt-btn-primary { background: linear-gradient(90deg, #0D4F85, #176FD1); border-color: transparent; color: #FFFFFF; }
  .hpt-btn-primary:hover:not(:disabled) { background: linear-gradient(90deg, #0B4374, #1462BA); }
  .hpt-btn-danger { color: #B23B3B; }
  .hpt-btn-sm { min-height: 34px; padding: 0 10px; font-size: 13px; }
  .hpt :is(.hpt-btn, .hpt-chip, .hpt-day, .hpt-seg button):focus-visible { outline: 2px solid #176FD1; outline-offset: 2px; }
  .hpt-row-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
  .hpt-search { display: inline-flex; align-items: center; gap: 8px; height: 42px; padding: 0 12px; border-radius: 10px; border: 1px solid #C7DDF4; background: #FFFFFF; min-width: 240px; }
  .hpt-search svg { color: #176FD1; }
  .hpt-search input { border: none; outline: none; font: inherit; font-size: 14px; color: #123B67; width: 100%; background: transparent; }

  .hpt-students { display: flex; flex-direction: column; }
  .hpt-classbar { position: relative; z-index: 1; align-items: flex-start; }
  .hpt-class-head { margin-bottom: 4px; }
  .hpt-class-head .hpt-grow { flex: 1; min-width: 0; }
  .hpt-class-count { font-size: 12.5px; font-weight: 700; color: #567493; background: #EEF4FB; border-radius: 999px; padding: 4px 10px; white-space: nowrap; }
  .hpt-class-full { background: #E3F6EC; color: #17704A; }
  .hpt-student { border-bottom: 1px solid #E4EFF9; padding: 12px 0; }
  .hpt-student:last-child { border-bottom: none; }
  .hpt-srow { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
  .hpt-name { flex: 1; min-width: 180px; }
  .hpt-name b { display: block; color: #123B67; font-size: 15px; }
  .hpt-name small { color: #567493; font-size: 12.5px; }
  .hpt-sum { flex: 2; min-width: 220px; font-size: 13px; color: #123B67; display: flex; flex-direction: column; gap: 2px; }
  .hpt-sum span { display: flex; gap: 6px; align-items: center; }
  .hpt-sum svg { color: #176FD1; flex-shrink: 0; }
  .hpt-none { color: #8AA2B8; font-size: 13px; font-style: italic; }
  .hpt-prog { width: 130px; font-size: 12px; color: #567493; }
  .hpt-prog b { color: #123B67; }
  .hpt-bar { height: 7px; border-radius: 999px; background: #E8EFF6; overflow: hidden; margin-top: 4px; }
  .hpt-bar > div { height: 100%; background: linear-gradient(90deg, #0D4F85, #176FD1); border-radius: inherit; }
  .hpt-behind { color: #8A5A12; font-weight: 700; }

  .hpt-editor { margin-top: 12px; border: 1px solid #DCEBF8; border-radius: 14px; background: #F8FBFE; padding: 14px; display: flex; flex-direction: column; gap: 14px; }
  .hpt-track { background: #FFFFFF; border: 1px solid #E1EDF8; border-radius: 12px; padding: 12px 14px; }
  .hpt-track-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-weight: 700; color: #123B67; }
  .hpt-track-head input[type=checkbox] { width: 18px; height: 18px; accent-color: #176FD1; }
  .hpt-track-head svg { color: #176FD1; }
  .hpt-pos { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px; margin-top: 10px; }
  .hpt-pos-group { display: flex; align-items: flex-end; gap: 6px; }
  .hpt-pos-group > span { font-size: 13px; font-weight: 700; color: #567493; padding-bottom: 11px; min-width: 38px; }
  .hpt-arrow { color: #8AA2B8; padding-bottom: 10px; }
  .hpt-seg { display: inline-flex; border: 1px solid #C7DDF4; border-radius: 10px; overflow: hidden; margin-left: auto; }
  .hpt-seg button { border: none; background: #FFFFFF; padding: 7px 12px; font: inherit; font-size: 13px; font-weight: 600; color: #123B67; cursor: pointer; }
  .hpt-seg button[aria-pressed="true"] { background: #176FD1; color: #FFFFFF; }
  .hpt-pos-group .hpt-seg { height: 42px; box-sizing: border-box; }
  .hpt-pos-group > span { white-space: nowrap; }
  .hpt-surah .hpt-field { min-width: 220px; }
  .hpt .ss .hz-input { height: 42px; box-sizing: border-box; border: 1px solid #C7DDF4; border-radius: 10px; font: inherit; font-size: 14px; color: #123B67; background: #FFFFFF; }
  .hpt .ss .hz-input:focus { outline: 2px solid #176FD1; outline-offset: 0; border-color: transparent; }
  .hpt-hint { margin-top: 8px; font-size: 12.5px; color: #567493; }
  .hpt-err { margin-top: 8px; font-size: 13px; color: #B23B3B; font-weight: 600; }
  .hpt-preview { max-height: 360px; overflow: auto; border: 1px solid #E1EDF8; border-radius: 12px; background: #FFFFFF; }
  .hpt-preview table { width: 100%; border-collapse: collapse; font-size: 13px; }
  .hpt-preview th { position: sticky; top: 0; background: #EEF6FA; text-align: left; padding: 8px 10px; color: #123B67; font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; }
  .hpt-preview td { padding: 7px 10px; border-top: 1px solid #EEF3F8; color: #123B67; vertical-align: top; }
  .hpt-preview td small { display: block; color: #567493; font-size: 11.5px; }
  .hpt-preview tr.rest td { color: #8AA2B8; font-style: italic; background: #FAFCFE; }
  .hpt-preview td.day { white-space: nowrap; font-weight: 700; width: 110px; }
  .hpt-done { color: #1E8A5A; }
  .hpt-foot { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .hpt-foot .hpt-grow { flex: 1; }
  @media (max-width: 700px) {
    .hpt-grid { grid-template-columns: minmax(0, 1fr); }
    .hpt-search { min-width: 0; width: 100%; box-sizing: border-box; }
    .hpt-seg { margin-left: 0; }
    .hpt-prog { width: 100%; }
  }
`;

const holidayKey = (r) => `${r.title}|${r.start_date}|${r.end_date}`;
const SHORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Where the student is now in the Hifz tracker (half-line units) as page/line.
const unitToPos = (u) => ({ page: Math.min(TOTAL_PAGES, Math.floor(u / UNITS_PER_PAGE) + 1), line: Math.floor((u % UNITS_PER_PAGE) / UNITS_PER_LINE) + 1 });

function newHoliday() {
  const today = maldivesToday();
  return { title: "Holiday plan", start: today, end: addDays(today, 13), restDays: [5] };
}

const emptyTrack = (from, perDay = 5, unit = "lines") => ({ on: true, by: "page", from: { page: from?.page || 1, line: from?.line || 1 }, start: null, perDay, unit });
const draftFromRow = (row, hifzFrom) => {
  const t = (track, def) => {
    const saved = row?.plan?.[track];
    if (!saved) return { ...def, on: !row && track === "hifz" };
    return { on: true, by: saved.start ? "surah" : "page", start: null, ...JSON.parse(JSON.stringify(saved)) };
  };
  return {
    hifz: t("hifz", emptyTrack(hifzFrom)),
    muraja: t("muraja", { ...emptyTrack(null, 1, "pages"), on: false }),
  };
};
// The track as stored: by surah, the start is where that ayah begins.
const planTrack = (d) => {
  if (!d.on) return null;
  if (d.by === "surah" && d.start) return { from: positionOfAyah(d.start.surah, d.start.ayah), start: d.start, perDay: d.perDay, unit: d.unit };
  return { from: d.from, perDay: d.perDay, unit: d.unit };
};

function NumberBox({ value, min, max, onChange, label }) {
  const [text, setText] = useState(String(value ?? ""));
  useEffect(() => { setText(String(value ?? "")); }, [value]);
  return (
    <label className="hpt-field">
      {label}
      <input className="hpt-input hpt-num" inputMode="numeric" value={text} aria-label={label}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, "").slice(0, 3);
          setText(v);
          const n = Number(v);
          if (v && n >= min && n <= max) onChange(n);
        }}
        onBlur={() => setText(String(value ?? ""))} />
    </label>
  );
}

function TrackEditor({ track, draft, setDraft, nDays }) {
  const d = draft[track];
  const set = (patch) => setDraft({ ...draft, [track]: { ...d, ...patch } });
  const Icon = track === "hifz" ? BookOpenText : RotateCw;
  const t = planTrack(d);
  const err = t ? checkTrack(t) : "";
  return (
    <div className="hpt-track">
      <div className="hpt-track-head">
        <input type="checkbox" checked={d.on} onChange={(e) => set({ on: e.target.checked })} aria-label={`Give ${TRACK_LABEL[track]}`} />
        <Icon size={18} aria-hidden="true" />
        {TRACK_LABEL[track]}
      </div>
      {d.on ? (
        <>
          <div className="hpt-pos">
            <div className="hpt-pos-group">
              <span>From</span>
              <div className="hpt-seg" role="group" aria-label="Start from" style={{ marginLeft: 0 }}>
                {[["page", "Page"], ["surah", "Surah"]].map(([v, l]) => (
                  <button key={v} type="button" aria-pressed={d.by === v} onClick={() => {
                    if (v === d.by) return;
                    // Keep the same place: page/line ↔ the ayah that starts there.
                    if (v === "surah") set({ by: v, start: d.start || firstAyahOnLine(lineIndex(d.from)) });
                    else set({ by: v, from: t ? t.from : d.from });
                  }}>{l}</button>
                ))}
              </div>
            </div>
            {d.by === "surah" ? (
              <div className="hpt-pos-group hpt-surah">
                <label className="hpt-field">Surah
                  <SurahSelect value={d.start?.surah ?? null} ariaLabel={`${TRACK_LABEL[track]} starts at surah`}
                    onChange={(surah) => set({ start: { surah, ayah: 1 } })} />
                </label>
                {d.start && (
                  <NumberBox label="Ayah" value={d.start.ayah} min={1} max={SURAH_AYAH_COUNTS[d.start.surah - 1]} onChange={(ayah) => set({ start: { ...d.start, ayah } })} />
                )}
              </div>
            ) : (
              <div className="hpt-pos-group">
                <NumberBox label="Page" value={d.from.page} min={1} max={TOTAL_PAGES} onChange={(page) => set({ from: { ...d.from, page } })} />
                <NumberBox label="Line" value={d.from.line} min={1} max={LINES_PER_PAGE} onChange={(line) => set({ from: { ...d.from, line } })} />
              </div>
            )}
            <div className="hpt-pos-group">
              <span>Each day</span>
              <NumberBox label="Amount" value={d.perDay} min={1} max={MAX_PER_DAY[d.unit]} onChange={(perDay) => set({ perDay })} />
              <div className="hpt-seg" role="group" aria-label="Count by" style={{ marginLeft: 0 }}>
                {[["lines", "Lines"], ["pages", "Pages"]].map(([v, l]) => (
                  <button key={v} type="button" aria-pressed={d.unit === v} onClick={() => set({ unit: v, perDay: Math.min(d.perDay, MAX_PER_DAY[v]) })}>{l}</button>
                ))}
              </div>
            </div>
          </div>
          {d.by === "surah" && !d.start ? <div className="hpt-err">Choose the surah to start from.</div>
            : err ? <div className="hpt-err">{err}</div> : (
              <div className="hpt-hint">
                {d.by === "surah" ? `Starts at p. ${t.from.page} line ${t.from.line}` : `Starts at ${describeAyah(firstAyahOnLine(lineIndex(t.from)))}`} · {trackSummary(t, nDays)}
              </div>
            )}
        </>
      ) : <div className="hpt-hint">No {TRACK_LABEL[track]} in this plan.</div>}
    </div>
  );
}

function Preview({ row }) {
  const { days, lessons } = buildLessons(row.plan, row.start_date, row.end_date);
  const rest = new Set(row.plan.restDays || []);
  const s = schedule(row, maldivesToday());
  const isDone = (l) => s.lessons.find((x) => x.track === l.track && x.index === l.index)?.done;
  const cell = (l) => (l ? (
    <>
      <span className={isDone(l) ? "hpt-done" : ""}>{isDone(l) && <Check size={13} aria-label="Done" />} {describeLesson(l)}</span>
      <small>{surahNote(l)} · {describeLines(l.lines)}</small>
    </>
  ) : "—");
  if (!days.length) return <div className="hpt-err">There are no study days in these dates.</div>;
  return (
    <div className="hpt-preview">
      <table>
        <thead><tr><th>Day</th>{row.plan.hifz && <th>Hifz</th>}{row.plan.muraja && <th>Muraja'ah</th>}</tr></thead>
        <tbody>
          {datesBetween(row.start_date, row.end_date).map((d) => (rest.has(weekdayOf(d)) ? (
              <tr key={d} className="rest"><td className="day">{fmtDay(d)}</td><td colSpan={2}>Rest day</td></tr>
            ) : (
              <tr key={d}>
                <td className="day">{fmtDay(d)}</td>
                {row.plan.hifz && <td>{cell(lessons.hifz.find((l) => l.date === d))}</td>}
                {row.plan.muraja && <td>{cell(lessons.muraja.find((l) => l.date === d))}</td>}
              </tr>
            )))}
        </tbody>
      </table>
    </div>
  );
}

// repo: src/hifz/holidayRepo.js.
// classBadge(className) → { code, badge: { bg, color } }: the class's badge, as on My students (optional).
export default function HolidayPlanTeacher({ repo, teacherId, teacherName, students, classBadge }) {
  const [rows, setRows] = useState(null);
  const [positions, setPositions] = useState({}); // student id → where they are in the Hifz tracker
  const [loadError, setLoadError] = useState("");
  const [pick, setPick] = useState(null); // holiday key, or "new"
  const [hol, setHol] = useState(newHoliday);
  const [editing, setEditing] = useState(null); // student id
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [query, setQuery] = useState("");
  const [pdfFor, setPdfFor] = useState(null); // student id whose PDF is being made

  const downloadPdf = async (s, row) => {
    setPdfFor(s.id); setMsg("");
    try {
      const { downloadHolidayPdf } = await import("./holidayPdf.js");
      await downloadHolidayPdf({ studentName: s.name, studentCode: s.studentCode, teacherName, row });
    } catch { setMsg("Couldn't make the PDF. Please try again."); }
    setPdfFor(null);
  };

  const ids = useMemo(() => students.map((s) => s.id), [students]);
  const idKey = ids.join(",");

  const load = useCallback(async () => {
    if (!ids.length) { setRows([]); return; }
    setLoadError("");
    try {
      const [plans, units] = await Promise.all([repo.list(ids), repo.positions(ids)]);
      setRows(plans);
      setPositions(Object.fromEntries(Object.entries(units).map(([id, u]) => [id, unitToPos(u)])));
    } catch (e) { setLoadError(e.message); setRows([]); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idKey, repo]);
  useEffect(() => { load(); }, [load]);

  // The teacher's holidays: plans with the same title and dates, newest first.
  const holidays = useMemo(() => {
    const map = new Map();
    for (const r of rows || []) {
      const k = holidayKey(r);
      if (!map.has(k)) map.set(k, { key: k, title: r.title, start: r.start_date, end: r.end_date, restDays: r.plan?.restDays || [], rows: [] });
      map.get(k).rows.push(r);
    }
    return [...map.values()].sort((a, b) => b.start.localeCompare(a.start));
  }, [rows]);

  // Open the holiday on now or coming up (else the latest), once loaded.
  useEffect(() => {
    if (!rows || pick) return;
    const today = maldivesToday();
    const h = holidays.find((x) => x.end >= today) || holidays[0];
    if (h) { setPick(h.key); setHol({ title: h.title, start: h.start, end: h.end, restDays: h.restDays }); } else setPick("new");
  }, [rows, holidays, pick]);

  const current = holidays.find((h) => h.key === pick) || null;
  const saved = current ? { title: current.title, start: current.start, end: current.end, restDays: current.restDays } : null;
  const holChanged = saved && JSON.stringify(saved) !== JSON.stringify({ ...hol, restDays: [...hol.restDays].sort() });
  const holError = !hol.title.trim() ? "Give the holiday a name."
    : !hol.start || !hol.end ? "Choose the first and last day."
    : hol.end < hol.start ? "The last day must come after the first day."
    : (Date.parse(hol.end) - Date.parse(hol.start)) / 86400000 > 120 ? "A holiday plan can be at most 120 days."
    : !studyDays(hol.start, hol.end, hol.restDays).length ? "Every day is a rest day." : "";
  const nDays = holError ? 0 : studyDays(hol.start, hol.end, hol.restDays).length;
  const rowFor = (sid) => current?.rows.find((r) => r.student_id === sid) || null;

  const choose = (k) => {
    setEditing(null); setMsg("");
    if (k === "new") { setPick("new"); setHol(newHoliday()); return; }
    const h = holidays.find((x) => x.key === k);
    setPick(k); setHol({ title: h.title, start: h.start, end: h.end, restDays: h.restDays });
  };

  const toggleRest = (d) => setHol((h) => ({ ...h, restDays: h.restDays.includes(d) ? h.restDays.filter((x) => x !== d) : [...h.restDays, d].sort() }));

  // Change the dates / rest days of every plan in this holiday.
  const saveHoliday = async () => {
    if (!current || holError) return;
    const ticked = current.rows.some((r) => Object.values(r.done || {}).some((m) => Object.keys(m || {}).length));
    if (ticked && !(await confirmDialog({
      title: "Change this holiday?",
      message: "Some students have already ticked lessons. Their ticks stay on the same lesson numbers, but the days and lessons will be shared out again.",
      confirmLabel: "Change", danger: false,
    }))) return;
    setSaving(true); setMsg("");
    try {
      await Promise.all(current.rows.map((r) => repo.save({
        ...r, title: hol.title.trim(), start_date: hol.start, end_date: hol.end, plan: { ...r.plan, restDays: hol.restDays },
      })));
    } catch (e) { setSaving(false); setMsg(`Couldn't save: ${e.message}`); await load(); return; }
    setSaving(false);
    setPick(holidayKey({ title: hol.title.trim(), start_date: hol.start, end_date: hol.end }));
    await load();
    setMsg("Holiday saved.");
  };

  const openEditor = (s) => {
    setMsg("");
    if (editing === s.id) { setEditing(null); return; }
    setEditing(s.id);
    setDraft(draftFromRow(rowFor(s.id), positions[s.id]));
  };

  const draftRow = (sid) => ({
    ...(rowFor(sid) || {}),
    title: hol.title.trim(), start_date: hol.start, end_date: hol.end,
    plan: { restDays: hol.restDays, hifz: planTrack(draft.hifz), muraja: planTrack(draft.muraja) },
    done: rowFor(sid)?.done || {},
  });
  const draftError = !draft ? "" : holError
    || (current && holChanged ? "Save the holiday's new dates first (the button above), or put them back." : "")
    || (!draft.hifz.on && !draft.muraja.on ? "Give Hifz, Muraja'ah or both." : "")
    || (TRACKS.some((tk) => draft[tk].on && draft[tk].by === "surah" && !draft[tk].start) ? "Choose the surah to start from." : "")
    || checkTrack(planTrack(draft.hifz)) || checkTrack(planTrack(draft.muraja));

  const savePlan = async (s) => {
    if (draftError || saving) return;
    const existing = rowFor(s.id);
    const next = draftRow(s.id);
    const changedPortion = existing && JSON.stringify([existing.plan.hifz, existing.plan.muraja]) !== JSON.stringify([next.plan.hifz, next.plan.muraja]);
    const hasTicks = existing && Object.values(existing.done || {}).some((m) => Object.keys(m || {}).length);
    let done = next.done;
    if (changedPortion && hasTicks) {
      const choice = await chooseDialog({
        title: "Start the ticks again?",
        message: `${s.name} has ticked some lessons. With new pages, the lessons change. Clear the ticks so the plan starts fresh?`,
        choices: [{ value: "clear", label: "Clear ticks" }, { value: "keep", label: "Keep ticks" }],
      });
      if (!choice) return;
      if (choice === "clear") done = {};
    }
    setSaving(true); setMsg("");
    try {
      await repo.save({
        ...(existing ? { id: existing.id } : {}),
        student_id: s.id, teacher_id: existing?.teacher_id || teacherId || null, title: next.title, start_date: next.start_date, end_date: next.end_date,
        plan: next.plan, done,
      });
    } catch (e) { setSaving(false); setMsg(`Couldn't save: ${e.message}`); return; }
    setSaving(false);
    setEditing(null);
    setPick(holidayKey(next));
    await load();
    setMsg(`Saved ${s.name}'s plan. It's in their portal now.`);
  };

  const removePlan = async (s) => {
    const r = rowFor(s.id);
    if (!r) return;
    if (!(await confirmDialog({ title: "Remove this plan?", message: `${s.name}'s holiday plan and their ticks will be removed.`, confirmLabel: "Remove" }))) return;
    try { await repo.remove(r.id); } catch (e) { setMsg(`Couldn't remove: ${e.message}`); return; }
    setEditing(null);
    await load();
  };

  // Give the same portions to another student (e.g. a whole class on the same Muraja'ah).
  const copyFrom = (sid) => {
    const r = rowFor(sid);
    if (r) setDraft(draftFromRow(r));
  };

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return students
      .filter((s) => !q || s.name.toLowerCase().includes(q) || (s.studentCode || "").toLowerCase().includes(q) || (s.className || "").toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [students, query]);

  // The teacher's classes, each with its students (after the search).
  const classNames = useMemo(() => [...new Set(students.map((s) => s.className || "No class"))].sort((a, b) => a.localeCompare(b)), [students]);
  const [classPick, setClassPick] = useState("all");
  const groups = useMemo(() => classNames
    .filter((c) => classPick === "all" || c === classPick)
    .map((c) => [c, list.filter((s) => (s.className || "No class") === c)])
    .filter(([, members]) => members.length), [classNames, classPick, list]);

  const today = maldivesToday();
  const withPlan = current ? current.rows.length : 0;

  return (
    <div className="hpt">
      <style>{CSS}</style>
      <div className="tp-header">
        <div className="tp-title-group">
          <span className="tp-title-icon" aria-hidden="true"><CalendarRange size={22} /></span>
          <h1 className="tp-title">Holiday plan</h1>
        </div>
        <div className="tp-actions">
          {current && <span className="tp-chip">{withPlan} of {students.length} students have a plan</span>}
        </div>
      </div>

      {loadError && <div className="hpt-card hpt-err">Couldn't load holiday plans: {loadError}</div>}
      {!rows ? <div className="hpt-card hpt-muted">Loading…</div> : (
        <>
          <div className="hpt-chips" role="group" aria-label="Holidays">
            {holidays.map((h) => (
              <button key={h.key} type="button" className="hpt-chip" aria-pressed={pick === h.key} onClick={() => choose(h.key)}>
                {h.title} <small>{fmtRange(h.start, h.end)}</small>
              </button>
            ))}
            <button type="button" className="hpt-chip" aria-pressed={pick === "new"} onClick={() => choose("new")}><Plus size={15} aria-hidden="true" />New holiday</button>
          </div>

          <section className="hpt-card" aria-label="Holiday dates">
            <h2 className="hpt-h">{pick === "new" ? "New holiday" : "Holiday"}</h2>
            <div className="hpt-grid">
              <label className="hpt-field">Name
                <input className="hpt-input" value={hol.title} maxLength={80} onChange={(e) => setHol({ ...hol, title: e.target.value })} placeholder="e.g. December holiday" />
              </label>
              <label className="hpt-field">First day
                <input type="date" className="hpt-input" value={hol.start} onChange={(e) => setHol({ ...hol, start: e.target.value })} />
              </label>
              <label className="hpt-field">Last day
                <input type="date" className="hpt-input" value={hol.end} min={hol.start} onChange={(e) => setHol({ ...hol, end: e.target.value })} />
              </label>
            </div>
            <div className="hpt-days" role="group" aria-label="Rest days">
              <span className="hpt-muted" style={{ marginRight: 4 }}>Rest days:</span>
              {SHORT_DAYS.map((d, i) => (
                <button key={d} type="button" className="hpt-day" aria-pressed={hol.restDays.includes(i)} title={WEEKDAYS[i]} onClick={() => toggleRest(i)}>{d}</button>
              ))}
            </div>
            <div className="hpt-foot" style={{ marginTop: 12 }}>
              <span className="hpt-grow hpt-muted">{holError ? <span className="hpt-err" style={{ margin: 0 }}>{holError}</span> : `${nDays} study day${nDays === 1 ? "" : "s"}`}</span>
              {current && holChanged && <button type="button" className="hpt-btn hpt-btn-primary" disabled={!!holError || saving} onClick={saveHoliday}>Save for all {withPlan} students</button>}
            </div>
            {pick === "new" && <p className="hpt-muted" style={{ margin: "10px 0 0" }}>Set the dates, then give each student their Hifz and Muraja'ah below.</p>}
          </section>

          {msg && <div className="hpt-card" role="status" style={{ color: msg.startsWith("Couldn't") ? "#B23B3B" : "#1E7A43", fontWeight: 600, fontSize: 14 }}>{msg}</div>}

          <div className="hpt-foot hpt-classbar">
            {classNames.length > 1 && (
              <div className="hpt-chips hpt-grow" role="group" aria-label="Classes">
                {["all", ...classNames].map((c) => (
                  <button key={c} type="button" className="hpt-chip" aria-pressed={classPick === c} onClick={() => setClassPick(c)}>{c === "all" ? "All classes" : c}</button>
                ))}
              </div>
            )}
            {classNames.length <= 1 && <span className="hpt-grow" />}
            <label className="hpt-search"><Search size={16} aria-hidden="true" />
              <input type="search" placeholder="Search name or ID" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search students" />
            </label>
          </div>
          {!students.length && <div className="hpt-card hpt-muted">No Hifz students are assigned to you yet.</div>}
          {students.length > 0 && !groups.length && <div className="hpt-card hpt-muted">No students match “{query}”.</div>}

          {groups.map(([className, members]) => {
            const badge = classBadge?.(className);
            const planned = members.filter((m) => rowFor(m.id)).length;
            return (
          <section key={className} className="hpt-card" aria-label={className}>
            <h2 className="hpt-h hpt-class-head">
              {badge && <span className="tp-code-badge" style={{ background: badge.badge.bg, color: badge.badge.color }}>{badge.code}</span>}
              <span className="hpt-grow">{className}</span>
              <span className={`hpt-class-count ${current && planned === members.length ? "hpt-class-full" : ""}`}>
                {current ? `${planned} of ${members.length} have a plan` : `${members.length} student${members.length === 1 ? "" : "s"}`}
              </span>
            </h2>
            <div className="hpt-students">
              {members.map((s) => {
                const r = rowFor(s.id);
                const sch = r ? schedule(r, today) : null;
                const pct = sch?.total ? Math.round((sch.finished / sch.total) * 100) : 0;
                return (
                  <div key={s.id} className="hpt-student">
                    <div className="hpt-srow">
                      <div className="hpt-name"><b>{s.name}</b><small>{s.studentCode}</small></div>
                      <div className="hpt-sum">
                        {r ? TRACKS.filter((tk) => r.plan[tk]).map((tk) => (
                          <span key={tk}>{tk === "hifz" ? <BookOpenText size={14} aria-hidden="true" /> : <RotateCw size={14} aria-hidden="true" />}
                            {TRACK_LABEL[tk]}: {r.plan[tk].start ? describeAyah(r.plan[tk].start) : `p. ${r.plan[tk].from.page} line ${r.plan[tk].from.line}`} → {(() => { const e = endOf(r.plan[tk], studyDays(r.start_date, r.end_date, r.plan.restDays).length); return e ? `p. ${e.page} line ${e.line}` : "—"; })()} · {r.plan[tk].perDay} {r.plan[tk].perDay === 1 ? r.plan[tk].unit.slice(0, -1) : r.plan[tk].unit} a day
                          </span>
                        )) : <span className="hpt-none">No plan yet</span>}
                      </div>
                      {r && (
                        <div className="hpt-prog">
                          <b>{sch.finished}/{sch.total}</b> lessons done{sch.behind > 0 && today <= r.end_date && <> · <span className="hpt-behind">{sch.behind} behind</span></>}
                          <div className="hpt-bar"><div style={{ width: `${pct}%` }} /></div>
                        </div>
                      )}
                      <div className="hpt-row-actions">
                        {r && <button type="button" className="hpt-btn hpt-btn-sm" disabled={pdfFor === s.id} onClick={() => downloadPdf(s, r)} aria-label={`Download PDF of ${s.name}'s plan`}><Download size={15} aria-hidden="true" />PDF</button>}
                        <button type="button" className={`hpt-btn hpt-btn-sm ${r ? "" : "hpt-btn-primary"}`} disabled={!!holError && !r} onClick={() => openEditor(s)} aria-expanded={editing === s.id}>
                          {editing === s.id ? <><X size={15} aria-hidden="true" />Close</> : r ? <><Pencil size={15} aria-hidden="true" />Edit</> : <><Plus size={15} aria-hidden="true" />Set plan</>}
                        </button>
                      </div>
                    </div>

                    {editing === s.id && draft && (
                      <div className="hpt-editor">
                        {positions[s.id] && <div className="hpt-muted">In the Hifz tracker, {s.name} is at p. {positions[s.id].page} line {positions[s.id].line}.</div>}
                        <TrackEditor track="hifz" draft={draft} setDraft={setDraft} nDays={nDays} />
                        <TrackEditor track="muraja" draft={draft} setDraft={setDraft} nDays={nDays} />
                        {!draftError && <Preview row={draftRow(s.id)} />}
                        {draftError && <div className="hpt-err">{draftError}</div>}
                        <div className="hpt-foot">
                          {current && current.rows.some((x) => x.student_id !== s.id) && (
                            <label className="hpt-field" style={{ flexDirection: "row", alignItems: "center", fontWeight: 600 }}>
                              Copy from
                              <select className="hpt-input" style={{ width: "auto" }} value="" onChange={(e) => e.target.value && copyFrom(e.target.value)}>
                                <option value="">Another student…</option>
                                {current.rows.filter((x) => x.student_id !== s.id).map((x) => (
                                  <option key={x.student_id} value={x.student_id}>{students.find((st) => st.id === x.student_id)?.name || "Student"}</option>
                                ))}
                              </select>
                            </label>
                          )}
                          <span className="hpt-grow" />
                          {r && <button type="button" className="hpt-btn hpt-btn-danger" onClick={() => removePlan(s)}><Trash2 size={15} aria-hidden="true" />Remove</button>}
                          <button type="button" className="hpt-btn" onClick={() => setEditing(null)}>Cancel</button>
                          <button type="button" className="hpt-btn hpt-btn-primary" disabled={!!draftError || saving} onClick={() => savePlan(s)}>
                            <Check size={16} aria-hidden="true" />{saving ? "Saving…" : "Save plan"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
            );
          })}
        </>
      )}
    </div>
  );
}
