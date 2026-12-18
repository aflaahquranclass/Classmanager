// Exam scheduling screens: the admin schedules exams and generates questions,
// the examiner (teacher) sees the exams assigned to them, and the student
// sees when their exams are and the result.

import { useState, useEffect, useCallback, useRef } from "react";
import { CalendarDays, Clock, Plus, RotateCw, Trash2, X, User, Eye, BookOpen, BookMarked, PlayCircle, CheckCircle2, XCircle, Pencil, Highlighter, Send, Check, Award, Printer, Download, FileText, History } from "lucide-react";
import { supabase } from "../supabaseClient.js";
import { TP, SearchableSelect } from "../shared.jsx";
import { confirmDialog } from "../ConfirmDialog.jsx";
import { dhivehiInputCss } from "./DhivehiInput.jsx";
import { usePortalLang } from "../portalLang.jsx";
import { fetchVerses, BASMALA, SURAH_NAMES_AR } from "./quranText.js";
import { generateExamQuestions, describeJuzList, describeAyah, questionRange, passageLines, MAX_QUESTIONS, EXAM_TYPES, examTypeLabel, LINES_PER_QUESTION, describePart, describePageRange } from "./questions.js";
import SurahAyahPicker from "../thilawa/SurahAyahPicker.jsx";
import { sendExamMessages } from "../notifications/smsSend.js";
import { ThilawaExamResult } from "./ThilawaExam.jsx";
import { buildExamListPdf } from "./examListPdf.js";

const DEFAULT_QUESTIONS = 5;

// Table rows as stacked cards (used below a certain width).
const CARD_ROWS = `
    .ex-table thead { display: none; }
    .ex-table, .ex-table tbody, .ex-table tr, .ex-table td { display: block; width: 100%; box-sizing: border-box; }
    .ex-table tr { border: 1px solid #DCEBF8; border-radius: 14px; padding: 8px 12px; margin-bottom: 10px; background: #FFFFFF; }
    .ex-table td { border: none; padding: 6px 0; display: flex; align-items: center; justify-content: space-between; gap: 12px; text-align: right; min-width: 0; }
    .ex-table td::before { content: attr(data-label); flex: 0 0 auto; font-size: 11px; font-weight: 500; text-transform: uppercase; letter-spacing: 0.04em; color: #5B6B79; text-align: left; }
    .ex-table td.ex-td-actions::before { display: none; }
    .ex-table td > select { flex: 1; min-width: 0; max-width: 70%; }
    .ex-table td.ex-td-time { flex-wrap: wrap; }
    .ex-table td.ex-td-time > .ex-time-pair { flex: 1 1 100%; }
    .ex-time-input { width: auto; flex: 1; min-width: 0; }
    .ex-row-actions { width: 100%; justify-content: flex-end; padding-top: 4px; }
    .ex-row-actions .lc-btn { min-height: 40px; }
`;

// A function, not a constant: TP comes from App.jsx, which imports this file.
export const examCss = () => `
  .ex-q { border: 1px solid #DCEBF8; border-radius: 14px; padding: 14px 16px; background: #FFFFFF; }
  .ex-q + .ex-q { margin-top: 10px; }
  .ex-q-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 13px; }
  .ex-q-num { font-weight: 800; color: ${TP.navy}; }
  .ex-q-kind { font-size: 11px; font-weight: 700; padding: 3px 10px; border-radius: 999px; background: #E4F1FC; color: ${TP.blue}; }
  .ex-q-kind-surah_end { background: #FCF1DD; color: #9C6B12; }
  .ex-q-kind-page_end { background: #EAF5EC; color: #2E7D4F; }
  @font-face { font-family: "UthmanicHafs"; src: url("/fonts/UthmanicHafs1Ver18.woff2") format("woff2"); font-display: swap; }
  .ex-q-range { font-size: 13px; color: ${TP.navy}; margin-top: 8px; }
  .ex-q-range span { color: ${TP.secondaryText}; }
  .ex-mushaf { margin-top: 10px; background: #EAF5FD; border: 1px solid #C9E2F6; border-radius: 12px; padding: 12px 16px; }
  .ex-mushaf-text { margin: 0; font-family: "UthmanicHafs", serif; font-size: 30px; line-height: 2.1; color: #1B1B1B; text-align: justify; text-align-last: right; word-spacing: 2px; }
  .ex-verse-start { background: #C6E2F8; border-radius: 6px; box-decoration-break: clone; -webkit-box-decoration-break: clone; padding: 0 2px; }
  .ex-surah-title { margin: 10px 0 2px; padding: 6px; text-align: center; font-family: "UthmanicHafs", serif; font-size: 22px; color: #1B4F72; border: 1px solid #B9D8F0; border-radius: 10px; background: #F5FAFE; }
  .ex-basmala { text-align: center; font-family: "UthmanicHafs", serif; font-size: 26px; line-height: 2; color: #1B1B1B; }
  .ex-ayah-note { font-size: 12px; color: ${TP.secondaryText}; }
  .ex-hl-btn { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 0 12px; border: 1px solid #F0C36D; border-radius: 10px; background: #FFFFFF; color: #8A5A00; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; }
  .ex-hl-btn:hover { background: #FFF6DE; }
  .ex-hl-btn[aria-pressed="true"] { background: #F7C948; border-color: #E0A800; color: #3D2A00; }
  .ex-hl-btn:focus-visible { outline: 2px solid ${TP.blue}; outline-offset: 2px; }
  .ex-word { cursor: pointer; border-radius: 6px; transition: background 0.1s ease; }
  .ex-word:hover { background: rgba(247,201,72,0.45); }
  .ex-word:focus-visible { outline: 2px solid ${TP.blue}; outline-offset: 1px; }
  .ex-word-mistake { background: #F6B3A3; color: #7A1E0C; border-radius: 6px; box-shadow: 0 0 0 2px #F6B3A3; }
  .ex-word.ex-word-mistake:hover { background: #F19A86; }
  .ex-mistake-count { font-weight: 700; color: #A5432C; background: #FBEAE6; border-radius: 999px; padding: 2px 10px; }
  .ex-mark { margin-top: 12px; padding-top: 12px; border-top: 1px solid #E7F2FA; }
  .ex-mark-label { font-size: 12px; font-weight: 700; color: ${TP.navy}; margin-bottom: 8px; }
  .ex-mark-btns { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .ex-mark-btn { min-height: 46px; display: inline-flex; align-items: center; justify-content: center; gap: 8px; border: 2px solid #D3E9F7; border-radius: 12px; background: #FFFFFF; color: #1B2733; font: inherit; font-size: 15px; font-weight: 700; cursor: pointer; transition: all 0.15s ease; }
  .ex-mark-btn:hover { border-color: #8FC4E8; }
  .ex-mark-btn:focus-visible { outline: 2px solid ${TP.blue}; outline-offset: 2px; }
  .ex-mark-correct[aria-pressed="true"] { border-color: #5FA579; background: #E3F0E7; color: #1E6B45; }
  .ex-mark-incorrect[aria-pressed="true"] { border-color: #D9825F; background: #FBEAE6; color: #A5432C; }
  .ex-mark-remark { margin-top: 10px; }
  .ex-mark-missing { border-color: #A5432C !important; background: #FBEAE6 !important; }
  .ex-mark-progress { font-size: 13px; font-weight: 600; color: ${TP.secondaryText}; }
  /* Sized by the space the page actually has (container queries), not the
     screen, so it fits beside the sidebar on laptops as well as on phones. */
  .ex-root { container: exroot / inline-size; }
  .ex-layout { display: grid; grid-template-columns: 280px minmax(0, 1fr); gap: 20px; align-items: start; }
  .ex-layout > * { min-width: 0; }
  @container exroot (max-width: 900px) { .ex-layout { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 960px) { .ex-layout { grid-template-columns: minmax(0, 1fr); } }
  .ex-session { display: block; width: 100%; text-align: left; border: 1px solid #DCEBF8; background: #FFFFFF; border-radius: 12px; padding: 12px 14px; cursor: pointer; font: inherit; color: ${TP.navy}; }
  .ex-session + .ex-session { margin-top: 8px; }
  .ex-session[aria-current="true"] { border-color: ${TP.blue}; box-shadow: 0 0 0 2px rgba(23,111,209,0.15); background: #F4F9FD; }
  .ex-session-title { font-weight: 700; font-size: 14px; }
  .ex-session-meta { font-size: 12px; color: ${TP.secondaryText}; margin-top: 2px; }
  .ex-label { font-size: 12px; color: #5B6B79; display: block; margin-bottom: 6px; }
  .ex-add-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; }
  .ex-juz-grid { display: grid; grid-template-columns: repeat(10, minmax(0, 1fr)); gap: 6px; }
  @media (max-width: 560px) { .ex-juz-grid { grid-template-columns: repeat(6, minmax(0, 1fr)); } }
  .ex-juz { min-height: 36px; border: 1px solid #C7DDF4; border-radius: 10px; background: #FFFFFF; color: ${TP.navy}; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
  .ex-juz[aria-pressed="true"] { background: linear-gradient(90deg, ${TP.blue}, ${TP.teal}); border-color: transparent; color: #FFFFFF; }
  .ex-juz:focus-visible, .ex-session:focus-visible { outline: 2px solid ${TP.blue}; outline-offset: 2px; }
  .ex-status { display: inline-block; font-size: 12px; font-weight: 700; padding: 4px 12px; border-radius: 999px; white-space: nowrap; }
  .ex-status-scheduled { background: #E4F1FC; color: ${TP.blue}; }
  .ex-status-pass { background: #E3F0E7; color: #1E6B45; }
  .ex-status-not_passed { background: #FBEAE6; color: #A5432C; }
  .ex-status-absent { background: #EDEFF2; color: #4B5563; }
  .ex-table { width: 100%; border-collapse: collapse; font-size: 13px; }
  .ex-table th { text-align: left; color: #5B6B79; font-weight: 500; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; padding: 8px; border-bottom: 1px solid #D3E9F7; white-space: nowrap; }
  .ex-table td { padding: 8px; border-bottom: 1px solid #E7F2FA; vertical-align: middle; }
  .ex-time-input { width: 112px; }
  .ex-empty { font-size: 13px; color: ${TP.secondaryText}; padding: 18px 0; text-align: center; }
  .ex-row-actions { display: flex; gap: 6px; flex-wrap: wrap; }
  .ex-lines { font-size: 11px; font-weight: 700; padding: 3px 10px; border-radius: 999px; background: #E3F0E7; color: #1E6B45; }
  .ex-session-row { display: flex; gap: 6px; align-items: stretch; }
  .ex-session-row + .ex-session-row { margin-top: 8px; }
  .ex-session-row .ex-session { flex: 1; min-width: 0; }
  .ex-session-del { flex: 0 0 auto; width: 40px; display: inline-flex; align-items: center; justify-content: center; border: 1px solid #F1D3CA; border-radius: 12px; background: #FFFFFF; color: #A5432C; cursor: pointer; }
  .ex-session-del:hover { background: #FBEAE6; }
  .ex-session-del:focus-visible { outline: 2px solid #A5432C; outline-offset: 2px; }
  .ex-type-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .ex-type { border: 1px solid #C7DDF4; border-radius: 12px; background: #FFFFFF; color: ${TP.navy}; font: inherit; font-size: 13px; font-weight: 700; padding: 10px 8px; cursor: pointer; text-align: center; }
  .ex-type small { display: block; font-weight: 500; font-size: 11px; color: ${TP.secondaryText}; margin-top: 2px; }
  .ex-type[aria-pressed="true"] { background: linear-gradient(90deg, ${TP.blue}, ${TP.teal}); border-color: transparent; color: #FFFFFF; }
  .ex-type[aria-pressed="true"] small { color: rgba(255,255,255,0.85); }
  .ex-type:focus-visible { outline: 2px solid ${TP.blue}; outline-offset: 2px; }
  .ex-type-badge { display: inline-block; font-size: 11px; font-weight: 700; padding: 2px 9px; border-radius: 999px; background: #EEE7F8; color: #6A3FA0; }
  .ex-span-2 { grid-column: 1 / -1; min-width: 0; }
  .ex-time-pair { display: flex; gap: 4px; align-items: center; }
  .ex-table-wrap { container: extable / inline-size; overflow-x: auto; -webkit-overflow-scrolling: touch; }
  /* Not enough room for the table (phones, tablets, beside the sidebar on
     small laptops): each student becomes a stacked card. */
  @container extable (max-width: 880px) { ${CARD_ROWS} }
  /* The teacher's list has no inputs, so it stays a table down to a narrower width. */
  .ex-table-wrap-compact { container-name: extablec; }
  @container extablec (max-width: 660px) { ${CARD_ROWS} }
  @media (max-width: 720px) { ${CARD_ROWS} }
  @media (max-width: 720px) {
    .ex-mushaf { padding: 8px 10px; }
    .ex-mushaf-text { font-size: 24px; line-height: 2; }
    .ex-basmala { font-size: 22px; }
    .ex-q { padding: 10px; }
  }
  .ex-kind { display: inline-flex; gap: 4px; padding: 4px; border-radius: 14px; background: #EAF4FB; border: 1px solid #D3E9F7; margin-bottom: 18px; }
  .ex-kind button { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 16px; border: none; border-radius: 10px; background: transparent; color: ${TP.navy}; font: inherit; font-size: 14px; font-weight: 700; cursor: pointer; }
  .ex-kind button[aria-pressed="true"] { background: linear-gradient(90deg, ${TP.blue}, ${TP.teal}); color: #FFFFFF; box-shadow: 0 2px 8px rgba(23,111,209,0.25); }
  .ex-kind button:focus-visible { outline: 2px solid ${TP.blue}; outline-offset: 2px; }
  .ex-part { display: inline-block; font-size: 11px; font-weight: 700; padding: 2px 9px; border-radius: 999px; white-space: nowrap; background: #EEE7F8; color: #6A3FA0; }
  .ex-part-new_juz { background: #E4F1FC; color: ${TP.blue}; }
  .ex-part-muraja { background: #FCF1DD; color: #9C6B12; }
  .ex-part-thilawa { background: #E3F0E7; color: #1E6B45; }
  .ex-partbox { border: 1px solid #DCEBF8; border-radius: 14px; background: #FFFFFF; margin-top: 8px; }
  .ex-partbox-on { border-color: #9CC3EC; background: #FAFDFF; }
  .ex-partbox-head { display: flex; align-items: flex-start; gap: 10px; padding: 12px 14px; cursor: pointer; }
  .ex-partbox-head input { width: 18px; height: 18px; margin-top: 2px; accent-color: ${TP.blue}; }
  .ex-partbox-head strong { display: block; font-size: 14px; color: ${TP.navy}; }
  .ex-partbox-head small { display: block; font-size: 12px; color: ${TP.secondaryText}; margin-top: 2px; }
  .ex-partbox-body { padding: 0 14px 14px; }
  .ex-partbox .hz-field { display: flex; flex-direction: column; gap: 6px; margin-top: 10px; }
  .ex-partbox .hz-field > label { font-size: 12px; color: #5B6B79; }
  .ex-partbox .hz-input { min-height: 40px; border: 1px solid #BBDCF0; border-radius: 8px; padding: 0 12px; font: inherit; font-size: 14px; width: 100%; box-sizing: border-box; background: #FFFFFF; }
  .ex-partbox .ss-input { padding-left: 34px; }
  .ex-sent { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 700; color: #1E6B45; background: #E3F0E7; border-radius: 999px; padding: 2px 9px; white-space: nowrap; }
  .ex-passed-parts { display: flex; flex-direction: column; gap: 4px; }
${dhivehiInputCss(TP)}`;

