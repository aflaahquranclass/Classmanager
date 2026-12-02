// Student portal: Hifz Tracker. The teacher plans the Hifz — New Hifz,
// Short and Long Muraja'ah portions for each day — and the student reads each
// one in the Madinah Mushaf, sees the mistakes the teacher highlighted, and
// ticks it done. Progress, streaks and revision come from the ticked tasks
// (see hifz/tasks.js). Updates from the teacher arrive live.
//
// HIFZ_CSS and PositionPicker are shared with the teacher's screens.

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useBackLayer } from "./useBackNav.js";
import { BookOpenText, RotateCw, History, CalendarDays, CheckCircle2, Clock, ChevronLeft, ChevronRight, ChevronDown, AlertTriangle, X, BookOpen, Highlighter, CalendarClock, Check, Undo2, ArrowRight } from "lucide-react";
import { TP } from "./shared.jsx";
import { SURAHS, JUZ_START_PAGES, TOTAL_PAGES, TOTAL_UNITS, UNITS_PER_PAGE, UNITS_PER_LINE, pageToUnit, unitToPage, surahsOnPages, describeRange, describeAmount } from "./hifz/quran.js";
import { ACTIVITIES, ACTIVITY_TITLES, taskPages, mistakesForTask, mistakeInTask, ayahAtLine, unitOfAyah, describeAyahs, ayahMarksOf } from "./hifz/tasks.js";
import { SURAH_AYAH_COUNTS, SURAH_FIRST_AYAH, PAGE_FIRST_AYAH, TOTAL_AYAHS, ayahsInRanges, nearestAyahs } from "./hifz/ayahs.js";
import { loadHifz } from "./hifz/taskService.js";
import SurahSelect from "./hifz/SurahSelect.jsx";
import MushafPage, { MushafPresent, MushafPager } from "./thilawa/MushafPage.jsx";
import { MistakeTag } from "./thilawa/MistakeCategories.jsx";
import { mistakeColors } from "./thilawa/engine.js";
import { usePortalLang } from "./portalLang.jsx";

export const ACTIVITY_INFO = {
  short: { title: ACTIVITY_TITLES.short, Icon: RotateCw },
  new: { title: ACTIVITY_TITLES.new, Icon: BookOpenText },
  long: { title: ACTIVITY_TITLES.long, Icon: History },
};

export const fmtDate = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const fmtDay = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
// Surahs in a range, from the ayah data (accurate even when a surah starts mid-page).
export const surahNames = (range) => {
  const { first, last } = nearestAyahs(range);
  return SURAHS.slice(first.surah - 1, last.surah).map((x) => x.name).join(", ");
};

// Surahs / juz with every ayah memorized (by each ayah's place on the
// Mushaf's lines, so a surah that starts or ends mid-page counts too).
export function completedCounts(memorizedRanges) {
  const known = ayahsInRanges(memorizedRanges);
  const all = (from, to) => { for (let n = from; n <= to; n++) if (!known[n - 1]) return false; return true; };
  const surahs = SURAHS.filter((s, i) => all(SURAH_FIRST_AYAH[i], SURAH_FIRST_AYAH[i] + SURAH_AYAH_COUNTS[i] - 1)).length;
  const juz = JUZ_START_PAGES.filter((p, i) => all(PAGE_FIRST_AYAH[p - 1], i < 29 ? PAGE_FIRST_AYAH[JUZ_START_PAGES[i + 1] - 1] - 1 : TOTAL_AYAHS)).length;
  return { surahs, juz };
}