// How the surah-end questions of each exam type work, for help text.
const typeRule = (type) => `${EXAM_TYPES[type]?.surahEnd ?? 1} question${type === "new_juz" ? "s start" : " starts"} at the ayah nearest the 3rd last line of a surah (student finishes the surah and starts the next one); inside a long surah, the end of a page → next page instead`;

// Label for a question's kind.
export const questionKindLabel = (kind, other) => (kind === "surah_end" ? "End of surah → next surah" : kind === "page_end" ? "End of page → next page" : other);

// ---------- small helpers ----------

export function fmtTime(t) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}
const fmtSlot = (start, end) => (end ? `${fmtTime(start)} – ${fmtTime(end)}` : fmtTime(start));
export function fmtDate(d) {
  return new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}
const toMinutes = (t) => { const [h, m] = (t || "0:0").split(":").map(Number); return h * 60 + m; };
const fromMinutes = (n) => `${String(Math.floor(n / 60) % 24).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
const hhmm = (t) => (t ? t.slice(0, 5) : "");
// "13 Dec" for a timestamp.
const fmtShort = (ts) => new Date(ts).toLocaleDateString(undefined, { day: "numeric", month: "short" });

export function StatusBadge({ status, result }) {
  const { t } = usePortalLang();
  if (status === "completed" && result) {
    return <span className={`ex-status ex-status-${result}`}>{result === "pass" ? t("Pass") : t("Not Passed")}</span>;
  }
  if (status === "absent") return <span className="ex-status ex-status-absent">{t("Absent")}</span>;
  return <span className="ex-status ex-status-scheduled">{t("Scheduled")}</span>;
}

// ---------- questions ----------

// The full passage a question asks for, first ayah to last, in Uthmani script
// with the quran.com Hafs font. The starting ayah (what the examiner reads
// out) is highlighted; a surah title and basmala appear where a new surah starts.
// A word token is markable when it has Arabic letters (not the ayah number or
// a stand-alone pause mark).
const isWord = (token) => /[\u0621-\u064A\u0671-\u06D3]/.test(token);

// `marks`: highlighted mistakes as "ayahNumber:wordIndex" keys. With
// `onToggleMark`, tapping a word highlights or clears it.
export function Passage({ first, last, marks = [], onToggleMark }) {
  const [state, setState] = useState({ status: "loading", verses: [] });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setState({ status: "loading", verses: [] });
    fetchVerses(first, last)
      .then((verses) => live && setState({ status: "ready", verses }))
      .catch(() => live && setState({ status: "error", verses: [] }));
    return () => { live = false; };
  }, [first, last, attempt]);
  if (state.status === "loading") return <div className="ex-ayah-note">Loading the ayahs…</div>;
  if (state.status === "error") {
    return (
      <div className="ex-ayah-note">
        Couldn't load the Quran text (check the internet connection).{" "}
        <button type="button" className="lc-btn" style={{ padding: "2px 8px" }} onClick={() => setAttempt((n) => n + 1)}>Retry</button>
      </div>
    );
  }
  // Group into blocks so a new surah's title sits on its own line.
  const blocks = [];
  for (const v of state.verses) {
    if (v.ayah === 1 && v.number !== first) blocks.push({ header: v.surah, verses: [] });
    if (!blocks.length) blocks.push({ verses: [] });
    blocks[blocks.length - 1].verses.push(v);
  }
  return (
    <div className="ex-mushaf" lang="ar" dir="rtl">
      {blocks.map((block, i) => (
        <div key={i}>
          {block.header && (
            <>
              <div className="ex-surah-title">سُورَةُ {SURAH_NAMES_AR[block.header - 1]}</div>
              {block.header !== 9 && <div className="ex-basmala">{BASMALA}</div>}
            </>
          )}
          <p className="ex-mushaf-text">
            {block.verses.map((v) => (
              <span key={v.number} className={v.number === first ? "ex-verse ex-verse-start" : "ex-verse"}>
                {v.text.split(/\s+/).map((token, w) => {
                  const key = `${v.number}:${w}`;
                  const marked = marks.includes(key);
                  if (!isWord(token)) return <span key={w}>{token} </span>;
                  if (!onToggleMark) return <span key={w} className={marked ? "ex-word-mistake" : undefined}>{token} </span>;
                  return (
                    <span key={w}>
                      <span
                        role="button"
                        tabIndex={0}
                        aria-pressed={marked}
                        className={`ex-word ${marked ? "ex-word-mistake" : ""}`}
                        onClick={() => onToggleMark(key)}
                        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggleMark(key); } }}
                      >{token}</span>{" "}
                    </span>
                  );
                })}
              </span>
            ))}
          </p>
        </div>
      ))}
    </div>
  );
}

// `children` (e.g. the teacher's marking controls) is shown under the passage.
// `marks` are highlighted mistakes; with `onMarksChange` the card gets a
// highlighter button to mark them by tapping words. onMarksChange takes an
// updater (marks → new marks), so quick taps never overwrite each other.
export function QuestionCard({ q, index, children, marks = [], onMarksChange }) {
  const [highlighting, setHighlighting] = useState(false);
  const [first, last] = questionRange(q);
  const toggleMark = (key) => onMarksChange((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  const p = q.prompt;
  const end = describeAyah(last);
  const endRef = end.surah === p.surah ? `ayah ${end.ayah}` : `${end.surahName} ${end.ayah}`;
  return (
    <div className="ex-q">
      <div className="ex-q-head">
        <span className="ex-q-num">Q{index + 1}</span>
        <span className={`ex-q-kind ex-q-kind-${q.kind}`}>{questionKindLabel(q.kind, "Random ayah")}</span>
        <span className="ex-lines">Recite {q.lines || LINES_PER_QUESTION} lines</span>
        <span className="ex-ayah-note">≈ {passageLines(first, last).toFixed(1)} lines</span>
        {onMarksChange && (
          <button type="button" className="ex-hl-btn" aria-pressed={highlighting} onClick={() => setHighlighting((h) => !h)}
            title={highlighting ? "Stop highlighting" : "Highlight mistakes"}>
            <Highlighter size={16} aria-hidden="true" />{highlighting ? "Done" : "Highlight mistakes"}
          </button>
        )}
      </div>
      <div className="ex-q-range">
        <strong>{p.surahName} {p.ayah}</strong> → <strong>{endRef}</strong>
        <span> · Page {p.page}{p.line ? `, line ${p.line}` : ""}</span>
      </div>
      <Passage first={first} last={last} marks={marks} onToggleMark={onMarksChange && highlighting ? toggleMark : undefined} />
      <div className="ex-ayah-note" style={{ marginTop: "6px", display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
        {highlighting
          ? <span><strong>Highlighter on:</strong> tap each word where the student made a mistake (tap again to remove).</span>
          : <span>Read out the darker blue ayah; the student recites from there to the end of the blue passage.</span>}
        {marks.length > 0 && <span className="ex-mistake-count">{marks.length} mistake{marks.length === 1 ? "" : "s"} highlighted</span>}
        {onMarksChange && highlighting && marks.length > 0 && (
          <button type="button" className="lc-btn" style={{ padding: "2px 10px" }} onClick={() => onMarksChange(() => [])}>Clear all</button>
        )}
      </div>
      {children}
    </div>
  );
}

function QuestionsModal({ candidate, teacherName, onClose, onRegenerate, busy }) {
  const thilawa = candidate.exam_type === "thilawa";
  return (
    <div className="lc-modal-backdrop" onClick={onClose}>
      <div className="lc-modal-sheet" onClick={(e) => e.stopPropagation()} style={{ maxWidth: "720px" }} role="dialog" aria-label={`Questions for ${candidate.student_name}`}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", marginBottom: "4px" }}>
          <div style={{ fontWeight: 700, fontSize: "16px" }}>{candidate.student_name}</div>
          <button className="lc-btn" style={{ padding: "6px 10px" }} onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <div style={{ fontSize: "13px", color: TP.secondaryText, marginBottom: "14px" }}>
          {examTypeLabel(candidate.exam_type)} · {fmtSlot(candidate.start_time, candidate.end_time)} · {teacherName} · {describePart(candidate)}
          {!thilawa && <> · {candidate.questions.length} questions</>}
        </div>
        {thilawa ? (
          <div className="ex-ayah-note" style={{ fontSize: "13px" }}>
            The student reads {describePageRange(candidate.from_page, candidate.to_page).toLowerCase()} of the Mushaf. The examiner marks each mistake on the page, with its kind, when they start the exam.
          </div>
        ) : (
          <>
            {onRegenerate && (
              <button type="button" className="lc-btn" style={{ marginBottom: "14px" }} disabled={busy} onClick={onRegenerate}>
                <RotateCw size={14} aria-hidden="true" style={{ marginRight: "6px", verticalAlign: "-2px" }} />
                {busy ? "Generating…" : "Generate new questions"}
              </button>
            )}
            {candidate.questions.map((q, i) => <QuestionCard key={`${q.prompt.number}-${i}`} q={q} index={i} />)}
          </>
        )}
      </div>
    </div>
  );
}

export function PartBadge({ type }) {
  const { t } = usePortalLang();
  return <span className={`ex-part ex-part-${type}`}>{t(examTypeLabel(type))}</span>;
}

// The juz buttons for one Hifz part.
function JuzPicker({ value, onChange, label }) {
  const toggle = (j) => onChange(value.includes(j) ? value.filter((x) => x !== j) : [...value, j]);
  return (
    <div className="ex-juz-grid" role="group" aria-label={label}>
      {Array.from({ length: 30 }, (_, i) => i + 1).map((j) => (
        <button key={j} type="button" className="ex-juz" aria-pressed={value.includes(j)} aria-label={`Juz ${j}`} onClick={() => toggle(j)}>{j}</button>
      ))}
    </div>
  );
}

const HIFZ_PARTS = ["new_juz", "muraja"];
const PART_ORDER = { new_juz: 0, muraja: 1, thilawa: 2 };
const emptyPart = (on) => ({ on, juz: [], count: DEFAULT_QUESTIONS });

// ---------- admin: schedule exams ----------

export function AdminExamScheduler({ students, teachers, showToast, tabs }) {
  const [kind, setKind] = useState("hifz"); // hifz | thilawa: which section
  const [sessions, setSessions] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState({}); // kind → selected exam id
  const [newTitle, setNewTitle] = useState("");
  const [newDate, setNewDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [creating, setCreating] = useState(false);
  const [addStudentId, setAddStudentId] = useState("");
  const [addTeacherId, setAddTeacherId] = useState("");
  const [addStart, setAddStart] = useState("09:00");
  const [addEnd, setAddEnd] = useState("09:30");
  const [parts, setParts] = useState({ new_juz: emptyPart(true), muraja: emptyPart(false) });
  const [pages, setPages] = useState({ from: "", to: "" });
  const [pickerKey, setPickerKey] = useState(0);
  const [adding, setAdding] = useState(false);
  const [viewId, setViewId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [sending, setSending] = useState(null); // student ids being messaged
  const toastRef = useRef(showToast);
  toastRef.current = showToast;

  const load = useCallback(async () => {
    setLoading(true);
    const [s, c] = await Promise.all([
      supabase.from("exam_sessions").select("*").order("exam_date", { ascending: false }),
      supabase.from("exam_candidates").select("*").order("start_time"),
    ]);
    if (s.error || c.error) toastRef.current("Couldn't load exams. Please try again.");
    else {
      setSessions(s.data);
      setCandidates(c.data);
    }
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const kindOf = (s) => s.kind || "hifz";
  const kindSessions = sessions.filter((s) => kindOf(s) === kind);
  const selectedId = kindSessions.some((s) => s.id === selected[kind]) ? selected[kind] : kindSessions[0]?.id ?? null;
  const setSelectedId = (id) => setSelected((prev) => ({ ...prev, [kind]: id }));
  const teacherLabel = (id) => teachers.find((t) => t.id === id)?.name || "No examiner";
  const session = sessions.find((s) => s.id === selectedId) || null;
  const sessionCandidates = candidates
    .filter((c) => c.session_id === selectedId)
    .sort((a, b) => a.start_time.localeCompare(b.start_time) || a.student_name.localeCompare(b.student_name) || PART_ORDER[a.exam_type] - PART_ORDER[b.exam_type]);
  const viewing = candidates.find((c) => c.id === viewId) || null;
  const patchLocal = (row) => setCandidates((prev) => prev.map((c) => (c.id === row.id ? row : c)));

  const createSession = async () => {
    if (!newTitle.trim()) { showToast("Give the exam a name."); return; }
    if (!newDate) { showToast("Pick the exam date."); return; }
    setCreating(true);
    const { data, error } = await supabase.from("exam_sessions").insert({ title: newTitle.trim(), exam_date: newDate, kind }).select("*").single();
    setCreating(false);
    if (error) { showToast("Couldn't create the exam. Please try again."); return; }
    setSessions((prev) => [data, ...prev].sort((a, b) => b.exam_date.localeCompare(a.exam_date)));
    setSelectedId(data.id);
    setNewTitle("");
    showToast("Exam created — now add the students");
  };

  const deleteSession = async (target) => {
    const count = new Set(candidates.filter((c) => c.session_id === target.id).map((c) => c.student_id)).size;
    if (!(await confirmDialog({
      title: `Delete "${target.title}"?`,
      message: `This removes the exam and its ${count} scheduled student${count === 1 ? "" : "s"}. Exam reports teachers already submitted are kept.`,
      confirmLabel: "Delete exam",
    }))) return;
    const { error } = await supabase.from("exam_sessions").delete().eq("id", target.id);
    if (error) { showToast("Couldn't delete the exam. Please try again."); return; }
    setSessions((prev) => prev.filter((s) => s.id !== target.id));
    setCandidates((prev) => prev.filter((c) => c.session_id !== target.id));
    showToast("Exam deleted");
  };

  // Another student already with this examiner at an overlapping time. The
  // same student's other part is in the same slot on purpose.
  const clashFor = (teacherId, start, end, ignore) => {
    if (!teacherId) return null;
    const s = toMinutes(start);
    const e = end ? toMinutes(end) : s + 1;
    return sessionCandidates.find((c) => c.id !== ignore?.id && c.student_id !== ignore?.student_id && c.teacher_id === teacherId && c.status === "scheduled"
      && s < (c.end_time ? toMinutes(c.end_time) : toMinutes(c.start_time) + 1) && toMinutes(c.start_time) < e) || null;
  };

  // The parts this student already has in the exam.
  const partsOf = (studentId) => new Set(sessionCandidates.filter((c) => c.student_id === studentId).map((c) => c.exam_type));
  const has = partsOf(addStudentId);

  const addCandidate = async () => {
    const student = students.find((s) => s.id === addStudentId);
    if (!student) { showToast("Choose a student."); return; }
    if (!addTeacherId) { showToast("Choose the examining teacher."); return; }
    if (!addStart) { showToast("Set the exam time."); return; }
    if (addEnd && toMinutes(addEnd) <= toMinutes(addStart)) { showToast("The end time must be after the start time."); return; }
    const clash = clashFor(addTeacherId, addStart, addEnd, { student_id: student.id });
    if (clash) { showToast(`${teacherLabel(addTeacherId)} is already examining ${clash.student_name} at ${fmtSlot(clash.start_time, clash.end_time)}.`); return; }
    const base = { session_id: selectedId, student_id: student.id, student_name: student.name, teacher_id: addTeacherId, start_time: addStart, end_time: addEnd || null };
    const rows = [];
    if (kind === "thilawa") {
      const from = Number(pages.from), to = Number(pages.to || pages.from);
      if (!(from >= 1 && from <= 604)) { showToast("Choose the pages to read (1–604)."); return; }
      if (!(to >= from && to <= 604)) { showToast("The last page must be on or after the first page."); return; }
      if (has.has("thilawa")) { showToast(`${student.name} is already in this exam.`); return; }
      rows.push({ ...base, exam_type: "thilawa", juz: [], from_page: from, to_page: to, question_count: 1, questions: [{ kind: "thilawa", fromPage: from, toPage: to }] });
    } else {
      const chosen = HIFZ_PARTS.filter((p) => parts[p].on && !has.has(p));
      if (!chosen.length) { showToast(has.size ? `${student.name} already has these parts in this exam.` : "Tick New juz, Muraja'ah or both."); return; }
      for (const p of chosen) {
        const label = examTypeLabel(p);
        if (!parts[p].juz.length) { showToast(`Select the juz for the ${label}.`); return; }
        let questions;
        try { questions = generateExamQuestions({ type: p, juz: parts[p].juz, count: parts[p].count }); } catch (e) { showToast(`${label}: ${e.message}`); return; }
        rows.push({ ...base, exam_type: p, juz: [...parts[p].juz].sort((a, b) => a - b), question_count: questions.length, questions });
      }
    }
    setAdding(true);
    const { data, error } = await supabase.from("exam_candidates").insert(rows).select("*");
    setAdding(false);
    if (error) {
      showToast(error.code === "23505" ? `${student.name} is already in this exam.` : "Couldn't add the student. Please try again.");
      return;
    }
    setCandidates((prev) => [...prev, ...data]);
    // Ready for the next student: next slot of the same length, same examiner.
    const length = addEnd ? toMinutes(addEnd) - toMinutes(addStart) : 0;
    const nextStart = addEnd || addStart;
    setAddStart(nextStart);
    setAddEnd(length ? fromMinutes(toMinutes(nextStart) + length) : "");
    setAddStudentId("");
    setParts((prev) => ({ new_juz: { ...prev.new_juz, juz: [] }, muraja: { ...prev.muraja, juz: [] } }));
    setPages({ from: "", to: "" });
    setPickerKey((k) => k + 1);
    showToast(kind === "thilawa"
      ? `${student.name} added — ${describePageRange(rows[0].from_page, rows[0].to_page)}`
      : `${student.name} added — ${data.map((c) => `${examTypeLabel(c.exam_type)} (${c.questions.length} questions)`).join(" + ")}`);
  };

  const updateCandidate = async (c, patch, okMessage) => {
    const { data, error } = await supabase.from("exam_candidates").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", c.id).select("*").single();
    if (error) { showToast("Couldn't save the change. Please try again."); return null; }
    patchLocal(data);
    if (okMessage) showToast(okMessage);
    return data;
  };

  const changeTeacher = (c, teacherId) => {
    const clash = clashFor(teacherId, c.start_time, c.end_time, c);
    if (clash) { showToast(`${teacherLabel(teacherId)} is already examining ${clash.student_name} at that time.`); return; }
    updateCandidate(c, { teacher_id: teacherId || null }, "Examiner updated");
  };

  const changeTime = (c, field, value) => {
    const start = field === "start_time" ? value : hhmm(c.start_time);
    const end = field === "end_time" ? value : hhmm(c.end_time);
    if (!start || hhmm(c[field]) === value) return;
    if (end && toMinutes(end) <= toMinutes(start)) { showToast("The end time must be after the start time."); return; }
    const clash = clashFor(c.teacher_id, start, end, c);
    if (clash) { showToast(`${teacherLabel(c.teacher_id)} is already examining ${clash.student_name} at that time.`); return; }
    updateCandidate(c, { [field]: value || null }, "Time updated");
  };

  const regenerate = async (c) => {
    setBusyId(c.id);
    try {
      await updateCandidate(c, { questions: generateExamQuestions({ type: c.exam_type, juz: c.juz, count: c.question_count }) }, "New questions generated");
    } catch (e) { showToast(e.message); }
    setBusyId(null);
  };

  const removeCandidate = async (c) => {
    const note = c.status === "completed" ? " Their submitted exam report is kept." : "";
    const what = kind === "hifz" ? ` (${examTypeLabel(c.exam_type)})` : "";
    if (!(await confirmDialog({ title: `Remove ${c.student_name}${what} from this exam?`, message: `This part's time slot and questions are deleted.${note}`, confirmLabel: "Remove" }))) return;
    const { error } = await supabase.from("exam_candidates").delete().eq("id", c.id);
    if (error) { showToast("Couldn't remove the student. Please try again."); return; }
    setCandidates((prev) => prev.filter((x) => x.id !== c.id));
    if (viewId === c.id) setViewId(null);
    showToast(`${c.student_name} removed from the exam`);
  };

  // ---- exam message ----
  // One message per student with all their parts: { student, rows }.
  const byStudent = [];
  for (const c of sessionCandidates) {
    let entry = byStudent.find((x) => x.studentId === c.student_id);
    if (!entry) { entry = { studentId: c.student_id, rows: [] }; byStudent.push(entry); }
    entry.rows.push(c);
  }
  const messageFor = ({ studentId, rows }) => {
    const student = students.find((s) => s.id === studentId);
    if (!student) return null;
    const first = rows[0];
    return {
      student,
      exam: {
        title: session.title, date: session.exam_date, start: first.start_time, end: first.end_time,
        examiner: teacherLabel(first.teacher_id) === "No examiner" ? "" : teacherLabel(first.teacher_id),
        parts: rows.map((c) => ({ exam_type: c.exam_type, juz: c.juz, from_page: c.from_page, to_page: c.to_page })),
      },
    };
  };
  const reachable = (s) => s && (s.phone || s.email || s.userId);
  const waiting = byStudent.filter((x) => x.rows.some((c) => c.status === "scheduled"));
  const notSent = waiting.filter((x) => x.rows.some((c) => !c.notified_at));
  const [savingList, setSavingList] = useState(null); // which PDF is being made
  // forStudents: one list in time order with no examiners or IDs, to send to the students.
  const downloadExamList = async (forStudents) => {
    setSavingList(forStudents ? "students" : "examiners");
    try {
      const count = (n) => `${n} student${n === 1 ? "" : "s"}`;
      const date = session ? `${fmtDate(session.exam_date)} · ` : "";
      let list;
      if (forStudents) {
        const [all] = examListGroups(sessionCandidates, students, () => "");
        list = {
          subtitle: `${date}${count(byStudent.length)}`,
          head: ["#", "Time", "Student", "Juz / pages"], cols: [0.07, 0.27, 0.33, 0.33],
          sections: [{ rows: (all?.rows || []).map(([n, time, name, , part]) => [n, time, name, part]) }],
        };
      } else {
        const groups = examListGroups(sessionCandidates, students, (id) => teachers.find((t) => t.id === id)?.name || "");
        list = {
          subtitle: `${date}${count(byStudent.length)} · ${groups.length} examiner${groups.length === 1 ? "" : "s"}`,
          head: EXAM_LIST_HEAD,
          sections: groups.map((g) => ({ heading: `Examiner: ${g.examiner}`, note: count(g.rows.length), rows: g.rows })),
        };
      }
      const blob = await buildExamListPdf({ title: session ? session.title : "Exam", ...list });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `exam-${forStudents ? "times" : "list-examiners"}-${session?.title || "exam"}-${session?.exam_date || ""}`.replace(/[^\w-]+/g, "-").replace(/-+/g, "-").replace(/-$/, "") + ".pdf";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch {
      showToast("Couldn't make the PDF. Please try again.");
    }
    setSavingList(null);
  };

  const sendMessages = async (group, again = false) => {
    const items = group.map(messageFor).filter((x) => reachable(x?.student));
    const missing = group.length - items.length;
    if (!items.length) { showToast("None of these students has a phone number, email or portal login."); return; }
    const one = items.length === 1 ? items[0] : null;
    if (!(await confirmDialog({
      title: one ? `Send the exam message to ${one.student.name}?` : `Send the exam message to ${items.length} students?`,
      message: (one
        ? `Their date, time, examiner and part, by SMS${one.student.phone ? ` to ${one.student.phone}` : ""} (and email / student portal if they have them).`
        : `Each gets their own date, time, examiner and part, by SMS (and email / student portal if they have them).`)
        + (again ? " They were sent it before." : "")
        + (missing ? ` ${missing} student${missing === 1 ? " has" : "s have"} no phone, email or login and won't get it.` : "")
        + " The wording is under Notifications → Templates → Exam schedule.",
      confirmLabel: "Send", danger: false,
    }))) return;
    setSending(new Set(items.map((i) => i.student.id)));
    const res = await sendExamMessages(items, session.title);
    if (res.sent?.length) {
      const ids = sessionCandidates.filter((c) => res.sent.includes(c.student_id)).map((c) => c.id);
      const now = new Date().toISOString();
      const { data } = await supabase.from("exam_candidates").update({ notified_at: now }).in("id", ids).select("*");
      if (data) setCandidates((prev) => prev.map((c) => data.find((d) => d.id === c.id) || c));
    }
    setSending(null);
    showToast(res.ok ? `Exam message sent to ${res.sent.length}. ${res.message}` : res.message);
  };

  const pickStudent = (id) => {
    setAddStudentId(id);
    const own = students.find((s) => s.id === id)?.teacherId;
    if (own && !addTeacherId) setAddTeacherId(own);
  };
  const setPart = (p, patch) => setParts((prev) => ({ ...prev, [p]: { ...prev[p], ...patch } }));

  // Hifz: a student stays in the list until they have both parts.
  const full = new Set(byStudent.filter((x) => (kind === "thilawa" ? x.rows.length >= 1 : x.rows.length >= 2)).map((x) => x.studentId));
  const studentOptions = students
    .filter((s) => !full.has(s.id))
    .slice().sort((a, b) => a.name.localeCompare(b.name))
    .map((s) => ({ value: s.id, label: s.studentCode ? `${s.name} · ${s.studentCode}` : s.name, keywords: `${s.className || ""} ${s.studentCode || ""}` }));
  const teacherOptions = teachers.slice().sort((a, b) => a.name.localeCompare(b.name));
  const doneCount = sessionCandidates.filter((c) => c.status === "completed").length;
  const studentCount = byStudent.length;
  const pageCount = pages.from ? Math.max(0, Number(pages.to || pages.from) - Number(pages.from) + 1) : 0;

  return (
    <div className="tp-adminexams-page">
      <style>{`
        .tp-adminexams-page { position: relative; margin: -28px -32px; padding: 32px; min-height: calc(100% + 56px); overflow: hidden; box-sizing: border-box; }
        @media (max-width: 820px) { .tp-adminexams-page { margin: -18px -16px; padding: 24px; min-height: calc(100% + 36px); } }
        @media (max-width: 640px) { .tp-adminexams-page { padding: 20px; } }
        ${examCss()}
      `}</style>
      <div className="tp-header">
        <div className="tp-title-group">
          <span className="tp-title-icon" aria-hidden="true"><CalendarDays size={22} /></span>
          <div>
            <h1 className="tp-title">Schedule Exams</h1>
            <div className="tp-subtext" style={{ margin: 0 }}>Add ready students, assign examiners and times — Hifz questions are generated from their juz</div>
          </div>
        </div>
        {tabs}
      </div>

      <div className="ex-kind" role="group" aria-label="Kind of exam">
        <button type="button" aria-pressed={kind === "hifz"} onClick={() => setKind("hifz")}><BookOpen size={16} aria-hidden="true" />Hifz exams</button>
        <button type="button" aria-pressed={kind === "thilawa"} onClick={() => setKind("thilawa")}><BookMarked size={16} aria-hidden="true" />Thilawa exams</button>
      </div>

      <div className="ex-root">
      <div className="ex-layout">
        <div className="tp-card">
          <div style={{ fontSize: "15px", fontWeight: 700, marginBottom: "12px" }}>New {kind === "thilawa" ? "Thilawa" : "Hifz"} exam</div>
          <label className="ex-label" htmlFor="ex-new-title">Exam name</label>
          <input id="ex-new-title" className="lc-input" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder={kind === "thilawa" ? "e.g. Thilawa exam — December" : "e.g. Hifz exam — December"} />
          <label className="ex-label" htmlFor="ex-new-date" style={{ marginTop: "10px" }}>Date</label>
          <input id="ex-new-date" className="lc-input" type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} />
          {kind === "hifz" && <div style={{ fontSize: "12px", color: TP.secondaryText, marginTop: "8px" }}>You choose New juz, Muraja'ah or both for each student as you add them.</div>}
          <button type="button" className="tp-btn-gradient" style={{ marginTop: "12px", width: "100%" }} disabled={creating} onClick={createSession}>
            <Plus size={16} aria-hidden="true" />{creating ? "Creating…" : "Create exam"}
          </button>

          <div style={{ fontSize: "15px", fontWeight: 700, margin: "22px 0 10px" }}>{kind === "thilawa" ? "Thilawa exams" : "Hifz exams"}</div>
          {loading ? (
            <div className="lc-loading-row"><span className="lc-spinner"></span>Loading…</div>
          ) : kindSessions.length === 0 ? (
            <div className="ex-empty">No exams yet.</div>
          ) : kindSessions.map((s) => {
            const n = new Set(candidates.filter((c) => c.session_id === s.id).map((c) => c.student_id)).size;
            return (
              <div key={s.id} className="ex-session-row">
                <button type="button" className="ex-session" aria-current={s.id === selectedId} onClick={() => setSelectedId(s.id)}>
                  <div className="ex-session-title">{s.title}</div>
                  <div className="ex-session-meta">{fmtDate(s.exam_date)} · {n} student{n === 1 ? "" : "s"}</div>
                </button>
                <button type="button" className="ex-session-del" onClick={() => deleteSession(s)} aria-label={`Delete exam ${s.title}`} title="Delete exam">
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>

        {session ? (
          <div>
            <div className="tp-card" style={{ marginBottom: "20px" }}>
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "10px", flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: "18px", fontWeight: 700 }}>{session.title}</div>
                  <div style={{ fontSize: "13px", color: TP.secondaryText, marginTop: "2px" }}>
                    {fmtDate(session.exam_date)} · {studentCount} student{studentCount === 1 ? "" : "s"} · {doneCount} of {sessionCandidates.length} marked
                  </div>
                </div>
                <button type="button" className="lc-btn lc-btn-danger" onClick={() => deleteSession(session)}>
                  <Trash2 size={14} aria-hidden="true" style={{ marginRight: "6px", verticalAlign: "-2px" }} />Delete exam
                </button>
              </div>

              <div style={{ fontSize: "15px", fontWeight: 700, margin: "20px 0 12px" }}>Add a student</div>
              <div className="ex-add-grid">
                <div className="ex-span-2">
                  <span className="ex-label">Student</span>
                  <SearchableSelect value={addStudentId} onChange={pickStudent} placeholder="Select student" options={studentOptions} />
                </div>
                <div>
                  <label className="ex-label" htmlFor="ex-add-teacher">Examiner</label>
                  <select id="ex-add-teacher" className="lc-select" value={addTeacherId} onChange={(e) => setAddTeacherId(e.target.value)}>
                    <option value="">Select teacher</option>
                    {teacherOptions.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="ex-label" htmlFor="ex-add-start">Start time</label>
                  <input id="ex-add-start" className="lc-input" type="time" value={addStart} onChange={(e) => setAddStart(e.target.value)} />
                </div>
                <div>
                  <label className="ex-label" htmlFor="ex-add-end">End time</label>
                  <input id="ex-add-end" className="lc-input" type="time" value={addEnd} onChange={(e) => setAddEnd(e.target.value)} />
                </div>
              </div>

              {kind === "hifz" ? (
                <div style={{ marginTop: "14px" }}>
                  <span className="ex-label">Exam parts — tick both if the student takes New juz and Muraja'ah together</span>
                  {HIFZ_PARTS.map((p) => {
                    const part = parts[p];
                    const already = has.has(p);
                    const on = part.on && !already;
                    return (
                      <div key={p} className={`ex-partbox ${on ? "ex-partbox-on" : ""}`}>
                        <label className="ex-partbox-head">
                          <input type="checkbox" checked={on} disabled={already} onChange={(e) => setPart(p, { on: e.target.checked })} />
                          <span><strong>{examTypeLabel(p)}</strong>
                            <small>{already ? "Already added for this student" : `${EXAM_TYPES[p].surahEnd} question${EXAM_TYPES[p].surahEnd === 1 ? "" : "s"} from the end of a surah (or page), the rest at random ayahs`}</small>
                          </span>
                        </label>
                        {on && (
                          <div className="ex-partbox-body">
                            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", marginBottom: "8px" }}>
                              <span className="ex-label" style={{ margin: 0 }}>Juz {part.juz.length > 0 && `— ${describeJuzList(part.juz)}`}</span>
                              <label className="ex-label" style={{ margin: "0 0 0 auto", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                                Questions
                                <input className="lc-input" style={{ width: "72px" }} type="number" min="1" max={MAX_QUESTIONS} value={part.count}
                                  aria-label={`Number of ${examTypeLabel(p)} questions`}
                                  onChange={(e) => setPart(p, { count: Math.max(1, Math.min(MAX_QUESTIONS, Number(e.target.value) || 1)) })} />
                              </label>
                            </div>
                            <JuzPicker value={part.juz} onChange={(juz) => setPart(p, { juz })} label={`Juz for the ${examTypeLabel(p)}`} />
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <div style={{ fontSize: "12px", color: TP.secondaryText, marginTop: "8px" }}>
                    Every question is {LINES_PER_QUESTION} lines, in random order. With both parts, the student gets two sets of questions in the same time slot, each marked and passed on its own.
                  </div>
                </div>
              ) : (
                <div style={{ marginTop: "14px" }}>
                  <span className="ex-label">Pages to read</span>
                  <div className="ex-partbox ex-partbox-on">
                    <div className="ex-partbox-body" style={{ paddingTop: "12px" }}>
                      <SurahAyahPicker key={pickerKey} id="ex-th" label="Fill from a surah (optional)" onPick={(r) => setPages({ from: String(r.fromPage), to: String(r.toPage) })} />
                      <div className="ex-add-grid" style={{ marginTop: "10px" }}>
                        <div>
                          <label className="ex-label" htmlFor="ex-th-from">From page</label>
                          <input id="ex-th-from" className="lc-input" type="number" min="1" max="604" value={pages.from} onChange={(e) => setPages((p) => ({ ...p, from: e.target.value }))} placeholder="e.g. 582" />
                        </div>
                        <div>
                          <label className="ex-label" htmlFor="ex-th-to">To page</label>
                          <input id="ex-th-to" className="lc-input" type="number" min={pages.from || 1} max="604" value={pages.to} onChange={(e) => setPages((p) => ({ ...p, to: e.target.value }))} placeholder="Same page" />
                        </div>
                      </div>
                    </div>
                  </div>
                  <div style={{ fontSize: "12px", color: TP.secondaryText, marginTop: "8px" }}>
                    {pageCount > 0 ? `${describePageRange(Number(pages.from), Number(pages.to || pages.from))} (${pageCount} page${pageCount === 1 ? "" : "s"}). ` : ""}
                    The examiner sees these pages of the Mushaf and marks each mistake on the word, with its kind, like Listen &amp; mark in Thilawa.
                  </div>
                </div>
              )}
              <button type="button" className="tp-btn-gradient" style={{ marginTop: "16px" }} disabled={adding} onClick={addCandidate}>
                <Plus size={16} aria-hidden="true" />{adding ? "Adding…" : kind === "thilawa" ? "Add student" : "Add student & generate questions"}
              </button>
            </div>

            <div className="tp-card">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", flexWrap: "wrap", marginBottom: "12px" }}>
                <div style={{ fontSize: "15px", fontWeight: 700 }}>Students in this exam</div>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                {sessionCandidates.length > 0 && (
                  <>
                    <button type="button" className="lc-btn" disabled={!!savingList} onClick={() => downloadExamList(false)} title="Each examiner's students under their name">
                      <Download size={14} aria-hidden="true" style={{ marginRight: "6px", verticalAlign: "-2px" }} />{savingList === "examiners" ? "Making PDF…" : "PDF for examiners"}
                    </button>
                    <button type="button" className="lc-btn" disabled={!!savingList} onClick={() => downloadExamList(true)} title="Every student's time and juz, without examiners — to send to students">
                      <Download size={14} aria-hidden="true" style={{ marginRight: "6px", verticalAlign: "-2px" }} />{savingList === "students" ? "Making PDF…" : "PDF for students"}
                    </button>
                  </>
                )}
                {waiting.length > 0 && (
                  notSent.length > 0 ? (
                    <button type="button" className="tp-btn-gradient" style={{ height: "38px", minHeight: "38px", fontSize: "13px" }} disabled={!!sending} onClick={() => sendMessages(notSent)}>
                      <Send size={15} aria-hidden="true" />{sending ? "Sending…" : `Send exam message to ${notSent.length}${notSent.length < waiting.length ? " not sent yet" : ""}`}
                    </button>
                  ) : (
                    <button type="button" className="lc-btn" disabled={!!sending} onClick={() => sendMessages(waiting, true)}>
                      <Send size={14} aria-hidden="true" style={{ marginRight: "6px", verticalAlign: "-2px" }} />{sending ? "Sending…" : "Send exam message again to all"}
                    </button>
                  )
                )}
                </div>
              </div>
              {sessionCandidates.length === 0 ? (
                <div className="ex-empty">No students added yet.</div>
              ) : (
                <div className="ex-table-wrap">
                  <table className="ex-table">
                    <thead>
                      <tr><th>Time</th><th>Student</th><th>Part</th><th>Examiner</th><th>Status</th><th>Message</th><th></th></tr>
                    </thead>
                    <tbody>
                      {sessionCandidates.map((c) => {
                        const locked = c.status !== "scheduled";
                        const entry = byStudent.find((x) => x.studentId === c.student_id);
                        const student = students.find((s) => s.id === c.student_id);
                        return (
                          <tr key={c.id}>
                            <td data-label="Time" className={locked ? undefined : "ex-td-time"} style={{ whiteSpace: "nowrap" }}>
                              {locked ? fmtSlot(c.start_time, c.end_time) : (
                                <div className="ex-time-pair">
                                  <input className="lc-input ex-time-input" type="time" aria-label={`Start time for ${c.student_name}`} defaultValue={hhmm(c.start_time)} onBlur={(e) => changeTime(c, "start_time", e.target.value)} />
                                  –
                                  <input className="lc-input ex-time-input" type="time" aria-label={`End time for ${c.student_name}`} defaultValue={hhmm(c.end_time)} onBlur={(e) => changeTime(c, "end_time", e.target.value)} />
                                </div>
                              )}
                            </td>
                            <td data-label="Student" style={{ fontWeight: 600 }}>{c.student_name}</td>
                            <td data-label="Part">
                              <div><PartBadge type={c.exam_type} /> <span style={{ whiteSpace: "nowrap" }}>{describePart(c)}</span></div>
                              {c.exam_type !== "thilawa" && <div style={{ fontSize: "12px", color: TP.secondaryText }}>{c.questions.length} questions</div>}
                            </td>
                            <td data-label="Examiner" style={{ minWidth: "150px" }}>
                              {locked ? teacherLabel(c.teacher_id) : (
                                <select className="lc-select" aria-label={`Examiner for ${c.student_name}`} value={c.teacher_id || ""} onChange={(e) => changeTeacher(c, e.target.value)}>
                                  <option value="">Select teacher</option>
                                  {teacherOptions.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                                </select>
                              )}
                            </td>
                            <td data-label="Status"><StatusBadge status={c.status} result={c.final_result} /></td>
                            <td data-label="Message">
                              {c.notified_at
                                ? <span className="ex-sent" title={new Date(c.notified_at).toLocaleString()}><Check size={13} aria-hidden="true" />Sent {fmtShort(c.notified_at)}</span>
                                : !reachable(student) ? <span className="ex-ayah-note" title="No phone, email or portal login">No contact</span>
                                : <span className="ex-ayah-note">Not sent</span>}
                            </td>
                            <td className="ex-td-actions">
                              <div className="ex-row-actions">
                                <button type="button" className="lc-btn" onClick={() => setViewId(c.id)}>
                                  <Eye size={14} aria-hidden="true" style={{ marginRight: "4px", verticalAlign: "-2px" }} />{c.exam_type === "thilawa" ? "Details" : "Questions"}
                                </button>
                                {!locked && c.exam_type !== "thilawa" && (
                                  <button type="button" className="lc-btn" disabled={busyId === c.id} onClick={() => regenerate(c)} aria-label={`Generate new questions for ${c.student_name}`}>
                                    <RotateCw size={14} aria-hidden="true" />
                                  </button>
                                )}
                                {!locked && reachable(student) && entry.rows[0].id === c.id && (
                                  <button type="button" className="lc-btn" disabled={!!sending} onClick={() => sendMessages([entry], !!c.notified_at)}
                                    aria-label={`Send the exam message to ${c.student_name}`} title={c.notified_at ? "Send the exam message again" : "Send the exam message"}>
                                    <Send size={14} aria-hidden="true" />
                                  </button>
                                )}
                                <button type="button" className="lc-btn lc-btn-danger" onClick={() => removeCandidate(c)} aria-label={`Remove ${c.student_name} (${examTypeLabel(c.exam_type)}) from this exam`}>
                                  <Trash2 size={14} aria-hidden="true" style={{ marginRight: "4px", verticalAlign: "-2px" }} />Remove
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : !loading && (
          <div className="tp-card ex-empty">Create {kind === "thilawa" ? "a Thilawa" : "a Hifz"} exam to start adding students.</div>
        )}
      </div>
      </div>

      {viewing && (
        <QuestionsModal
          candidate={viewing}
          teacherName={teacherLabel(viewing.teacher_id)}
          onClose={() => setViewId(null)}
          onRegenerate={viewing.status === "scheduled" ? () => regenerate(viewing) : null}
          busy={busyId === viewing.id}
        />
      )}
    </div>
  );
}

// ---------- admin: passed students (for the awards ceremony) ----------

// One row per student per exam, with every part they passed in it.
export function passedList(candidates, sessions, students) {
  const rows = new Map();
  for (const c of candidates) {
    if (c.final_result !== "pass") continue;
    const s = sessions.find((x) => x.id === c.session_id);
    if (!s) continue;
    const key = `${c.session_id}|${c.student_id}`;
    if (!rows.has(key)) {
      const st = students.find((x) => x.id === c.student_id);
      rows.set(key, { key, studentId: c.student_id, name: c.student_name, studentCode: st?.studentCode || "", className: st?.className || "",
        phone: st?.phone || "", sessionId: s.id, exam: s.title, kind: s.kind || "hifz", date: s.exam_date, parts: [], teacherIds: [] });
    }
    const r = rows.get(key);
    r.parts.push(c);
    if (c.teacher_id && !r.teacherIds.includes(c.teacher_id)) r.teacherIds.push(c.teacher_id);
  }
  for (const r of rows.values()) r.parts.sort((a, b) => PART_ORDER[a.exam_type] - PART_ORDER[b.exam_type]);
  return [...rows.values()].sort((a, b) => b.date.localeCompare(a.date) || a.exam.localeCompare(b.exam) || a.name.localeCompare(b.name));
}
const partsText = (r) => r.parts.map((c) => `${examTypeLabel(c.exam_type).replace(/ exam$/, "")} (${describePart(c)})`).join(", ");

// Saves a table as a CSV file that Excel opens with Dhivehi / Arabic intact.
function downloadCsv(head, rows, name) {
  const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [head, ...rows].map((row) => row.map(cell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name.replace(/[^\w-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || "list"}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// Opens a printable page of a table (Print, or Save as PDF).
function printTable({ title, subtitle, head, rows }, showToast) {
  const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
  const w = window.open("", "_blank");
  if (!w) { showToast("Allow pop-ups to print the list."); return; }
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
    body { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; color: #1B2733; margin: 28px; }
    h1 { font-size: 20px; margin: 0 0 4px; color: #123B67; } p { margin: 0 0 16px; color: #5B6B79; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; } th, td { border: 1px solid #C9D8E6; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #EAF4FB; } tr:nth-child(even) td { background: #F8FBFE; }
  </style></head><body><h1>${esc(title)}</h1><p>${esc(subtitle)}</p>
  <table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>
  ${rows.map((row) => `<tr>${row.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}
  </tbody></table><script>window.onload = () => { window.print(); };<\/script></body></html>`);
  w.document.close();
}

// An exam's students under each examiner (by name, "No examiner" last), each
// examiner's students in time order with a student's parts together.
// → [{ examiner, rows: [[#, Time, Student, Student ID, Juz / pages]] }]
export function examListGroups(candidates, students, teacherName) {
  const groups = new Map();
  for (const c of candidates) {
    const examiner = teacherName(c.teacher_id) || "No examiner";
    if (!groups.has(examiner)) groups.set(examiner, []);
    const list = groups.get(examiner);
    let r = list.find((x) => x.studentId === c.student_id);
    if (!r) { r = { studentId: c.student_id, first: c, parts: [] }; list.push(r); }
    r.parts.push(c);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === "No examiner") - (b === "No examiner") || a.localeCompare(b))
    .map(([examiner, list]) => ({
      examiner,
      rows: list
        .sort((a, b) => a.first.start_time.localeCompare(b.first.start_time) || a.first.student_name.localeCompare(b.first.student_name))
        .map((r, i) => {
          r.parts.sort((a, b) => PART_ORDER[a.exam_type] - PART_ORDER[b.exam_type]);
          const part = r.parts.length === 1 && r.parts[0].exam_type === "thilawa" ? describePart(r.parts[0]) : partsText(r);
          return [i + 1, fmtSlot(r.first.start_time, r.first.end_time), r.first.student_name, students.find((s) => s.id === r.studentId)?.studentCode || "", part];
        }),
    }));
}
export const EXAM_LIST_HEAD = ["#", "Time", "Student", "Student ID", "Juz / pages"];

export function AdminPassedStudents({ students, teachers, showToast, tabs }) {
  const [data, setData] = useState(null);
  const [examId, setExamId] = useState("");
  const [part, setPart] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const toastRef = useRef(showToast);
  toastRef.current = showToast;

  useEffect(() => {
    Promise.all([
      supabase.from("exam_sessions").select("*").order("exam_date", { ascending: false }),
      supabase.from("exam_candidates").select("id, session_id, student_id, student_name, teacher_id, exam_type, juz, from_page, to_page, final_result").eq("final_result", "pass"),
    ]).then(([s, c]) => {
      if (s.error || c.error) { toastRef.current("Couldn't load the passed students."); setData({ sessions: [], candidates: [] }); return; }
      setData({ sessions: s.data, candidates: c.data });
    });
  }, []);

  const teacherName = (id) => teachers.find((t) => t.id === id)?.name || "";
  const all = data ? passedList(data.candidates, data.sessions, students) : [];
  const q = search.trim().toLowerCase();
  const list = all
    .filter((r) => !examId || r.sessionId === examId)
    .filter((r) => !part || r.parts.some((c) => c.exam_type === part))
    .filter((r) => !from || r.date >= from)
    .filter((r) => !to || r.date <= to)
    .filter((r) => !q || r.name.toLowerCase().includes(q) || r.studentCode.toLowerCase().includes(q) || r.className.toLowerCase().includes(q));
  const uniqueStudents = new Set(list.map((r) => r.studentId)).size;
  const examsWithPasses = data ? data.sessions.filter((s) => all.some((r) => r.sessionId === s.id)) : [];

  const table = (rows) => rows.map((r, i) => [i + 1, r.name, r.studentCode, r.className, r.exam, r.date, partsText(r), r.teacherIds.map(teacherName).filter(Boolean).join(", ")]);
  const HEAD = ["#", "Student", "Student ID", "Class", "Exam", "Date", "Passed", "Examiner"];

  const examTitle = examId ? examsWithPasses.find((s) => s.id === examId)?.title || "" : "";
  const saveCsv = () => downloadCsv(HEAD, table(list), `passed-students${examTitle ? `-${examTitle}` : ""}`);
  const print = () => printTable({
    title: examTitle ? `Passed students — ${examTitle}` : "Passed students",
    subtitle: `Aflaah Quran Class · ${list.length} pass${list.length === 1 ? "" : "es"}, ${uniqueStudents} student${uniqueStudents === 1 ? "" : "s"}`,
    head: HEAD, rows: table(list),
  }, showToast);

  return (
    <div className="tp-adminexams-page">
      <style>{`
        .tp-adminexams-page { position: relative; margin: -28px -32px; padding: 32px; min-height: calc(100% + 56px); overflow: hidden; box-sizing: border-box; }
        @media (max-width: 820px) { .tp-adminexams-page { margin: -18px -16px; padding: 24px; min-height: calc(100% + 36px); } }
        @media (max-width: 640px) { .tp-adminexams-page { padding: 20px; } }
        ${examCss()}
      `}</style>
      <div className="tp-header">
        <div className="tp-title-group">
          <span className="tp-title-icon" aria-hidden="true"><Award size={22} /></span>
          <div>
            <h1 className="tp-title">Passed Students</h1>
            <div className="tp-subtext" style={{ margin: 0 }}>Everyone who passed a scheduled exam — for the awards ceremony</div>
          </div>
        </div>
        {tabs}
      </div>

      <div className="tp-card">
        <div style={{ display: "flex", alignItems: "flex-end", gap: "12px", flexWrap: "wrap", marginBottom: "16px" }}>
          <div style={{ flex: "1 1 200px", maxWidth: "260px" }}>
            <label className="ex-label" htmlFor="ps-search">Search</label>
            <input id="ps-search" className="lc-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, Student ID or class" />
          </div>
          <div style={{ flex: "1 1 200px", maxWidth: "260px" }}>
            <label className="ex-label" htmlFor="ps-exam">Exam</label>
            <select id="ps-exam" className="lc-select" value={examId} onChange={(e) => setExamId(e.target.value)}>
              <option value="">All exams</option>
              {examsWithPasses.map((s) => <option key={s.id} value={s.id}>{s.title} · {s.exam_date}</option>)}
            </select>
          </div>
          <div style={{ flex: "0 1 170px" }}>
            <label className="ex-label" htmlFor="ps-part">Part</label>
            <select id="ps-part" className="lc-select" value={part} onChange={(e) => setPart(e.target.value)}>
              <option value="">All parts</option>
              <option value="new_juz">New juz</option>
              <option value="muraja">Muraja'ah</option>
              <option value="thilawa">Thilawa</option>
            </select>
          </div>
          <div style={{ flex: "0 1 150px" }}>
            <label className="ex-label" htmlFor="ps-from">From</label>
            <input id="ps-from" className="lc-input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div style={{ flex: "0 1 150px" }}>
            <label className="ex-label" htmlFor="ps-to">To</label>
            <input id="ps-to" className="lc-input" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", flexWrap: "wrap", marginBottom: "12px" }}>
          <div style={{ fontSize: "14px", color: TP.navy }}>
            {data ? <><strong>{uniqueStudents}</strong> student{uniqueStudents === 1 ? "" : "s"} · {list.length} pass{list.length === 1 ? "" : "es"}</> : "Loading…"}
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button type="button" className="lc-btn" disabled={!list.length} onClick={print}><Printer size={14} aria-hidden="true" style={{ marginRight: "6px", verticalAlign: "-2px" }} />Print list</button>
            <button type="button" className="lc-btn lc-btn-primary" disabled={!list.length} onClick={saveCsv}><Download size={14} aria-hidden="true" style={{ marginRight: "6px", verticalAlign: "-2px" }} />Download (Excel / CSV)</button>
          </div>
        </div>

        {!data ? (
          <div className="lc-loading-row"><span className="lc-spinner"></span>Loading…</div>
        ) : list.length === 0 ? (
          <div className="ex-empty">{all.length ? "No passed students match these filters." : "No one has passed a scheduled exam yet."}</div>
        ) : (
          <div className="ex-table-wrap ex-table-wrap-compact">
            <table className="ex-table">
              <thead><tr><th>#</th><th>Student</th><th>Class</th><th>Exam</th><th>Passed</th><th>Examiner</th></tr></thead>
              <tbody>
                {list.map((r, i) => (
                  <tr key={r.key}>
                    <td data-label="#">{i + 1}</td>
                    <td data-label="Student" style={{ fontWeight: 600 }}><div>{r.name}{r.studentCode && <div style={{ fontSize: "12px", fontWeight: 400, color: TP.secondaryText }}>{r.studentCode}</div>}</div></td>
                    <td data-label="Class">{r.className || "—"}</td>
                    <td data-label="Exam"><div>{r.exam}<div style={{ fontSize: "12px", color: TP.secondaryText }}>{fmtDate(r.date)}</div></div></td>
                    <td data-label="Passed"><div className="ex-passed-parts">{r.parts.map((c) => <span key={c.id}><PartBadge type={c.exam_type} /> {describePart(c)}</span>)}</div></td>
                    <td data-label="Examiner">{r.teacherIds.map(teacherName).filter(Boolean).join(", ") || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- teacher: exams assigned to me ----------

export function TeacherScheduledExams({ teacherId, onStart, onEdit, showToast }) {
  const [rows, setRows] = useState(null);
  const [previewId, setPreviewId] = useState(null);
  const toastRef = useRef(showToast);
  toastRef.current = showToast;

  useEffect(() => {
    if (!teacherId) return;
    supabase.from("exam_candidates").select("*, exam_sessions(title, exam_date, kind)").eq("teacher_id", teacherId)
      .then(({ data, error }) => {
        if (error) { toastRef.current("Couldn't load your scheduled exams."); setRows([]); return; }
        setRows(data.sort((a, b) => (a.exam_sessions.exam_date + a.start_time).localeCompare(b.exam_sessions.exam_date + b.start_time)
          || a.student_name.localeCompare(b.student_name) || PART_ORDER[a.exam_type] - PART_ORDER[b.exam_type]));
      });
  }, [teacherId]);

  if (!rows) return <div className="lc-loading-row"><span className="lc-spinner"></span>Loading scheduled exams…</div>;
  const upcoming = rows.filter((r) => r.status === "scheduled");
  const done = rows.filter((r) => r.status !== "scheduled").reverse();
  const preview = rows.find((r) => r.id === previewId);

  const table = (list, active) => (
    <div className="ex-table-wrap ex-table-wrap-compact">
      <table className="ex-table">
        <thead><tr><th>Date</th><th>Time</th><th>Student</th><th>Part</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {list.map((r) => (
            <tr key={r.id}>
              <td data-label="Date" style={{ whiteSpace: "nowrap" }}>{fmtDate(r.exam_sessions.exam_date)}</td>
              <td data-label="Time" style={{ whiteSpace: "nowrap" }}>{fmtSlot(r.start_time, r.end_time)}</td>
              <td data-label="Student" style={{ fontWeight: 600 }}><div>{r.student_name}<div style={{ fontSize: "12px", color: TP.secondaryText, fontWeight: 400 }}>{r.exam_sessions.title}</div></div></td>
              <td data-label="Part">
                <div><PartBadge type={r.exam_type} /> <span style={{ whiteSpace: "nowrap" }}>{describePart(r)}</span></div>
                {r.exam_type !== "thilawa" && <div style={{ fontSize: "12px", color: TP.secondaryText }}>{r.questions.length} questions</div>}
              </td>
              <td data-label="Status"><StatusBadge status={r.status} result={r.final_result} /></td>
              <td className="ex-td-actions">
                <div className="ex-row-actions">
                  <button type="button" className="lc-btn" onClick={() => setPreviewId(r.id)}>
                    <Eye size={14} aria-hidden="true" style={{ marginRight: "4px", verticalAlign: "-2px" }} />{r.exam_type === "thilawa" ? "Details" : "Questions"}
                  </button>
                  {active && (
                    <button type="button" className="lc-btn lc-btn-primary" onClick={() => onStart(r)}>
                      <PlayCircle size={14} aria-hidden="true" style={{ marginRight: "4px", verticalAlign: "-2px" }} />Start exam
                    </button>
                  )}
                  {!active && r.report_id && (
                    <button type="button" className="lc-btn lc-btn-primary" onClick={() => onEdit(r)}>
                      <Pencil size={14} aria-hidden="true" style={{ marginRight: "4px", verticalAlign: "-2px" }} />Edit result
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div>
      <style>{examCss()}</style>
      <div className="lc-card">
        <div style={{ fontSize: "18px", fontWeight: 700, marginBottom: "4px" }}>Exams assigned to you</div>
        <div style={{ fontSize: "13px", color: TP.secondaryText, marginBottom: "14px" }}>Scheduled by the admin. Start an exam to mark it and submit the result. A student taking New juz and Muraja'ah together has one row for each — mark and submit each one. You can edit and resubmit a result afterwards under Finished.</div>
        {upcoming.length === 0 ? <div className="ex-empty">No upcoming exams.</div> : table(upcoming, true)}
      </div>
      {done.length > 0 && (
        <div className="lc-card" style={{ marginTop: "16px" }}>
          <div style={{ fontSize: "15px", fontWeight: 700, marginBottom: "12px" }}>Finished</div>
          {table(done, false)}
        </div>
      )}
      {preview && <QuestionsModal candidate={preview} teacherName="You" onClose={() => setPreviewId(null)} />}
    </div>
  );
}

// ---------- student: my exams ----------

// One finished exam's report for the student: the result, the marked
// questions (or, for Thilawa, the pages with the marked words) and the
// teacher's comments. Only finished exams can be opened (my_exam_report).
function StudentReport({ row, onClose, demoReport = null }) {
  const { t, q, date } = usePortalLang();
  const [report, setReport] = useState(demoReport);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (demoReport) return;
    supabase.rpc("my_exam_report", { p_candidate: row.id }).then(({ data, error }) => {
      if (error || !data) setFailed(true); else setReport(data);
    });
  }, [row.id]);
  const thilawa = report?.questions?.[0]?.kind === "thilawa";
  const pass = row.final_result === "pass";
  return (
    <div className="sp-report-backdrop" onClick={onClose}>
      <div className="sp-report" role="dialog" aria-modal="true" aria-label={t("Exam report")} onClick={(e) => e.stopPropagation()}>
        <div className="sp-report-head">
          <div>
            <div className="sp-exam-title"><span dir="auto">{row.title}</span> <PartBadge type={row.exam_type} /></div>
            <div className="sp-exam-meta">
              <span><CalendarDays size={14} aria-hidden="true" />{date(row.exam_date, "wdmy")}</span>
              <span>{q(describePart(row))}</span>
              {row.teacher_name && <span><User size={14} aria-hidden="true" />{row.teacher_name}</span>}
            </div>
          </div>
          <button type="button" className="sp-report-close" onClick={onClose} aria-label={t("Close")}><X size={18} aria-hidden="true" /></button>
        </div>
        <div className={`sp-report-result ${pass ? "sp-report-pass" : "sp-report-fail"}`}>
          {pass ? <CheckCircle2 size={20} aria-hidden="true" /> : <XCircle size={20} aria-hidden="true" />}
          {pass ? t("Passed") : t("Not passed")}
        </div>
        {failed ? <div className="ex-empty">{t("Couldn't load the report. Please try again.")}</div>
          : !report ? <div className="ex-empty">{t("Loading the report…")}</div>
          : (
            <>
              {thilawa ? <ThilawaExamResult q={report.questions[0]} /> : report.questions.map((qq, i) => (
                <div key={i} className="ex-q">
                  <div className="ex-q-head">
                    <span className="ex-q-num">{t("Question {n}", { n: i + 1 })}</span>
                    <span className={`ex-status ${qq.result === "correct" ? "ex-status-pass" : "ex-status-not_passed"}`} style={{ marginLeft: "auto" }}>
                      {qq.result === "correct" ? t("Correct") : t("Not correct")}
                    </span>
                  </div>
                  {qq.range && <Passage first={qq.range[0]} last={qq.range[1]} marks={qq.mistakes || []} />}
                  {qq.mistakes?.length > 0 && <div className="ex-ayah-note" style={{ marginTop: "6px" }}><span className="ex-mistake-count">{t("{n} mistakes marked", { n: qq.mistakes.length })}</span></div>}
                  {qq.remark && <div className="sp-report-remark" dir="auto"><strong>{t("Teacher's remark")}:</strong> {qq.remark}</div>}
                </div>
              ))}
              <div className="sp-report-comments">
                <div className="sp-report-label">{t("Teacher's comments")}</div>
                <div dir="auto" style={{ whiteSpace: "pre-wrap" }}>{report.comments || "—"}</div>
              </div>
            </>
          )}
      </div>
    </div>
  );
}

// With emptyText (the Exams page) it says when there are none and shows the
// whole history; without it (the Hifz dashboard) it shows only what's coming
// up, and nothing until there's an exam.
// `demo` ({ rows, reports }) shows sample exams without the database.
export function StudentExams({ emptyText, demo = null } = {}) {
  const { t, q, date } = usePortalLang();
  const [rows, setRows] = useState(demo ? demo.rows : null);
  const [openId, setOpenId] = useState(null);
  useEffect(() => {
    if (demo) return;
    supabase.rpc("my_exam_schedule").then(({ data, error }) => setRows(!error && data ? data : []));
  }, []);
  const upcoming = (rows || []).filter((r) => r.status === "scheduled").reverse();
  const history = (rows || []).filter((r) => r.status !== "scheduled");
  if (!rows || !(emptyText ? rows.length : upcoming.length)) {
    if (!emptyText) return null;
    return <section className="sp-card" style={{ padding: 20, color: TP.secondaryText }}>{rows ? emptyText : t("Loading your exams…")}</section>;
  }
  const open = rows.find((r) => r.id === openId);
  const item = (r) => (
    <div key={r.id} className="sp-exam">
      <div className="sp-exam-main">
        <div className="sp-exam-title"><span dir="auto">{r.title}</span> <PartBadge type={r.exam_type} /></div>
        <div className="sp-exam-meta">
          <span><CalendarDays size={14} aria-hidden="true" />{date(r.exam_date, "wdmy")}</span>
          <span><Clock size={14} aria-hidden="true" />{fmtSlot(r.start_time, r.end_time)}</span>
          {r.teacher_name && <span><User size={14} aria-hidden="true" />{r.teacher_name}</span>}
          <span>{q(describePart(r))}</span>
        </div>
      </div>
      {r.status === "completed" && r.final_result
        ? <span className={`ex-status ex-status-${r.final_result}`}>{r.final_result === "pass" ? <CheckCircle2 size={13} aria-hidden="true" style={{ verticalAlign: "-2px", marginRight: "4px" }} /> : <XCircle size={13} aria-hidden="true" style={{ verticalAlign: "-2px", marginRight: "4px" }} />}{r.final_result === "pass" ? t("Passed") : t("Not passed")}</span>
        : <StatusBadge status={r.status} result={r.final_result} />}
      {r.status === "completed" && r.has_report && emptyText && (
        <button type="button" className="sp-exam-open" onClick={() => setOpenId(r.id)}><FileText size={15} aria-hidden="true" />{t("View report")}</button>
      )}
    </div>
  );
  const css = `
    .sp-exams { padding: 20px; }
    .sp-exams + .sp-exams { margin-top: 16px; }
    .sp-exams h2 { display: flex; align-items: center; gap: 10px; margin: 0 0 14px; font-size: 18px; color: ${TP.navy}; }
    .sp-exam { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 12px 0; border-top: 1px solid #E7F2FA; }
    .sp-exam:first-of-type { border-top: none; padding-top: 0; }
    .sp-exam-main { flex: 1; min-width: 180px; }
    .sp-exam-title { font-weight: 700; }
    .sp-exam-meta { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 13px; color: ${TP.secondaryText}; margin-top: 4px; }
    .sp-exam-meta span { display: inline-flex; align-items: center; gap: 5px; }
    .sp-exam-open { display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 0 12px; border-radius: 10px; border: 1px solid #BBDCF0; background: #FFFFFF; color: ${TP.blue}; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; }
    .sp-exam-open:hover { background: #EAF4FB; }
    .sp-report-backdrop { position: fixed; inset: 0; z-index: 60; background: rgba(13,40,70,0.45); display: flex; align-items: flex-start; justify-content: center; padding: 24px 12px; overflow-y: auto; }
    .sp-report { width: min(720px, 100%); background: #FFFFFF; border-radius: 18px; padding: 18px; box-sizing: border-box; box-shadow: 0 20px 50px rgba(13,40,70,0.3); }
    .sp-report-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; margin-bottom: 12px; }
    .sp-report-close { flex-shrink: 0; width: 40px; height: 40px; border-radius: 12px; border: 1px solid #D3E9F7; background: #FFFFFF; color: ${TP.navy}; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
    .sp-report-result { display: flex; align-items: center; justify-content: center; gap: 8px; font-weight: 800; font-size: 16px; border-radius: 12px; padding: 10px; margin-bottom: 14px; }
    .sp-report-pass { background: #E3F0E7; color: #1E6B45; }
    .sp-report-fail { background: #FBEAE6; color: #A5432C; }
    .sp-report-remark { margin-top: 8px; font-size: 14px; color: ${TP.navy}; }
    .sp-report-comments { margin-top: 14px; padding: 12px 14px; background: #F4F9FD; border-radius: 12px; font-size: 14px; color: ${TP.navy}; }
    .sp-report-label { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: ${TP.secondaryText}; margin-bottom: 4px; }
    ${examCss()}
  `;
  return (
    <>
      <style>{css}</style>
      {(upcoming.length > 0 || !emptyText) && (
        <section className="sp-card sp-exams" aria-label={t("Upcoming exams")}>
          <h2><BookOpen size={22} color={TP.blue} aria-hidden="true" />{t("Upcoming exams")}</h2>
          {upcoming.map(item)}
        </section>
      )}
      {emptyText && history.length > 0 && (
        <section className="sp-card sp-exams" aria-label={t("Exam history")}>
          <h2><History size={22} color={TP.blue} aria-hidden="true" />{t("Exam history")}</h2>
          {history.map(item)}
        </section>
      )}
      {open && <StudentReport row={open} demoReport={demo?.reports[open.id] || null} onClose={() => setOpenId(null)} />}
    </>
  );
}