export const HIFZ_CSS = `
  .hz { display: flex; flex-direction: column; gap: 18px; }
  .hz-card { position: relative; background: rgba(255,255,255,0.94); border: 1px solid #DCEBF8; border-radius: 18px; box-shadow: 0 10px 30px rgba(18,59,103,0.08); padding: 20px; }
  .hz-h2 { margin: 0 0 14px; font-size: 19px; font-weight: 700; color: #0F2F8A; display: flex; align-items: center; gap: 10px; }
  .hz-h2 svg { color: ${TP.blue}; flex-shrink: 0; }
  .hz-muted { color: ${TP.secondaryText}; font-size: 14px; }
  .hz-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
  .hz-big { font-size: 30px; font-weight: 700; color: #1452A8; }
  .hz-bar { height: 14px; border-radius: 999px; background: #E3EAF1; overflow: hidden; }
  .hz-bar > div { height: 100%; border-radius: inherit; background: linear-gradient(90deg, ${TP.gradStart}, ${TP.blue} 45%, #22D3E0); transition: width 0.6s ease; }
  .hz-bar-sm { height: 8px; }
  .hz-kv { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 14px; }
  .hz-kv div { background: #F3F8FD; border: 1px solid #E1EDF8; border-radius: 12px; padding: 10px 12px; }
  .hz-kv span { display: block; font-size: 12px; color: ${TP.secondaryText}; }
  .hz-kv strong { display: block; font-size: 15px; color: ${TP.navy}; margin-top: 2px; }
  .hz-note { display: flex; gap: 10px; align-items: flex-start; background: #FFF7E8; border: 1px solid #F1D39A; color: #7A5410; border-radius: 12px; padding: 10px 12px; font-size: 14px; margin-top: 14px; }
  .hz-note svg { flex-shrink: 0; margin-top: 1px; }
  .hz-tasks { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 14px; }
  .hz-task { border: 1px solid #DCEBF8; border-radius: 16px; padding: 16px; background: #FFFFFF; display: flex; flex-direction: column; gap: 10px; transition: border-color 0.2s, background 0.2s; }
  .hz-task-done { background: linear-gradient(160deg, #ECFAF4, #FFFFFF 60%); border-color: #9FD9BE; }
  .hz-task-head { display: flex; align-items: center; gap: 10px; }
  .hz-task-icon { width: 38px; height: 38px; border-radius: 11px; display: flex; align-items: center; justify-content: center; background: linear-gradient(135deg, ${TP.gradStart}, ${TP.gradEnd}); color: #FFFFFF; flex-shrink: 0; }
  .hz-task-done .hz-task-icon { background: #1E8A5A; }
  .hz-task-title { font-weight: 700; color: ${TP.navy}; font-size: 16px; flex: 1; }
  .hz-badge { font-size: 12px; font-weight: 700; padding: 4px 10px; border-radius: 999px; white-space: nowrap; }
  .hz-badge-completed { background: #DDF5E9; color: #156B45; }
  .hz-badge-partial { background: #FCF1DD; color: #9C6B12; }
  .hz-badge-submitted { background: #E4EEFB; color: #1D5FA8; }
  .hz-task-submitted { border-color: #9FC3EA; background: linear-gradient(160deg, #EEF5FD, #FFFFFF 60%); }
  .hz-wait { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; color: #1D5FA8; }
  .hz-badge-pending { background: #EAF3FC; color: #1D5FA8; }
  .hz-badge-empty { background: #EEF0F3; color: #5B6B79; }
  .hz-portion { font-size: 15px; color: ${TP.navy}; font-weight: 600; }
  .hz-portion small { display: block; font-weight: 400; color: ${TP.secondaryText}; font-size: 13px; }
  .hz-portion .hz-ayah { color: ${TP.blue}; font-weight: 600; }
  .hz-carry { font-size: 12px; font-weight: 700; color: #9C6B12; background: #FCF1DD; border-radius: 6px; padding: 1px 6px; margin-left: 6px; }
  .hz-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; padding: 0 16px; border-radius: 12px; border: none; font: inherit; font-weight: 700; font-size: 14px; cursor: pointer; }
  .hz-btn:disabled { opacity: 0.55; cursor: default; }
  .hz-btn-primary { background: linear-gradient(90deg, ${TP.blue}, ${TP.teal}); color: #FFFFFF; box-shadow: 0 8px 18px rgba(23,111,209,0.25); }
  .hz-btn-outline { background: #FFFFFF; color: ${TP.navy}; border: 1px solid ${TP.border}; }
  .hz-btn-ghost { background: transparent; color: ${TP.blue}; padding: 0 8px; }
  .hz-btn:focus-visible, .hz-select:focus-visible, .hz-input:focus-visible { outline: 2px solid ${TP.blue}; outline-offset: 2px; }
  .hz-select, .hz-input { min-height: 44px; border: 1px solid ${TP.border}; border-radius: 12px; padding: 0 12px; font: inherit; font-size: 15px; color: ${TP.navy}; background: #FFFFFF; width: 100%; box-sizing: border-box; }
  .hz-partial { display: flex; gap: 8px; }
  .hz-partial .hz-select { flex: 1; min-width: 0; }
  .hz-streak { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; text-align: center; }
  .hz-streak div { background: #F3F8FD; border-radius: 12px; padding: 12px 6px; }
  .hz-streak strong { display: block; font-size: 24px; color: #1452A8; }
  .hz-streak span { font-size: 12px; color: ${TP.secondaryText}; }
  .hz-cal { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; margin-top: 14px; }
  .hz-cal div { aspect-ratio: 1; border-radius: 8px; background: #EEF3F8; display: flex; align-items: center; justify-content: center; font-size: 11px; color: ${TP.secondaryText}; }
  .hz-cal .on { background: linear-gradient(135deg, ${TP.blue}, ${TP.teal}); color: #FFFFFF; font-weight: 700; }
  .hz-cal .today { box-shadow: inset 0 0 0 2px ${TP.navy}; }
  .hz-rev { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; }
  .hz-rev > div { background: #F7FAFD; border: 1px solid #E1EDF8; border-radius: 14px; padding: 14px; display: flex; flex-direction: column; gap: 8px; }
  .hz-pending-list { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 10px; }
  .hz-pending-list li { display: flex; gap: 10px; align-items: baseline; flex-wrap: wrap; font-size: 14px; color: ${TP.navy}; }
  .hz-pending-list b { min-width: 130px; }
  .hz-error { background: #FBEAE6; color: #A5432C; border-radius: 12px; padding: 10px 12px; font-size: 14px; }

  .hz-wiz-steps { display: flex; gap: 6px; margin-bottom: 18px; }
  .hz-wiz-steps span { flex: 1; height: 6px; border-radius: 999px; background: #E3EAF1; }
  .hz-wiz-steps span.on { background: linear-gradient(90deg, ${TP.blue}, ${TP.teal}); }
  .hz-q { font-size: 20px; font-weight: 700; color: #0F2F8A; margin: 0 0 6px; }
  .hz-field { display: flex; flex-direction: column; gap: 6px; margin-top: 14px; }
  .hz-field > label, .hz-field > span { font-size: 14px; font-weight: 600; color: ${TP.navy}; }
  .hz-grid3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  .hz-options { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; margin-top: 14px; }
  .hz-option { min-height: 52px; border-radius: 14px; border: 1px solid ${TP.border}; background: #FFFFFF; color: ${TP.navy}; font: inherit; font-weight: 600; font-size: 15px; cursor: pointer; padding: 10px; text-align: center; }
  .hz-option small { display: block; font-weight: 400; font-size: 12px; color: ${TP.secondaryText}; margin-top: 2px; }
  .hz-option[aria-pressed="true"] { background: linear-gradient(135deg, ${TP.gradStart}, ${TP.blue}); color: #FFFFFF; border-color: transparent; }
  .hz-option[aria-pressed="true"] small { color: rgba(255,255,255,0.85); }
  .hz-chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .hz-chip { min-width: 44px; min-height: 40px; border-radius: 10px; border: 1px solid ${TP.border}; background: #FFFFFF; color: ${TP.navy}; font: inherit; font-size: 14px; cursor: pointer; }
  .hz-chip[aria-pressed="true"] { background: ${TP.blue}; color: #FFFFFF; border-color: ${TP.blue}; }
  .hz-wiz-nav { display: flex; justify-content: space-between; gap: 10px; margin-top: 22px; }
  .hz-modal-back { position: fixed; inset: 0; background: rgba(13,40,70,0.45); display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 50; }
  .hz-modal { background: #FFFFFF; border-radius: 18px; padding: 22px; max-width: 460px; width: 100%; box-shadow: 0 20px 50px rgba(0,0,0,0.25); }
  .hz-modal ul { padding-left: 18px; color: ${TP.navy}; font-size: 14px; line-height: 1.5; }

  /* ---------- animations ---------- */
  @keyframes hz-rise { from { opacity: 0; transform: translateY(16px) scale(0.98); } to { opacity: 1; transform: none; } }
  @keyframes hz-grow { from { transform: scaleX(0); } to { transform: scaleX(1); } }
  @keyframes hz-done { 0% { transform: scale(1); } 35% { transform: scale(1.035); box-shadow: 0 0 0 8px rgba(30,138,90,0.15); } 100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(30,138,90,0); } }
  @keyframes hz-check { 0% { transform: scale(0) rotate(-45deg); } 60% { transform: scale(1.25) rotate(8deg); } 100% { transform: scale(1) rotate(0); } }
  @keyframes hz-cell { from { opacity: 0; transform: scale(0.6); } to { opacity: 1; transform: none; } }
  @keyframes hz-glow { 0%, 100% { box-shadow: 0 0 0 0 rgba(23,111,209,0.35); } 50% { box-shadow: 0 0 0 5px rgba(23,111,209,0); } }
  @keyframes hz-slide { from { opacity: 0; transform: translateX(16px); } to { opacity: 1; transform: none; } }

  .hz > * { animation: hz-rise 0.6s cubic-bezier(0.2, 0.8, 0.2, 1) backwards; }
  .hz > *:nth-child(2) { animation-delay: 0.08s; }
  .hz > *:nth-child(3) { animation-delay: 0.16s; }
  .hz > *:nth-child(4) { animation-delay: 0.24s; }
  .hz > *:nth-child(5) { animation-delay: 0.32s; }
  .hz > *:nth-child(6) { animation-delay: 0.4s; }
  .hz-card { transition: transform 0.25s ease, box-shadow 0.25s ease; }
  .hz > .hz-card:hover { transform: translateY(-3px); box-shadow: 0 16px 36px rgba(18,59,103,0.13); }

  .hz-task { animation: hz-rise 0.55s cubic-bezier(0.2, 0.8, 0.2, 1) backwards; transition: transform 0.25s ease, box-shadow 0.25s ease, border-color 0.3s, background 0.3s; }
  .hz-task:nth-child(1) { animation-delay: 0.2s; }
  .hz-task:nth-child(2) { animation-delay: 0.3s; }
  .hz-task:nth-child(3) { animation-delay: 0.4s; }
  .hz-task:hover { transform: translateY(-4px); box-shadow: 0 14px 30px rgba(23,111,209,0.16); }
  .hz-task-icon { transition: transform 0.3s ease, background 0.3s; }
  .hz-task:hover .hz-task-icon { transform: rotate(-8deg) scale(1.08); }
  .hz-task-done { animation: hz-done 0.7s ease both; }
  .hz-task-done .hz-task-icon svg { animation: hz-check 0.55s cubic-bezier(0.3, 1.5, 0.5, 1) both; }
  .hz-badge { transition: background 0.3s, color 0.3s; animation: hz-cell 0.35s ease both; }
  .hz-btn { transition: transform 0.15s ease, box-shadow 0.2s ease, filter 0.2s; }
  .hz-btn:not(:disabled):hover { transform: translateY(-1px); filter: brightness(1.05); }
  .hz-btn:not(:disabled):active { transform: scale(0.97); }
  .hz-option, .hz-chip { transition: transform 0.15s ease, background 0.2s, color 0.2s, box-shadow 0.2s; }
  .hz-option:hover, .hz-chip:hover { transform: translateY(-2px); box-shadow: 0 6px 14px rgba(23,111,209,0.14); }

  .hz-bar > div { transform-origin: left center; animation: hz-grow 1s cubic-bezier(0.2, 0.8, 0.2, 1) 0.3s both; }
  .hz-cal div { animation: hz-cell 0.35s ease both; }
  .hz-cal div:nth-child(7n+1) { animation-delay: 0.05s; } .hz-cal div:nth-child(7n+2) { animation-delay: 0.1s; }
  .hz-cal div:nth-child(7n+3) { animation-delay: 0.15s; } .hz-cal div:nth-child(7n+4) { animation-delay: 0.2s; }
  .hz-cal div:nth-child(7n+5) { animation-delay: 0.25s; } .hz-cal div:nth-child(7n+6) { animation-delay: 0.3s; }
  .hz-cal div:nth-child(7n) { animation-delay: 0.35s; }
  .hz-cal .on.today { animation: hz-cell 0.35s ease both, hz-glow 2s ease-in-out 0.6s infinite; }
  .hz-streak div, .hz-kv div, .hz-rev > div { transition: transform 0.2s ease; }
  .hz-streak div:hover, .hz-kv div:hover, .hz-rev > div:hover { transform: translateY(-2px); }
  .hz-wiz-body { animation: hz-slide 0.35s ease both; }
  .hz-note { animation: hz-rise 0.4s ease backwards; }
  .hz-modal { animation: hz-rise 0.3s cubic-bezier(0.2, 0.8, 0.2, 1) backwards; }

  @media (prefers-reduced-motion: reduce) {
    .hz *, .hz *::before, .hz *::after { animation: none !important; transition: none !important; }
  }
  @media (max-width: 520px) {
    .hz-grid3 { grid-template-columns: 1fr 1fr; }
    .hz-grid3 > :first-child { grid-column: 1 / -1; }
  }
  @media (max-width: 420px) {
    .hz-card { padding: 16px; }
    .hz-kv { grid-template-columns: 1fr 1fr; }
  }
  /* ---------- teacher-planned tasks ---------- */
  .hz-sub { margin: 18px 0 10px; font-size: 14px; font-weight: 700; color: #7A5410; display: flex; align-items: center; gap: 8px; }
  .hz-task-notes { font-size: 14px; color: ${TP.navy}; background: #F3F8FD; border-radius: 10px; padding: 8px 10px; white-space: pre-wrap; }
  .hz-task-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: auto; }
  .hz-task-actions .hz-btn { flex: 1 1 auto; }
  .hz-mistake-badge { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 700; color: #9B1C0A; background: #FBEAE6; border-radius: 999px; padding: 3px 10px; }
  .hz-task-open { box-shadow: 0 0 0 2px ${TP.blue}; }
  .hz-reader { scroll-margin-top: 12px; display: flex; flex-direction: column; gap: 12px; }
  .hz-reader-nav { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .hz-reader-title { flex: 1; min-width: 0; text-align: center; font-weight: 700; color: ${TP.navy}; font-size: 15px; }
  .hz-reader-title small { display: block; font-weight: 400; color: ${TP.secondaryText}; font-size: 13px; }
  .hz-jump { display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 13px; color: ${TP.secondaryText}; }
  .hz-jump .ss { flex: 0 1 240px; }
  .hz-jump .ss .hz-input.ss-input { flex: none; width: 100%; min-height: 38px; }
  .hz-jump .hz-input { flex: 0 0 76px; width: 76px; min-height: 38px; }
  @media (max-width: 420px) { .hz-jump > span:first-child { display: none; } }
  .hz-go { display: flex; align-items: center; gap: 6px; margin-right: auto; min-width: 0; flex: 1; }
  .hz-go .hz-go-main { flex: 0 1 auto; justify-content: space-between; }
  .hz-go .hz-btn { min-height: 38px; font-size: 13px; }
  .hz-go-main { min-width: 0; padding: 0 12px; gap: 6px; }
  .hz-go-main span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .hz-out { color: #8A5A00; font-weight: 600; }
  .hz-btn.hz-back-portion { min-height: 0; padding: 0 4px; font-size: 13px; }
  .hz-tabs { display: grid; grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); gap: 6px; padding: 4px; border-radius: 14px; background: #EEF3F8; }
  .hz-tab { min-height: 46px; display: flex; align-items: center; justify-content: center; gap: 6px; padding: 0 8px; border: none; border-radius: 11px; background: transparent; color: #4A6480; font: inherit; font-size: 13.5px; font-weight: 700; cursor: pointer; min-width: 0; }
  .hz-tab:focus-visible { outline: 2px solid ${TP.blue}; outline-offset: 1px; }
  .hz-tab-label { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .hz-tab-n { flex-shrink: 0; width: 20px; height: 20px; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center; font-size: 11.5px; background: #FFFFFF; color: #4A6480; }
  .hz-tab-done .hz-tab-n { background: #1E8A5A; color: #FFFFFF; }
  .hz-tab-on { background: #FFFFFF; box-shadow: 0 2px 8px rgba(18,59,103,0.12); }
  .hz-tab-on.hz-tab-short { color: #0A7F96; }
  .hz-tab-on.hz-tab-new { color: #176FD1; }
  .hz-tab-on.hz-tab-long { color: #5B4BB7; }
  .hz-tab-abbr { display: none; }
  @media (max-width: 520px) { .hz-tab > svg, .hz-tab-label { display: none; } .hz-tab-abbr { display: inline; } .hz-tab { font-size: 14px; padding: 0 4px; } }
  .hz-legend { display: flex; flex-wrap: wrap; gap: 12px; font-size: 12px; color: ${TP.secondaryText}; }
  .hz-legend i { display: inline-block; width: 14px; height: 14px; border-radius: 4px; vertical-align: -2px; margin-right: 5px; }
  .hz-list { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 8px; }
  .hz-list li { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; background: #F7FAFD; border: 1px solid #E1EDF8; border-radius: 12px; padding: 10px 12px; font-size: 14px; color: ${TP.navy}; }
  .hz-list li > div { flex: 1; min-width: 160px; }
  .hz-list small { display: block; color: ${TP.secondaryText}; font-size: 12px; margin-top: 2px; }
  .hz-ar { font-family: "UthmanicHafs", serif; font-size: 24px; line-height: 1.5; color: #9B1C0A; direction: rtl; }
  /* The word as it is marked on the Mushaf. */
  .hz-mark { background: #FBD5CC; box-shadow: 0 0 0 1px #F2A595; border-radius: 6px; padding: 0 8px; }
  .hz-tick { flex-shrink: 0; width: 44px; height: 44px; border-radius: 12px; border: 2px solid #BBDCF0; background: #FFFFFF; color: #8FADC0; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; transition: all 0.15s ease; }
  .hz-tick:hover:not(:disabled) { border-color: #1E8A5A; color: #1E8A5A; background: #EAF7F0; }
  .hz-tick:disabled { opacity: 0.5; cursor: wait; }
  .hz-date { font-weight: 700; color: ${TP.navy}; min-width: 92px; }
  /* Position: Surah → Ayah → Page → Line, each kept in step with the others */
  .hz-pos { display: grid; grid-template-columns: 52px minmax(150px, 2.2fr) minmax(64px, 0.8fr) minmax(70px, 0.9fr) minmax(64px, 0.8fr) auto; align-items: end; gap: 8px; }
  .hz-pos-noline { grid-template-columns: 52px minmax(150px, 2.2fr) minmax(64px, 0.8fr) minmax(70px, 0.9fr) auto; }
  .hz-pos-label { align-self: center; padding-top: 16px; font-size: 13px; font-weight: 700; color: ${TP.secondaryText}; text-transform: uppercase; letter-spacing: 0.04em; }
  .hz-pos > label, .hz-pos > .hz-pos-field { display: flex; flex-direction: column; gap: 3px; min-width: 0; font-size: 11px; font-weight: 600; color: ${TP.secondaryText}; }
  .hz-pos .hz-input, .hz-pos .hz-select { min-height: 42px; font-size: 15px; font-weight: 600; padding: 0 8px; }
  .hz-pos-juz { align-self: center; padding-top: 16px; font-size: 12px; font-weight: 600; color: ${TP.secondaryText}; white-space: nowrap; }
  @media (max-width: 640px) {
    .hz-pos, .hz-pos-noline { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .hz-pos-label { grid-column: 1 / 3; grid-row: 1; padding-top: 0; }
    .hz-pos-juz { grid-column: 3 / 4; grid-row: 1; padding-top: 0; text-align: right; }
    .hz-pos-surah-pick { grid-column: 1 / -1; }
    .hz-pos-noline .hz-pos-page { grid-column: span 2; }
  }
  @font-face { font-family: "UthmanicHafs"; src: url("/fonts/UthmanicHafs1Ver18.woff2") format("woff2"); font-display: swap; }
  @media (max-width: 520px) {
    .hz-reader-card { padding: 12px 6px; }
    .hz-reader-card > .hz-row, .hz-reader-card > .hz-legend, .hz-reader-card > .hz-task-notes { margin-left: 8px; margin-right: 8px; }
    .hz-reader .mp-page { padding: 4% 2.5% 2%; border-radius: 10px; }
    .hz-reader-nav .hz-btn span { display: none; }
  }
`;

// ---------- position picker (Surah → page → line) ----------

// Surah → Ayah → Page → Line. Changing any one moves the others with it:
// a surah goes to its first ayah, an ayah to the line it's on, a typed page to
// its first line, and the surah/ayah always show what's on the chosen line.
// `edge`: "start" (a portion's first line: the first ayah on it) or "end"
// (its last line: the last ayah on it). allowLine={false} works by page.
export function PositionPicker({ label, unit, onChange, allowLine = true, minPage = 1, maxPage = TOTAL_PAGES, edge = "start" }) {
  const page = unitToPage(Math.min(unit, TOTAL_UNITS - 1));
  const line = Math.floor((unit % UNITS_PER_PAGE) / UNITS_PER_LINE) + 1;
  // The ayah the teacher picked stays shown while it's on the chosen line (an
  // ayah can start mid-line, after the end of the one before it).
  const [picked, setPicked] = useState(null);
  const here = picked && picked.unit === unit ? picked : ayahAtLine(allowLine ? unit : pageToUnit(page), edge);
  const [text, setText] = useState(String(page));
  useEffect(() => { setText(String(page)); }, [page]);
  const clampPage = (u) => {
    const p = unitToPage(u);
    if (p < minPage) return pageToUnit(minPage);
    if (p > maxPage) return pageToUnit(maxPage);
    return allowLine ? u : pageToUnit(p);
  };
  const toAyah = (surah, ayah) => {
    const u = clampPage(unitOfAyah(surah, ayah, edge));
    setPicked({ surah, ayah, unit: u });
    onChange(u);
  };
  const commitPage = (v) => {
    const p = Math.round(+v);
    if (p >= minPage && p <= maxPage) onChange(pageToUnit(p, 1));
    else setText(String(page));
  };
  const juz = JUZ_START_PAGES.filter((p) => p <= page).length;
  return (
    <div className={`hz-pos ${allowLine ? "" : "hz-pos-noline"}`}>
      <span className="hz-pos-label">{label}</span>
      <div className="hz-pos-field hz-pos-surah-pick">
        <span aria-hidden="true">Surah</span>
        <SurahSelect ariaLabel={`${label}: surah`} value={here.surah} onChange={(n) => toAyah(n, 1)} />
      </div>
      <label className="hz-pos-ayah">
        <span>Ayah</span>
        <select className="hz-select" aria-label={`${label}: ayah`} value={here.ayah} onChange={(e) => toAyah(here.surah, +e.target.value)}>
          {Array.from({ length: SURAH_AYAH_COUNTS[here.surah - 1] }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </select>
      </label>
      <label className="hz-pos-page">
        <span>Page</span>
        <input className="hz-input" type="number" inputMode="numeric" min={minPage} max={maxPage} value={text} aria-label={`${label}: page`}
          onChange={(e) => {
            // Apply as soon as the number can't get longer (e.g. "158"); otherwise
            // on leaving the box or Enter, so typing "1…" doesn't jump to page 1.
            setText(e.target.value);
            const p = Math.round(+e.target.value);
            if (p >= minPage && p <= maxPage && p * 10 > maxPage) commitPage(p);
          }}
          onBlur={(e) => commitPage(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commitPage(e.currentTarget.value); } }} />
      </label>
      {allowLine && (
        <label className="hz-pos-line">
          <span>Line</span>
          <select className="hz-select" aria-label={`${label}: line`} value={line} onChange={(e) => onChange(pageToUnit(page, +e.target.value))}>
            {Array.from({ length: 15 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
          </select>
        </label>
      )}
      <span className="hz-pos-juz">Juz {juz}</span>
    </div>
  );
}

// ---------- shared task pieces ----------

// "p. 45 – 46 · Al-Baqarah · Ayah 197 – 210"
export function PortionText({ task }) {
  const { t, q } = usePortalLang();
  const r = [task.start, task.end];
  return (
    <div className="hz-portion">
      {q(describeRange(r))} <span className="hz-muted" style={{ fontWeight: 400 }}>· {q(describeAmount(task.end - task.start))}</span>
      <small>{surahNames(r)}</small>
      <small className="hz-ayah">{t("Ayah")} {describeAyahs(task)}</small>
    </div>
  );
}

// The task in the Mushaf. It opens on the task's first page (or `page`, e.g.
// where a mistake is) and turns freely through the whole Mushaf, like a
// printed one; "Back to the portion" returns. On the task's own pages the
// portion is bright and the rest faded.
// Teacher mode: onWordTap / selectedKey / showCorrected, onAyahTap /
// selectedAyah (see MushafPage); `fade={false}` shows every page in full;
// `compact`: no page title or Previous/Next row; one button next to Full
// screen instead — the surah and page — which opens a surah and page picker
// to go anywhere in the Mushaf (pages also turn by swiping, or with the
// arrows in full screen).
// `ayahMarks`: the ayah numbers to colour; by default the task's own start
// and end when it was marked by ayah.
// `header` goes above the page (e.g. the day's tasks to switch between) and
// `children` under it; both stay with it in full screen. `who` (e.g. the
// student's name) shows at the top in full screen.
const NO_MARKS = [];
export function TaskReader({ task, page: focus = null, mistakes, onWordTap, selectedKey, showCorrected = false, header = null, children, fade = true, compact = false, ayahMarks = null, onAyahTap = null, selectedAyah = null, who = null, finish = null }) {
  const { t } = usePortalLang();
  const pages = task ? taskPages(task) : [focus ?? 1];
  const first = pages[0];
  const last = pages[pages.length - 1];
  const startAt = () => Math.min(TOTAL_PAGES, Math.max(1, focus ?? first));
  const [page, setPage] = useState(startAt);
  useEffect(() => { setPage(startAt()); }, [task?.id, task?.start, task?.end, focus]);
  // Going on to another task (the tabs, or finishing one): back to the top of the Mushaf.
  const topRef = useRef(null);
  const shownTask = useRef(task?.id);
  useEffect(() => {
    if (shownTask.current === task?.id) return undefined;
    shownTask.current = task?.id;
    const t = setTimeout(() => topRef.current?.scrollIntoView({ block: "start" }), 80);
    return () => clearTimeout(t);
  }, [task?.id]);
  const shown = Math.min(TOTAL_PAGES, Math.max(1, page));
  const inTask = shown >= first && shown <= last;
  const open = mistakes.filter((m) => !m.correctedAt && m.page === shown).length;
  // Like a printed Mushaf: the next page is to the left.
  const next = () => setPage(Math.min(TOTAL_PAGES, shown + 1));
  const prev = () => setPage(Math.max(1, shown - 1));
  const marks = ayahMarks || (task?.startAyah ? ayahMarksOf([task]) : null);
  // Each page gets only its own mistakes, and taps go through one function
  // that never changes, so marking a word redraws just the page it's on.
  const marksByPage = useMemo(() => {
    const by = new Map();
    for (const m of mistakes) { if (!by.has(m.page)) by.set(m.page, []); by.get(m.page).push(m); }
    return by;
  }, [mistakes]);
  const taps = useRef({});
  taps.current = { onWordTap, onAyahTap };
  const wordTap = useCallback((w) => taps.current.onWordTap?.(w), []);
  const ayahTap = useCallback((w) => taps.current.onAyahTap?.(w), []);
  const [jumpOpen, setJumpOpen] = useState(false);
  const go = compact && (
    <div className="hz-go">
      <button type="button" className="hz-btn hz-btn-outline hz-go-main" aria-expanded={jumpOpen} aria-label={t("Go to a surah or page")} onClick={() => setJumpOpen((o) => !o)}>
        <span>{surahsOnPages(shown, shown)[0]?.name} · {t("p. {n}", { n: shown })}</span><ChevronDown size={16} aria-hidden="true" />
      </button>
    </div>
  );
  return (
    <MushafPresent page={shown} who={who} tools={go || null} finish={finish} onNext={shown < TOTAL_PAGES ? next : null} onPrev={shown > 1 ? prev : null}><div className="hz-reader" ref={topRef}>
      {header}
      {compact ? (jumpOpen && <PageJump page={shown} onGo={(p) => { setPage(p); setJumpOpen(false); }} />) : (
      <div className="hz-reader-nav">
        <button className="hz-btn hz-btn-outline" disabled={shown >= TOTAL_PAGES} onClick={next} aria-label={t("Next page")}><ChevronLeft size={18} aria-hidden="true" /><span>{t("Next")}</span></button>
        <div className="hz-reader-title">{t("Page {n}", { n: shown })} · {surahsOnPages(shown, shown).map((s) => s.name).join(", ")}
          <small>{inTask
            ? (pages.length > 1 ? t("Page {n} of {total} of the portion", { n: shown - first + 1, total: pages.length }) : `${t("Juz {n}", { n: JUZ_START_PAGES.filter((p) => p <= shown).length })} · ${t("the portion's page")}`)
            : <span className="hz-out">{t("Outside the portion")} · <button type="button" className="hz-btn hz-btn-ghost hz-back-portion" onClick={() => setPage(first)}>{t("back to page {n}", { n: first })}</button></span>}
            {open ? ` · ${t(open === 1 ? "{n} mistake here" : "{n} mistakes here", { n: open })}` : ""}</small>
        </div>
        <button className="hz-btn hz-btn-outline" disabled={shown <= 1} onClick={prev} aria-label={t("Previous page")}><span>{t("Previous")}</span><ChevronRight size={18} aria-hidden="true" /></button>
      </div>)}
      <MushafPager page={shown} onNext={shown < TOTAL_PAGES ? next : null} onPrev={shown > 1 ? prev : null}>
        {(p, current) => <MushafPage page={p} range={fade && task && p >= first && p <= last ? [task.start, task.end] : null} marks={marksByPage.get(p) || NO_MARKS} showCorrected={showCorrected} ayahMarks={marks}
          onWordTap={current && onWordTap ? wordTap : null} selectedKey={current ? selectedKey : null} onAyahTap={current && onAyahTap ? ayahTap : null} selectedAyah={current ? selectedAyah : null} />}
      </MushafPager>
      {children}
    </div></MushafPresent>
  );
}

// Go anywhere in the Mushaf: a surah (its first page) or a page number.
function PageJump({ page, onGo }) {
  const { t } = usePortalLang();
  const [text, setText] = useState(String(page));
  useEffect(() => { setText(String(page)); }, [page]);
  const surah = surahsOnPages(page, page)[0];
  const go = (v) => { const p = Math.round(+v); if (p >= 1 && p <= TOTAL_PAGES) onGo(p); else setText(String(page)); };
  return (
    <div className="hz-jump">
      <span>{t("Go to")}</span>
      <SurahSelect ariaLabel={t("Surah")} value={surah?.number || 1} onChange={(n) => onGo(SURAHS[n - 1].startPage)} />
      <span>{t("page")}</span>
      <input className="hz-input" type="number" inputMode="numeric" min={1} max={TOTAL_PAGES} aria-label={t("Page")} value={text}
        onChange={(e) => setText(e.target.value)} onBlur={(e) => go(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); go(e.currentTarget.value); } }} />
    </div>
  );
}

// The day's tasks in class order (New Hifz, Short Muraja'ah, Long
// Muraja'ah) as tabs over the Mushaf: one tap goes to the next task without
// leaving the Mushaf. done(task) → shows a tick.
const TAB_SHORT = { short: "Short", new: "Hifz", long: "Long" };
export function TaskTabs({ tasks, current, onPick, done = () => false }) {
  const { t: tr } = usePortalLang();
  if (tasks.length < 2) return null;
  return (
    <div className="hz-tabs" role="tablist" aria-label={tr("The day's tasks")}>
      {tasks.map((t, i) => {
        const { Icon } = ACTIVITY_INFO[t.activity];
        const title = tr(ACTIVITY_INFO[t.activity].title);
        const on = t.id === current?.id;
        const ok = done(t);
        return (
          <button key={t.id} type="button" role="tab" aria-selected={on} aria-label={ok ? tr("{task}, finished", { task: title }) : title} className={`hz-tab hz-tab-${t.activity} ${on ? "hz-tab-on" : ""} ${ok ? "hz-tab-done" : ""}`} onClick={() => !on && onPick(t)}>
            <span className="hz-tab-n" aria-hidden="true">{ok ? <Check size={14} strokeWidth={3} /> : i + 1}</span>
            <Icon size={16} aria-hidden="true" /><span className="hz-tab-label">{title}</span><span className="hz-tab-abbr">{tr(TAB_SHORT[t.activity])}</span>
          </button>
        );
      })}
    </div>
  );
}

// submitted: the student has finished; it's done once the teacher approves.
const statusOf = (task, today) => (task.completedAt ? "completed" : task.studentDoneAt ? "submitted" : task.taskDate < today ? "partial" : "pending");
const STATUS_LABEL = { completed: "Done", submitted: "Finished", partial: "Not done yet", pending: "To do" };

// The student's own task card (the teacher screens use their own): one
// compact row — icon, name and portion, then a Mushaf button and a tick to
// finish (Undo once finished). The teacher's note, mistakes to fix and
// "waiting for your teacher" show as small lines under the row.
function StudentTaskCard({ task, step, today, mistakes, open, onOpen, onToggle, busy }) {
  const { t, q, date } = usePortalLang();
  const { Icon } = ACTIVITY_INFO[task.activity];
  const title = t(ACTIVITY_INFO[task.activity].title);
  const status = statusOf(task, today);
  const finished = status === "completed" || status === "submitted";
  const count = mistakesForTask(task, mistakes).length;
  const r = [task.start, task.end];
  const extras = task.taskDate !== today || task.notes || count > 0 || status === "submitted";
  return (
    <article id={`hzs-task-${task.id}`} className={`hzs-task hzs-${status} ${open ? "hzs-open" : ""}`} aria-label={t("Step {n}: {task}, {status}", { n: step, task: title, status: t(STATUS_LABEL[status]) })}>
      <div className="hzs-row">
        <span className="hzs-icon" aria-hidden="true">{finished ? <CheckCircle2 size={20} /> : <Icon size={20} strokeWidth={1.9} />}</span>
        <div className="hzs-text">
          <b>{title}</b>
          <span className="hzs-pages">{q(describeRange(r))}</span>
          <span>{describeAyahs(task)}</span>
        </div>
        <button type="button" className={`hzs-ib hzs-ib-outline ${open ? "hzs-ib-on" : ""}`} onClick={onOpen} aria-expanded={open}
          aria-label={open ? t("Close the Mushaf for {task}", { task: title }) : t("Open the Mushaf for {task}", { task: title })} title={open ? t("Close Mushaf") : t("Open Mushaf")}>
          {open ? <X size={18} aria-hidden="true" /> : <BookOpen size={18} aria-hidden="true" />}
        </button>
        {status === "completed" ? null : status === "submitted"
          ? <button type="button" className="hzs-ib hzs-ib-undo" disabled={busy} onClick={() => onToggle(task, false)} aria-label={t("Undo: {task} not finished yet", { task: title })} title={t("Undo")}><Undo2 size={18} aria-hidden="true" /></button>
          : <button type="button" className="hzs-ib hzs-ib-done" disabled={busy} onClick={() => onToggle(task, true)} aria-label={t("I've finished {task}", { task: title })} title={t("I've finished")}><Check size={20} strokeWidth={2.6} aria-hidden="true" /></button>}
      </div>
      {extras && (
        <div className="hzs-extra">
          {task.taskDate !== today && <span className="hzs-line"><CalendarDays size={13} aria-hidden="true" />{t("Set for {date}", { date: date(task.taskDate, "wdm") })}</span>}
          {task.notes && <span className="hzs-note" dir="auto">{task.notes}</span>}
          {count > 0 && <span className="hz-mistake-badge"><Highlighter size={13} aria-hidden="true" />{t(count === 1 ? "{n} mistake to fix" : "{n} mistakes to fix", { n: count })}</span>}
          {status === "submitted" && <span className="hzs-line hzs-wait"><Clock size={13} aria-hidden="true" />{t("Waiting for your teacher to listen and approve")}</span>}
        </div>
      )}
    </article>
  );
}

const STUDENT_CSS = `
  .hzs-progress { margin: 0 0 14px; }
  .hzs-progress-top { display: flex; justify-content: space-between; gap: 10px; font-size: 13px; font-weight: 600; color: #1F3A5A; margin-bottom: 6px; }
  .hzs-progress-top span:last-child { color: #6B819A; font-weight: 500; }
  .hzs-done-note { display: flex; align-items: center; gap: 8px; padding: 10px 12px; margin-bottom: 12px; border-radius: 12px; background: #E9F7EF; color: #1E7A43; font-size: 14px; font-weight: 600; }
  .hzs-tasks { display: flex; flex-direction: column; gap: 8px; }
  .hzs-task { padding: 12px; border: 1px solid #E3ECF5; border-radius: 14px; background: #FFFFFF; scroll-margin-top: 16px; transition: border-color 0.2s, box-shadow 0.2s; }
  .hzs-open { border-color: ${TP.blue}; box-shadow: 0 0 0 1px ${TP.blue}; }
  .hzs-submitted { background: #F6FAFE; }
  .hzs-row { display: flex; align-items: center; gap: 10px; }
  .hzs-icon { flex-shrink: 0; width: 38px; height: 38px; border-radius: 11px; display: flex; align-items: center; justify-content: center; background: #EEF4FB; color: ${TP.blue}; }
  .hzs-submitted .hzs-icon, .hzs-completed .hzs-icon { background: #E3F5EA; color: #1E7A43; }
  .hzs-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .hzs-text b { font-size: 15px; color: ${TP.navy}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .hzs-text span { font-size: 12.5px; color: #6B819A; line-height: 1.35; }
  .hzs-text .hzs-pages { font-size: 13px; font-weight: 600; color: #1F3A5A; }
  .hzs-ib { flex-shrink: 0; width: 42px; height: 42px; border-radius: 11px; display: flex; align-items: center; justify-content: center; border: none; cursor: pointer; font: inherit; transition: filter 0.15s, background 0.15s; }
  .hzs-ib:focus-visible { outline: 2px solid ${TP.blue}; outline-offset: 2px; }
  .hzs-ib:disabled { opacity: 0.6; cursor: default; }
  .hzs-ib-outline { background: #FFFFFF; border: 1px solid #D5E3F2; color: ${TP.navy}; }
  .hzs-ib-outline:hover { background: #F3F8FD; }
  .hzs-ib-on { background: #EEF4FB; border-color: ${TP.blue}; color: ${TP.blue}; }
  .hzs-ib-done { background: linear-gradient(135deg, ${TP.gradStart}, ${TP.blue}); color: #FFFFFF; box-shadow: 0 4px 10px rgba(13,79,133,0.2); }
  .hzs-ib-done:hover { filter: brightness(1.08); }
  .hzs-ib-undo { background: #E3F5EA; color: #1E7A43; }
  .hzs-extra { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; margin: 8px 0 0 48px; }
  .hzs-line { display: flex; align-items: center; gap: 5px; font-size: 12.5px; color: #6B819A; }
  .hzs-wait { color: #1D5FA8; font-weight: 600; }
  .hzs-note { font-size: 13px; color: #1F3A5A; background: #F3F8FD; border-radius: 8px; padding: 5px 9px; white-space: pre-wrap; }
  .hzs-inline-reader { margin-top: -2px; box-shadow: none; }
  .hzs-finish { width: 100%; min-height: 52px; flex-wrap: wrap; font-size: 15px; }
  .hzs-finish-next { display: inline-flex; align-items: center; gap: 4px; margin-left: 6px; padding: 3px 10px; border-radius: 999px; background: rgba(255,255,255,0.22); font-size: 13px; }
  @media (max-width: 640px) {
    .hzs-inline-reader { padding: 10px 2px; }
    #hz-today.hz-card { padding-left: 12px; padding-right: 12px; }
    .hzs-task { padding: 10px; }
    .hzs-row { gap: 8px; }
    .hzs-icon { width: 34px; height: 34px; border-radius: 10px; }
    .hzs-ib { width: 40px; height: 40px; }
    .hzs-extra { margin-left: 42px; }
  }
`;

// Keeps a summary loaded and fresh: reloads on the teacher's changes (live)
// and when the student comes back to the app.
// One load at a time: asked again while loading, it loads once more after
// (one load for everyone who asked meanwhile, so it has their changes), and
// a slower, older load never replaces a newer one. Live changes come in a
// burst for each mark (the word, then its kind of mistake) and the teacher's
// own screen reloads after its saves too, so they're gathered for a moment
// and skipped when a load that started after them already has them.
// holdLive(ms): the screen is saving changes of its own and will reload when
// it's done, so live changes wait until then, or ms (and are skipped if that
// reload has them); holdLive(0) ends the wait.
const LIVE_WAIT_MS = 700;
export function useHifz(repo, onSummary) {
  const [state, setState] = useState(null);
  const [error, setError] = useState("");
  const loads = useRef(null);
  if (!loads.current || loads.current.repo !== repo) loads.current = { repo, running: null, again: null, started: 0, shown: 0, lastStart: 0, holdUntil: 0 };
  const summary = useRef(onSummary);
  summary.current = onSummary;
  const refresh = useCallback(() => {
    const L = loads.current;
    if (!repo || L.repo !== repo) return Promise.resolve();
    const once = async () => {
      const n = ++L.started;
      L.lastStart = Date.now();
      try {
        const s = await loadHifz(repo);
        if (loads.current !== L || n < L.shown) return;
        L.shown = n;
        setState(s);
        summary.current?.(s);
        setError("");
      } catch (e) { if (loads.current === L) setError(e.message); }
    };
    const start = () => { L.running = once().finally(() => { L.running = null; }); return L.running; };
    if (!L.running) return start();
    if (!L.again) L.again = L.running.then(() => { L.again = null; return L.running || start(); });
    return L.again;
  }, [repo]);
  useEffect(() => {
    refresh();
    let timer = 0;
    let latest = 0; // when the last live change came
    const check = () => {
      const L = loads.current;
      const held = L.holdUntil - Date.now();
      if (held > 0) { timer = setTimeout(check, Math.min(held, 1000)); return; }
      timer = 0;
      if (L.lastStart <= latest) refresh();
    };
    const live = () => {
      latest = Date.now();
      clearTimeout(timer);
      timer = setTimeout(check, LIVE_WAIT_MS);
    };
    const stop = repo?.subscribe?.(live);
    const onShow = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onShow);
    return () => { clearTimeout(timer); stop?.(); document.removeEventListener("visibilitychange", onShow); };
  }, [repo, refresh]);
  const holdLive = useCallback((ms) => { loads.current.holdUntil = Date.now() + ms; }, []);
  return { state, error, setError, refresh, holdLive };
}

// ---------- the student's target year ----------
// Asked the first time a Hifz student opens the portal (required, can't be
// closed), and changeable later from the Hifz Tracker.
export function GoalYearDialog({ initial = null, required = false, onSave, onClose }) {
  const { t } = usePortalLang();
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async () => {
    setBusy(true);
    setError("");
    try { await onSave(year); onClose?.(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="hz-modal-back" style={{ zIndex: 1000 }} role="dialog" aria-modal="true" aria-labelledby="hz-goal-title">
      <div className="hz-modal hz">
        <h3 id="hz-goal-title" className="hz-q" style={{ display: "flex", alignItems: "center", gap: 10 }}><CalendarClock size={22} color={TP.blue} aria-hidden="true" />{required ? t("Your Hifz goal") : t("Change your Hifz goal")}</h3>
        <p className="hz-muted" style={{ marginTop: 0 }}>{t("By which year do you want to finish memorising the whole Quran?")}{required ? ` ${t("You can change it later.")}` : ""}</p>
        <div className="hz-chips">
          {Array.from({ length: 16 }, (_, i) => thisYear + i).map((y) => (
            <button key={y} type="button" className="hz-chip" style={{ minWidth: 72 }} aria-pressed={year === y} onClick={() => setYear(y)}>{y}</button>
          ))}
        </div>
        {error && <div className="hz-error" role="alert" style={{ marginTop: 12 }}>{error}</div>}
        <div className="hz-wiz-nav">
          {!required ? <button className="hz-btn hz-btn-outline" onClick={onClose}>{t("Cancel")}</button> : <span />}
          <button className="hz-btn hz-btn-primary" disabled={!year || busy} onClick={save}>{busy ? t("Saving…") : t("Save my goal")}</button>
        </div>
      </div>
    </div>
  );
}

// ---------- history ----------
// Done tasks, newest first, grouped by the day they were set for.
function StudentHistory({ done, today, onOpen }) {
  const { t, q, date } = usePortalLang();
  const [shown, setShown] = useState(15);
  const byDay = [...done].sort((a, b) => (a.taskDate < b.taskDate ? 1 : a.taskDate > b.taskDate ? -1 : 0));
  const days = [];
  for (const t of byDay.slice(0, shown)) {
    if (!days.length || days[days.length - 1].date !== t.taskDate) days.push({ date: t.taskDate, list: [] });
    days[days.length - 1].list.push(t);
  }
  return (
    <section className="hz-card" aria-label={t("History")}>
      <h2 className="hz-h2"><History size={22} aria-hidden="true" />{t("History")} <span className="hz-muted" style={{ fontWeight: 400 }}>· {t("{n} done", { n: done.length })}</span></h2>
      {done.length === 0 ? <p className="hz-muted" style={{ margin: 0 }}>{t("Your finished tasks will show here.")}</p> : (
        <>
          {days.map((d) => (
            <div key={d.date} style={{ marginTop: 10 }}>
              <div className="hz-sub" style={{ color: TP.navy, margin: "0 0 6px" }}>{d.date === today ? t("Today") : date(d.date, "wdm")}</div>
              <ul className="hz-list">
                {d.list.map((x) => (
                  <li key={x.id}>
                    <CheckCircle2 size={18} color="#1E8A5A" aria-hidden="true" />
                    <div><b>{t(ACTIVITY_INFO[x.activity].title)}</b> · {q(describeRange([x.start, x.end]))}<small>{describeAyahs(x)} · {t("done {date}", { date: date(x.completedAt.slice(0, 10)) })}</small></div>
                    <button className="hz-btn hz-btn-ghost" onClick={() => onOpen(x.id)}>{t("Open")}</button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {done.length > shown && <button className="hz-btn hz-btn-ghost" onClick={() => setShown((n) => n + 15)}>{t("Show older")}</button>}
        </>
      )}
    </section>
  );
}

// ---------- student tracker ----------

// Mistakes from the last lesson: words the teacher marked in the most
// recently finished day's tasks, until corrected. The next lesson replaces them.
// A mistake the student ticks off leaves their list (the teacher's mark stays
// on the Mushaf until the teacher clears it). Also used by the dashboard.
export function lastLesson({ tasks, mistakes }) {
  const done = tasks.filter((t) => t.completedAt).sort((a, b) => (a.completedAt < b.completedAt ? 1 : -1));
  const lessonDay = done[0]?.taskDate || null;
  const lessonTasks = done.filter((t) => t.taskDate === lessonDay);
  const lessonIds = new Set(lessonTasks.map((t) => t.id));
  const lessonTaskOf = (m) => lessonTasks.find((t) => t.id === m.taskId) || lessonTasks.find((t) => mistakeInTask(m, t));
  const lessonMistakes = mistakes.filter((m) => !m.correctedAt && !m.tickedAt && (lessonIds.has(m.taskId) || (!m.taskId && lessonTaskOf(m))));
  return { done, lessonDay, lessonTaskOf, lessonMistakes };
}

// The student's "Hifz progress" page: Overall Memorization (with the goal
// year to change), then `children` (the portal puts the motivation quote and
// the hadith there). Kept apart from the Hifz Tracker, which is for the
// day's tasks.
export function HifzProgress({ repo, children }) {
  const { t, q } = usePortalLang();
  const { state, error, refresh } = useHifz(repo);
  const [editingGoal, setEditingGoal] = useState(false);
  if (error && !state) return <div className="hz"><div className="hz-error" role="alert">{error}</div></div>;
  if (!state) return <div className="hz"><div className="hz-card hz-muted">{t("Loading your Hifz…")}</div></div>;
  const { stats } = state;
  const counts = completedCounts(state.memorized);
  return (
    <div className="hz">
      {editingGoal && <GoalYearDialog initial={stats.goalYear} onClose={() => setEditingGoal(false)} onSave={async (y) => { await repo.saveGoal(y); await refresh(); }} />}
      <section className="hz-card" aria-label={t("Overall memorization")}>
        <h2 className="hz-h2"><BookOpenText size={22} aria-hidden="true" />{t("Overall Memorization")}</h2>
        <div className="hz-row" style={{ margin: "4px 0 10px" }}>
          <span className="hz-muted">{t("{amount} of 604 pages · {n} of 6236 ayahs", { amount: q(describeAmount(stats.memorizedUnits)), n: stats.ayahs })}</span>
          <span className="hz-big">{stats.percent}%</span>
        </div>
        <div className="hz-bar" role="progressbar" aria-label={t("Quran memorized")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={stats.percent}><div style={{ width: `${stats.percent}%` }} /></div>
        <div className="hz-kv">
          <div><span>{t("Juz completed")}</span><strong dir="ltr">{counts.juz} / 30</strong></div>
          <div><span>{t("Surahs completed")}</span><strong dir="ltr">{counts.surahs} / 114</strong></div>
          <div><span>{t("Remaining")}</span><strong>{q(describeAmount(stats.remainingUnits))}</strong></div>
          <div><span>{t("Completion goal")}</span><strong>{stats.goalYear ? t("End of {year}", { year: stats.goalYear }) : t("Not chosen yet")}{" "}
            <button type="button" className="hz-btn hz-btn-ghost" style={{ minHeight: 28, padding: "0 4px", fontSize: 13 }} onClick={() => setEditingGoal(true)}>{t("Change")}</button></strong></div>
        </div>
      </section>

      {children}
    </div>
  );
}

export default function HifzTracker({ repo, onSummary }) {
  const { t: tr, q, date } = usePortalLang();
  const { state, error, setError, refresh } = useHifz(repo, onSummary);
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState(null); // task shown in the Mushaf
  const [focusPage, setFocusPage] = useState(null); // page to open on (a mistake's page)
  useBackLayer(!!openId, () => { setOpenId(null); setFocusPage(null); }, "hifz-mushaf");

  if (error && !state) return <div className="hz"><div className="hz-error" role="alert">{error}</div></div>;
  if (!state) return <div className="hz"><div className="hz-card hz-muted">{tr("Loading your Hifz…")}</div></div>;

  const { stats, today, mistakes, tasks } = state;
  const title = (activity) => tr(ACTIVITY_INFO[activity].title);
  const toggle = async (task, done) => {
    setBusy(true);
    try { await repo.setStudentDone(task.id, done); await refresh(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const opened = tasks.find((t) => t.id === openId) || null;
  const toReader = () => setTimeout(() => document.getElementById("hz-reader")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  const openTask = (id, page = null) => { setOpenId(id); setFocusPage(page); toReader(); };

  // The main card: what's waiting for today (and anything not finished from
  // before) or, when today is all done, the next class day's tasks — named by
  // that day until it comes. Done tasks move to History.
  const actOrder = (t) => ACTIVITIES.indexOf(t.activity);
  const waiting = tasks.filter((t) => !t.completedAt);
  const due = waiting.filter((t) => t.taskDate <= today).sort((a, b) => (a.taskDate < b.taskDate ? -1 : a.taskDate > b.taskDate ? 1 : actOrder(a) - actOrder(b)));
  const future = waiting.filter((t) => t.taskDate > today).sort((a, b) => (a.taskDate < b.taskDate ? -1 : a.taskDate > b.taskDate ? 1 : actOrder(a) - actOrder(b)));
  const mainDate = due.length ? today : future[0]?.taskDate || null;
  const main = due.length ? due : future.filter((t) => t.taskDate === mainDate);
  const comingUp = future.filter((t) => !main.includes(t));
  const mainTitle = !mainDate || mainDate === today ? tr("Today's Hifz") : tr("{day}'s Hifz", { day: date(mainDate, "w") });

  const { done, lessonDay, lessonTaskOf, lessonMistakes } = lastLesson(state);
  const tickMistake = async (m) => {
    setBusy(true);
    try { await repo.setMistakeTicked(m.id, true); await refresh(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const card = (t, step) => (
    <StudentTaskCard key={t.id} task={t} step={step} today={today} mistakes={mistakes} busy={busy} open={openId === t.id}
      onOpen={() => (openId === t.id ? setOpenId(null) : openTask(t.id))} onToggle={toggle} />
  );
  // How far through the day's tasks: approved ones have moved to History but still count.
  const dayList = mainDate === today ? [...main, ...state.todayTasks.filter((t) => t.completedAt)] : main;
  const finishedCount = dayList.filter((t) => t.completedAt || t.studentDoneAt).length;
  const allFinished = dayList.length > 0 && finishedCount === dayList.length;
  // The task after `t` in class order that isn't finished yet (wrapping round).
  const nextUnfinished = (t) => {
    const at = main.findIndex((x) => x.id === t.id);
    return [...main.slice(at + 1), ...main.slice(0, Math.max(0, at))].find((x) => x.id !== t.id && !x.studentDoneAt && !x.completedAt) || null;
  };
  // Finishing in the Mushaf goes straight on to the next task, still in the
  // Mushaf (New Hifz → Short Muraja'ah → Long Muraja'ah); after the last one it closes.
  const finishFromReader = async (t) => {
    const next = nextUnfinished(t);
    await toggle(t, true);
    if (next) openTask(next.id);
    else { setOpenId(null); setFocusPage(null); }
  };
  const openedInMain = opened && main.some((t) => t.id === opened.id);
  const nextTask = main.find((t) => !t.studentDoneAt);
  // Under its task card (inline) the Mushaf needs no title, notes or close
  // button of its own — the card above shows them.
  const readerFor = (inline) => {
    if (!opened) return null;
    const after = openedInMain ? nextUnfinished(opened) : null;
    const finished = !!(opened.completedAt || opened.studentDoneAt);
    return (
      <section className={`hz-card hz-reader-card ${inline ? "hzs-inline-reader" : ""}`} aria-label={tr("Mushaf: {task}", { task: title(opened.activity) })} id="hz-reader">
        {!inline && (
          <div className="hz-row" style={{ marginBottom: 8 }}>
            <h2 className="hz-h2" style={{ margin: 0 }}><BookOpen size={22} aria-hidden="true" />{title(opened.activity)} <span className="hz-muted" style={{ fontWeight: 400 }}>· {q(describeRange([opened.start, opened.end]))}</span></h2>
            <button className="hz-btn hz-btn-ghost" onClick={() => { setOpenId(null); setFocusPage(null); }} aria-label={tr("Close Mushaf")}><X size={18} aria-hidden="true" /></button>
          </div>
        )}
        {!inline && opened.notes && <div className="hz-task-notes" style={{ marginBottom: 10 }} dir="auto">{opened.notes}</div>}
        <div className="hz-legend" style={{ marginBottom: 10 }}>
          <span><i style={{ background: "#1A1F36" }} />{tr("Your portion (other lines are faded)")}</span>
          <span><i style={{ background: "#FBD5CC", boxShadow: "0 0 0 1px #F2A595" }} />{tr("Mistake your teacher marked")}</span>
        </div>
        <TaskReader task={opened} page={focusPage} mistakes={mistakes}
          header={openedInMain && <TaskTabs tasks={main} current={opened} onPick={(t) => openTask(t.id)} done={(t) => !!(t.studentDoneAt || t.completedAt)} />}>
          {!finished ? (
            <button className="hz-btn hz-btn-primary hzs-finish" disabled={busy} onClick={() => finishFromReader(opened)}>
              <CheckCircle2 size={18} aria-hidden="true" />{tr("I've finished {task}", { task: title(opened.activity) })}
              {after && <span className="hzs-finish-next">{tr("Next: {label}", { label: title(after.activity) })}<ArrowRight size={16} aria-hidden="true" /></span>}
            </button>
          ) : after ? (
            <button className="hz-btn hz-btn-outline hzs-finish" onClick={() => openTask(after.id)}>
              <CheckCircle2 size={18} color="#1E8A5A" aria-hidden="true" />{tr("Finished · go to {task}", { task: title(after.activity) })}<ArrowRight size={16} aria-hidden="true" />
            </button>
          ) : null}
        </TaskReader>
      </section>
    );
  };

  return (
    <div className="hz">
      <style>{STUDENT_CSS}</style>
      {error && <div className="hz-error" role="alert">{error}</div>}


      <section className="hz-card" aria-label={mainTitle} id="hz-today">
        <h2 className="hz-h2"><CalendarDays size={22} aria-hidden="true" />{mainTitle} {mainDate && <span className="hz-muted" style={{ fontWeight: 400 }}>· {date(mainDate)}</span>}</h2>
        {dayList.length > 0 && (
          <div className="hzs-progress">
            <div className="hzs-progress-top"><span>{tr("{n} of {total} finished", { n: finishedCount, total: dayList.length })}</span>{nextTask && <span>{tr("Next: {label}", { label: title(nextTask.activity) })}</span>}</div>
            <div className="hz-bar hz-bar-sm" role="progressbar" aria-label={tr("Tasks finished")} aria-valuemin={0} aria-valuemax={dayList.length} aria-valuenow={finishedCount}><div style={{ width: `${(finishedCount / dayList.length) * 100}%` }} /></div>
          </div>
        )}
        {allFinished && main.length > 0 && <div className="hzs-done-note"><CheckCircle2 size={18} aria-hidden="true" />{tr("All finished. Your teacher will listen and approve.")}</div>}
        {main.length === 0
          ? <p className="hz-muted" style={{ margin: 0 }}>{done.length ? tr("All done. Your next tasks show here as soon as your teacher sets them.") : tr("Your teacher plans your Hifz. Your daily New Hifz, Short and Long Muraja'ah will show here as soon as they are set.")}</p>
          : <div className="hzs-tasks">{main.map((t, i) => card(t, i + 1))}</div>}
        {/* One Mushaf under the day's tasks: its tabs switch task in place (it stays in full screen). */}
        {openedInMain && <div style={{ marginTop: 10 }}>{readerFor(true)}</div>}
      </section>

      {!openedInMain && readerFor(false)}

      {lessonDay && (
        <section className="hz-card" aria-label={tr("Mistakes from your last lesson")} id="hz-mistakes">
          <h2 className="hz-h2"><Highlighter size={22} aria-hidden="true" />{tr("Mistakes from your last lesson")} <span className="hz-muted" style={{ fontWeight: 400 }}>· {date(lessonDay, "wdm")}</span></h2>
          {lessonMistakes.length === 0 ? <p className="hz-muted" style={{ margin: 0 }}>{tr("No mistakes left from your last lesson. MashaAllah!")}</p> : (
            <ul className="hz-list">
              {lessonMistakes.map((m) => {
                const t = lessonTaskOf(m);
                return (
                  <li key={m.id}>
                    <span className="hz-ar hz-mark" lang="ar" style={mistakeColors(m.category)}>{m.wordText || "—"}</span>
                    <div>{title(t.activity)} · {tr("Page {n}", { n: m.page })} · {tr("Ayah")} {m.verseKey}<MistakeTag category={m.category} />{m.note && <small dir="auto">{m.note}</small>}</div>
                    <button className="hz-tick" disabled={busy} onClick={() => tickMistake(m)} aria-label={m.wordText ? tr("Tick off {word} as fixed", { word: m.wordText }) : tr("Tick off this mistake as fixed")} title={tr("Fixed it")}><CheckCircle2 size={22} aria-hidden="true" /></button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {comingUp.length > 0 && (
        <section className="hz-card" aria-label={tr("Coming up")}>
          <h2 className="hz-h2"><Clock size={22} aria-hidden="true" />{tr("Coming Up")}</h2>
          <ul className="hz-list">
            {comingUp.map((t) => (
              <li key={t.id}>
                <span className="hz-date">{date(t.taskDate, "wdm")}</span>
                <div><b>{title(t.activity)}</b> · {q(describeRange([t.start, t.end]))}<small>{describeAyahs(t)}</small></div>
                <button className="hz-btn hz-btn-ghost" onClick={() => openTask(t.id)}>{tr("Open")}</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <StudentHistory done={done} today={today} onOpen={(id) => openTask(id)} />

      <section className="hz-card" aria-label={tr("Revision tracking")} id="hz-revision">
        <h2 className="hz-h2"><RotateCw size={22} aria-hidden="true" />{tr("Revision Tracking")}</h2>
        <div className="hz-rev">
          <div>
            <strong style={{ color: TP.navy }}>{title("short")}</strong>
            <span className="hz-muted">{tr("Revised in the last 7 days: {amount}", { amount: q(describeAmount(stats.shortWeekUnits)) })}</span>
            <div className="hz-bar hz-bar-sm" aria-hidden="true"><div style={{ width: `${Math.min(100, (stats.shortWeekUnits / (7 * UNITS_PER_PAGE)) * 100)}%` }} /></div>
          </div>
          <div>
            <strong style={{ color: TP.navy }}>{title("long")}</strong>
            <span className="hz-muted">{tr("{n}% of what you've memorized revised in the last 30 days", { n: stats.longMonthPercent })}</span>
            <div className="hz-bar hz-bar-sm" aria-hidden="true"><div style={{ width: `${stats.longMonthPercent}%` }} /></div>
          </div>
        </div>
      </section>
    </div>
  );
}
