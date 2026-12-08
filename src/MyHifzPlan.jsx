// Student portal → My Hifz Plan: the student's own plan for a month. They set
// short targets (from where, to where, finished by which day); the plan shares
// each one out evenly over the days up to it (by page or line in lines: "1
// page 5 lines", "4 lines") and shows a mini tracker with where
// they'll be by the end of each week. They pick their Muraja'ah and rest
// days, then tick each day's targets. Teachers don't see it. The rules are in
// src/hifz/myPlan.js; where it's kept, src/hifz/myPlanRepo.js.

import { useState, useEffect, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight, ChevronDown, Check, PenLine, BookOpenText, RotateCw, Flame, Lock, Coffee, Trash2, Target, Flag, Plus, X } from "lucide-react";
import { TP } from "./shared.jsx";
import { usePortalLang } from "./portalLang.jsx";
import { maldivesToday, maldivesMonth } from "./dates.js";
import SurahSelect from "./hifz/SurahSelect.jsx";
import { SURAH_AYAH_COUNTS } from "./hifz/ayahs.js";
import { LINES_PER_PAGE, TOTAL_PAGES } from "./hifz/quran.js";
import { confirmDialog } from "./ConfirmDialog.jsx";
import { lockScroll } from "./scrollLock.js";
import {
  normalizePlan, planDays, planStats, targetProgress, nextTargetStart, continuePlan, targetShare, shiftMonth, lastDayOf, defaultStart,
  describePortion, describePosition, describeTarget, describeMuraja, describePages, pageRanges, pagesOf, unitsToPages, describeReach, convertPosition, amountWord, amountText, unitOf, checkTarget, checkMuraja, dayParts, dayFinished,
  lineOf, pageLineOf, ayahNumberOf, ayahRef, weekday, MURAJA_AMOUNTS,
} from "./hifz/myPlan.js";

// Saturday first, as the header's week strip.
const WEEK = [[6, "Saturday"], [0, "Sunday"], [1, "Monday"], [2, "Tuesday"], [3, "Wednesday"], [4, "Thursday"], [5, "Friday"]];
const addDay = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

const CSS = `
  .mp { display: flex; flex-direction: column; gap: 14px; --mp-line: #E6EEF6; --mp-soft: #F5F9FD; --mp-muted: ${TP.secondaryText}; --mp-ok: #1E8A5A; --mp-bad: #C2453D; }
  .mp-card { background: #FFFFFF; border: 1px solid var(--mp-line); border-radius: 18px; box-shadow: 0 1px 2px rgba(16,40,70,0.04), 0 6px 20px rgba(16,40,70,0.05); padding: 18px; }
  .mp-row { display: flex; align-items: center; gap: 10px; }
  .mp-grow { flex: 1; min-width: 0; }
  .mp-title { margin: 0; display: flex; align-items: center; gap: 10px; font-size: 19px; font-weight: 700; color: #0F2F8A; }
  .mp-title svg { color: ${TP.blue}; flex-shrink: 0; }
  .mp-kicker { margin: 6px 4px 0; font-size: 12px; font-weight: 700; letter-spacing: 0.07em; text-transform: uppercase; color: var(--mp-muted); }
  .mp-muted { color: var(--mp-muted); font-size: 13px; }
  .mp-private { display: flex; align-items: center; gap: 6px; margin: 6px 0 0; }
  .mp-month { display: flex; align-items: center; gap: 4px; }
  .mp-month strong { min-width: 122px; text-align: center; font-size: 15px; color: ${TP.navy}; }
  .mp-icon { width: 38px; height: 38px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; border: 1px solid ${TP.border}; border-radius: 11px; background: #FFFFFF; color: ${TP.navy}; cursor: pointer; }
  .mp-icon-plain { border-color: transparent; background: transparent; color: var(--mp-muted); }
  .mp-icon:hover { background: var(--mp-soft); }
  .mp :is(.mp-icon, .mp-tick, .mp-chip, .mp-seg button, .mp-link, .mp-add):focus-visible { outline: 2px solid ${TP.blue}; outline-offset: 2px; }
  [dir="rtl"] .mp-flip { transform: scaleX(-1); }
  .mp-stats { display: flex; flex-wrap: wrap; gap: 8px 18px; margin-top: 12px; font-size: 14px; color: ${TP.navy}; }
  .mp-stats span { display: inline-flex; align-items: center; gap: 6px; }
  .mp-link { border: none; background: none; padding: 0; font: inherit; font-size: 14px; font-weight: 700; color: ${TP.blue}; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; min-height: 36px; }
  .mp-link-danger { color: var(--mp-bad); }

  /* ---------- a target: the mini tracker ---------- */
  .mp-target { padding: 0; overflow: hidden; }
  .mp-target-top { padding: 16px 18px 14px; background: linear-gradient(135deg, #F2F8FF 0%, #FFFFFF 70%); border-bottom: 1px solid var(--mp-line); }
  .mp-target-name { margin: 8px 0 0; font-size: 19px; font-weight: 800; color: ${TP.navy}; letter-spacing: -0.01em; overflow-wrap: anywhere; }
  .mp-target-sub { margin: 2px 0 0; font-size: 13.5px; color: var(--mp-muted); overflow-wrap: anywhere; }
  .mp-pill { display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; white-space: nowrap; }
  .mp-pill-on-track { background: #E3F6EC; color: #17704A; }
  .mp-pill-reached { background: var(--mp-ok); color: #FFFFFF; }
  .mp-pill-behind { background: #FFF2DC; color: #8A5A12; }
  .mp-pill-late { background: #FDECEC; color: #A3352E; }
  .mp-pill-open { background: #EEF4FB; color: #1452A8; }
  .mp-target-body { padding: 14px 18px 12px; }
  .mp-facts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .mp-fact { background: var(--mp-soft); border-radius: 12px; padding: 9px 11px; min-width: 0; }
  .mp-fact span { display: block; font-size: 11.5px; color: var(--mp-muted); }
  .mp-fact b { display: block; margin-top: 2px; font-size: 15px; color: ${TP.navy}; overflow-wrap: anywhere; }
  .mp-progress { margin-top: 14px; }
  .mp-progress-head { display: flex; justify-content: space-between; gap: 10px; font-size: 13px; color: var(--mp-muted); margin-bottom: 6px; }
  .mp-progress-head b { color: ${TP.navy}; }
  .mp-bar { height: 10px; border-radius: 999px; background: #E8EFF6; overflow: hidden; }
  .mp-bar > div { height: 100%; border-radius: inherit; background: linear-gradient(90deg, ${TP.gradStart}, ${TP.blue} 55%, #22D3E0); transition: width 0.6s ease; }
  .mp-target-reached .mp-bar > div { background: var(--mp-ok); }
  .mp-alert { margin-top: 12px; padding: 10px 12px; border-radius: 12px; font-size: 13.5px; line-height: 1.45; }
  .mp-alert-behind { background: #FFF7E8; color: #7A5410; }
  .mp-alert-late { background: #FDECEC; color: #8F2F29; }
  .mp-alert-reached { background: #E8F7EF; color: #17603F; }
  .mp-checks { list-style: none; margin: 8px 0 0; padding: 0; position: relative; }
  .mp-checks::before { content: ""; position: absolute; inset-inline-start: 11px; top: 16px; bottom: 16px; width: 2px; background: var(--mp-line); }
  .mp-check { position: relative; display: flex; align-items: center; gap: 12px; padding: 6px 0; }
  .mp-dot { position: relative; z-index: 1; flex-shrink: 0; width: 24px; height: 24px; box-sizing: border-box; border-radius: 50%; border: 2px solid ${TP.border}; background: #FFFFFF; color: #FFFFFF; display: inline-flex; align-items: center; justify-content: center; }
  .mp-check-ticked .mp-dot { background: var(--mp-ok); border-color: var(--mp-ok); }
  .mp-check-finish .mp-dot { border-color: ${TP.blue}; color: ${TP.blue}; }
  .mp-check-finish.mp-check-ticked .mp-dot { color: #FFFFFF; }
  .mp-check-date { width: 92px; flex-shrink: 0; font-size: 13px; font-weight: 700; color: ${TP.navy}; }
  .mp-check-what { min-width: 0; font-size: 14px; font-weight: 600; color: ${TP.navy}; }
  .mp-check-what small { display: block; font-size: 12.5px; font-weight: 400; color: var(--mp-muted); }
  .mp-target-foot { display: flex; gap: 4px; flex-wrap: wrap; margin-top: 10px; padding-top: 4px; border-top: 1px solid var(--mp-line); }
  .mp-add { width: 100%; min-height: 52px; border: 1.5px dashed #B9D2EC; border-radius: 16px; background: #FAFCFF; color: ${TP.blue}; font: inherit; font-weight: 700; font-size: 15px; display: flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer; }
  .mp-add:hover { background: #F1F7FE; }

  /* ---------- Muraja'ah ---------- */
  .mp-mur { display: flex; align-items: center; gap: 12px; }
  .mp-mur-icon { width: 42px; height: 42px; border-radius: 12px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: #E7F6F9; color: ${TP.teal}; }
  .mp-mur strong { display: block; margin: 1px 0; font-size: 15.5px; color: ${TP.navy}; }

  /* ---------- today ---------- */
  .mp-today { background: linear-gradient(135deg, ${TP.gradStart} 0%, ${TP.blue} 100%); color: #FFFFFF; border: none; }
  .mp-today h3 { margin: 0 0 12px; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.85; }
  .mp-today .mp-part { background: rgba(255,255,255,0.12); border-color: rgba(255,255,255,0.22); }
  .mp-today .mp-part-label, .mp-today .mp-part-sub { color: rgba(255,255,255,0.8); }
  .mp-today .mp-part-main { color: #FFFFFF; font-size: 17px; }
  .mp-today .mp-tick { width: 46px; height: 46px; border-color: rgba(255,255,255,0.7); background: transparent; color: transparent; }
  .mp-today .mp-tick[aria-pressed="true"] { background: #FFFFFF; color: var(--mp-ok); border-color: #FFFFFF; }
  .mp-today-note { display: flex; align-items: center; gap: 10px; font-size: 16px; font-weight: 600; }
  .mp-today-done { margin: 12px 0 0; font-weight: 700; }

  .mp-parts { display: grid; gap: 8px; }
  .mp-part { display: flex; align-items: center; gap: 12px; border: 1px solid var(--mp-line); border-radius: 12px; padding: 10px 12px; background: #FAFCFE; }
  .mp-part-label { display: flex; align-items: center; gap: 6px; font-size: 11.5px; font-weight: 700; color: var(--mp-muted); text-transform: uppercase; letter-spacing: 0.05em; }
  .mp-part-main { display: block; margin-top: 2px; font-size: 15.5px; font-weight: 700; color: ${TP.navy}; overflow-wrap: anywhere; }
  .mp-part-sub { display: block; font-size: 12.5px; color: var(--mp-muted); margin-top: 1px; overflow-wrap: anywhere; }
  .mp-tick { flex-shrink: 0; width: 40px; height: 40px; border-radius: 50%; border: 2px solid ${TP.border}; background: #FFFFFF; color: transparent; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; transition: background 0.15s, border-color 0.15s; }
  .mp-tick[aria-pressed="true"] { background: var(--mp-ok); border-color: var(--mp-ok); color: #FFFFFF; }
  .mp-tick:disabled { cursor: default; opacity: 0.45; }
  .mp-amount { font-size: 11.5px; font-weight: 800; color: #0F4FA8; background: #E4EFFC; border-radius: 999px; padding: 1px 8px; text-transform: none; letter-spacing: 0; }
  .mp-today .mp-amount { background: rgba(255,255,255,0.95); color: #0F4FA8; }
  .mp-changed { font-size: 10.5px; font-weight: 700; color: #7A5410; background: #FFF4DC; border-radius: 999px; padding: 1px 7px; text-transform: none; letter-spacing: 0; }

  /* ---------- the days ---------- */
  .mp-days { display: grid; gap: 8px; margin-top: 12px; }
  .mp-day { display: flex; gap: 10px; align-items: flex-start; border: 1px solid var(--mp-line); border-radius: 14px; padding: 10px; background: #FFFFFF; }
  .mp-date { width: 46px; flex-shrink: 0; border-radius: 11px; background: var(--mp-soft); text-align: center; padding: 6px 0; color: ${TP.navy}; }
  .mp-date small { display: block; font-size: 11px; font-weight: 700; color: var(--mp-muted); text-transform: uppercase; }
  .mp-date b { display: block; font-size: 19px; line-height: 1.15; }
  .mp-day .mp-parts { flex: 1; min-width: 0; gap: 0; }
  .mp-day .mp-part { padding: 6px 4px 6px 6px; background: transparent; border-color: transparent; border-radius: 0; }
  .mp-day .mp-part + .mp-part { border-top: 1px dashed var(--mp-line); }
  .mp-day .mp-tick { width: 34px; height: 34px; }
  .mp-day-done { background: linear-gradient(160deg, #F0FAF5, #FFFFFF 70%); border-color: #BFE6D2; }
  .mp-day-done .mp-date { background: #DDF3E7; color: #17603F; }
  .mp-day-missed .mp-date { background: #FDECEC; color: #A3352E; }
  .mp-day-today { border-color: ${TP.blue}; box-shadow: 0 0 0 1px ${TP.blue}; }
  .mp-day-today .mp-date { background: ${TP.blue}; color: #FFFFFF; }
  .mp-day-today .mp-date small { color: rgba(255,255,255,0.85); }
  .mp-day-rest { align-items: center; border-style: dashed; color: var(--mp-muted); font-size: 14px; }
  .mp-day-rest .mp-date { background: transparent; }
  .mp-earlier { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 12px; padding: 6px 12px; border-radius: 12px; background: var(--mp-soft); font-size: 14px; color: ${TP.navy}; }

  .mp-empty { text-align: center; padding: 26px 12px 8px; }
  .mp-empty-icon { display: inline-grid; place-items: center; width: 62px; height: 62px; border-radius: 20px; background: #EAF1FB; color: ${TP.blue}; margin-bottom: 12px; }
  .mp-empty h3 { margin: 0 0 6px; font-size: 20px; color: ${TP.navy}; }
  .mp-empty p { margin: 0 auto 16px; max-width: 440px; color: var(--mp-muted); line-height: 1.5; }

  /* ---------- forms ---------- */
  .mp-sheet-back { --mp-line: #E6EEF6; --mp-soft: #F5F9FD; --mp-muted: ${TP.secondaryText}; --mp-ok: #1E8A5A; --mp-bad: #C2453D; }
  .mp-sheet-back.pl-en { font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
  .mp-sheet-back { position: fixed; inset: 0; z-index: 900; background: rgba(13,40,70,0.45); display: flex; align-items: center; justify-content: center; padding: 16px; }
  /* The sheet: its title and its Save button stay in sight; what's between them scrolls. */
  .mp-sheet { width: 100%; max-width: 560px; max-height: 92vh; max-height: 92dvh; display: flex; flex-direction: column; overflow: hidden; background: #FFFFFF; border-radius: 20px; box-shadow: 0 24px 60px rgba(0,0,0,0.25); box-sizing: border-box; font-family: inherit; color: ${TP.navy}; --mp-muted: ${TP.secondaryText}; }
  .mp-sheet-head { flex-shrink: 0; display: flex; align-items: center; gap: 8px; padding: 14px 12px 12px 20px; border-bottom: 1px solid var(--mp-line, #E6EEF6); }
  [dir="rtl"] .mp-sheet-head { padding: 14px 20px 12px 12px; }
  .mp-sheet h3 { margin: 0; flex: 1; min-width: 0; font-size: 17px; color: ${TP.navy}; display: flex; align-items: center; gap: 8px; }
  .mp-sheet h3 svg { color: ${TP.blue}; flex-shrink: 0; }
  .mp-sheet-body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; padding: 4px 20px 18px; }
  .mp-sheet-foot { flex-shrink: 0; padding: 12px 20px calc(12px + env(safe-area-inset-bottom, 0px)); border-top: 1px solid #E6EEF6; background: #FFFFFF; }
  .mp-sheet-foot .mp-error { margin: 0 0 10px; }
  .mp-sheet-foot .mp-actions { margin: 0; }
  .mp-sheet-foot .mp-actions .hz-btn-primary { flex: 1; min-height: 48px; font-size: 16px; }
  .mp-sheet :is(.mp-chip, .mp-seg button, .mp-step button, .mp-icon):focus-visible { outline: 2px solid ${TP.blue}; outline-offset: 2px; }
  .mp-group { margin-top: 18px; }
  .mp-label { display: block; font-size: 13.5px; font-weight: 700; color: ${TP.navy}; margin-bottom: 7px; }
  .mp-two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .mp-pos { display: grid; grid-template-columns: minmax(0, 1fr) 104px; gap: 8px; }
  .mp-pos .hz-select { padding: 0 6px 0 10px; }
  .mp-pos-one { grid-template-columns: minmax(0, 1fr); }
  .mp-hint { display: block; margin-top: 6px; font-size: 12.5px; color: var(--mp-muted); min-height: 16px; }
  .mp-hint b { color: #1452A8; font-weight: 700; }
  .mp-seg { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; padding: 4px; border-radius: 13px; background: #EEF3F9; }
  .mp-seg-two { grid-template-columns: repeat(2, 1fr); }
  .mp-seg button { min-height: 40px; border: none; border-radius: 10px; background: transparent; color: #4A6480; font: inherit; font-weight: 700; font-size: 14px; cursor: pointer; }
  .mp-seg button[aria-pressed="true"] { background: #FFFFFF; color: ${TP.blue}; box-shadow: 0 2px 8px rgba(18,59,103,0.12); }
  .mp-chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .mp-chip { min-height: 38px; padding: 0 13px; border-radius: 10px; border: 1px solid ${TP.border}; background: #FFFFFF; color: ${TP.navy}; font: inherit; font-size: 13.5px; font-weight: 600; cursor: pointer; }
  .mp-chip[aria-pressed="true"] { background: ${TP.blue}; color: #FFFFFF; border-color: ${TP.blue}; }
  .mp-calc { margin-top: 18px; border-radius: 16px; padding: 14px 16px; background: linear-gradient(135deg, #EEF6FF, #F6FBFF); border: 1px solid #D3E5F8; }
  .mp-calc-label { font-size: 12.5px; font-weight: 700; color: var(--mp-muted); }
  .mp-calc-min { margin-top: 2px; font-size: 22px; font-weight: 800; color: ${TP.blue}; letter-spacing: -0.01em; line-height: 1.25; }
  .mp-calc p { margin: 4px 0 0; font-size: 13px; color: var(--mp-muted); }
  .mp-switch { display: flex; align-items: center; gap: 10px; font-weight: 600; font-size: 14px; color: ${TP.navy}; cursor: pointer; min-height: 40px; }
  .mp-switch input { width: 20px; height: 20px; accent-color: ${TP.blue}; flex-shrink: 0; }
  .mp-error { margin-top: 14px; padding: 10px 12px; border-radius: 12px; background: #FDECEC; color: #9B2C2C; font-size: 14px; }
  .mp-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 20px; }
  .mp-also { display: flex; gap: 4px 14px; flex-wrap: wrap; margin-top: 8px; }

  @media (max-width: 560px) {
    .mp-card { padding: 14px; }
    .mp-target { padding: 0; }
    .mp-target-top, .mp-target-body { padding-inline: 14px; }
    .mp-facts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .mp-facts .mp-fact:last-child { grid-column: 1 / -1; }
    .mp-two:not(.mp-two-keep) { grid-template-columns: minmax(0, 1fr); gap: 14px; }
    .mp-sheet-back { align-items: flex-end; padding: 0; }
    .mp-sheet { max-height: 94vh; max-height: 94dvh; border-radius: 20px 20px 0 0; }
    .mp-sheet-head { padding: 12px 8px 10px 16px; }
    [dir="rtl"] .mp-sheet-head { padding: 12px 16px 10px 8px; }
    .mp-sheet-body { padding: 2px 16px 16px; }
    .mp-sheet-foot { padding-inline: 16px; }
    .mp-group { margin-top: 14px; }
    /* 16px and up: phones don't zoom in on the box being typed in. */
    .mp-sheet :is(.hz-input, .hz-select) { font-size: 16px; }
    .mp-sheet input[type="date"] { padding: 0 8px; }
    .mp-check-date { width: 78px; }
  }
`;

// ---------- small pieces ----------

const int = (v) => { const n = v === "" || v == null ? NaN : Number(v); return Number.isInteger(n) ? n : NaN; };

function NumberBox({ value, onChange, min, max, label, id }) {
  return <input id={id} className="hz-input" type="number" inputMode="numeric" min={min} max={max} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />;
}

// A position in the form's fields ⇄ a number in the target's mode.
function posFields(mode, n, side) {
  if (!Number.isInteger(n)) return {};
  if (mode === "ayah") { const r = ayahRef(n); return { [`${side}Surah`]: r.surah, [`${side}Ayah`]: String(r.ayah) }; }
  if (mode === "line") { const p = pageLineOf(n); return { [`${side}Page`]: String(p.page), [`${side}Line`]: String(p.line) }; }
  return { [`${side}Page`]: String(n) };
}
function posOf(mode, f, side) {
  if (mode === "ayah") {
    const s = f[`${side}Surah`], a = int(f[`${side}Ayah`]);
    if (!s || !Number.isInteger(a) || a < 1 || a > SURAH_AYAH_COUNTS[s - 1]) return NaN;
    return ayahNumberOf(s, a);
  }
  const p = int(f[`${side}Page`]);
  if (!Number.isInteger(p) || p < 1 || p > TOTAL_PAGES) return NaN;
  if (mode === "page") return p;
  const l = int(f[`${side}Line`] || "1");
  return l >= 1 && l <= LINES_PER_PAGE ? lineOf(p, l) : NaN;
}
const EMPTY_POS = { fromSurah: null, fromAyah: "", toSurah: null, toAyah: "", fromPage: "", fromLine: "1", toPage: "", toLine: "15" };

// Where a portion starts or ends, with the surah and ayah (or page) it is under it.
function PosInput({ mode, f, set, side, label, edge }) {
  const { t, q } = usePortalLang();
  const id = `mp-${side}`;
  const n = posOf(mode, f, side);
  const hint = Number.isInteger(n) ? describePosition(mode, n, edge).sub : "";
  return (
    <div>
      <label className="mp-label" htmlFor={id}>{label}</label>
      {mode === "ayah" && (
        <div className="mp-pos">
          <SurahSelect id={id} value={f[`${side}Surah`]} placeholder={t("Surah")}
            onChange={(s) => set({ [`${side}Surah`]: s, [`${side}Ayah`]: side === "to" ? String(SURAH_AYAH_COUNTS[s - 1]) : "1" })} />
          <NumberBox value={f[`${side}Ayah`]} onChange={(v) => set({ [`${side}Ayah`]: v })} min={1} max={f[`${side}Surah`] ? SURAH_AYAH_COUNTS[f[`${side}Surah`] - 1] : 286} label={`${label}: ${t("Ayah")}`} />
        </div>
      )}
      {mode === "line" && (
        <div className="mp-pos">
          <NumberBox id={id} value={f[`${side}Page`]} onChange={(v) => set({ [`${side}Page`]: v })} min={1} max={TOTAL_PAGES} label={`${label}: ${t("Page")}`} />
          <select className="hz-select" aria-label={`${label}: ${t("Line")}`} value={f[`${side}Line`]} onChange={(e) => set({ [`${side}Line`]: e.target.value })}>
            {Array.from({ length: LINES_PER_PAGE }, (_, i) => <option key={i} value={String(i + 1)}>{t("Line")} {i + 1}</option>)}
          </select>
        </div>
      )}
      {mode === "page" && <div className="mp-pos mp-pos-one"><NumberBox id={id} value={f[`${side}Page`]} onChange={(v) => set({ [`${side}Page`]: v })} min={1} max={TOTAL_PAGES} label={`${label}: ${t("Page")}`} /></div>}
      <span className="mp-hint">{hint ? <b>{q(hint)}</b> : mode === "ayah" ? "" : `${t("Page")} 1–${TOTAL_PAGES}`}</span>
    </div>
  );
}

// A form over the page: its title and its buttons (`foot`) stay in sight and
// the fields between them scroll; the page behind doesn't move. It is put on
// the page itself, above the portal's menu bar (which used to cover Save on
// phones), in the portal's language and direction.
function Sheet({ title, Icon, onClose, onSubmit, foot, children }) {
  const { t, dv } = usePortalLang();
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const release = lockScroll();
    return () => { window.removeEventListener("keydown", onKey); release(); };
  }, [onClose]);
  return createPortal(
    <div className={`mp-sheet-back ${dv ? "pl-dv" : "pl-en"}`} lang={dv ? "dv" : "en"} dir={dv ? "rtl" : "ltr"} role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="mp-sheet" role="dialog" aria-modal="true" aria-label={title} onSubmit={onSubmit} noValidate>
        <div className="mp-sheet-head">
          <h3><Icon size={20} aria-hidden="true" />{title}</h3>
          <button type="button" className="mp-icon mp-icon-plain" onClick={onClose} aria-label={t("Close")}><X size={20} aria-hidden="true" /></button>
        </div>
        <div className="mp-sheet-body">{children}</div>
        <div className="mp-sheet-foot">{foot}</div>
      </form>
    </div>,
    document.body,
  );
}

// One target of a day (New Hifz or Muraja'ah) with its tick.
function Part({ Icon, label, badge, main, sub, done, onTick, disabled, changed }) {
  const { t } = usePortalLang();
  return (
    <div className="mp-part">
      <div className="mp-grow">
        <span className="mp-part-label"><Icon size={13} aria-hidden="true" />{label}{badge && <span className="mp-amount">{badge}</span>}{changed && <span className="mp-changed">{t("Changed")}</span>}</span>
        {main.map((m, i) => <span key={i} className="mp-part-main">{m}</span>)}
        {sub && <span className="mp-part-sub">{sub}</span>}
      </div>
      <button type="button" className="mp-tick" aria-pressed={!!done} disabled={disabled} onClick={onTick}
        aria-label={`${label}: ${done ? t("Done") : t("Not done yet")}`} title={disabled ? t("You can tick a day once it comes.") : undefined}>
        <Check size={20} strokeWidth={3} aria-hidden="true" />
      </button>
    </div>
  );
}

// An amount in the portal's language: "5 ayahs", "1 page 5 lines", "4 lines".
const useAmount = () => {
  const { t, q } = usePortalLang();
  return useCallback((unit, n) => (unit === "line" ? q(amountText("line", n)) : `${n} ${t(amountWord(unit, n))}`), [t, q]);
};

// A day's amount, or its smallest and biggest: "5 lines", "3 – 4 lines",
// "1 page – 1 page 2 lines", "4 – 5 ayahs".
const amountRange = (amount, unit, least, most) => {
  if (least === most) return amount(unit, most);
  if (unit === "ayah" || most < LINES_PER_PAGE) return `${least} – ${amount(unit, most)}`;
  return `${amount(unit, least)} – ${amount(unit, most)}`;
};

const murajaAmount = (t, n) => (n === 20 ? t("1 Juz") : n === 10 ? t("½ Juz") : `${n} ${t(amountWord("page", n))}`);

// ---------- a target: form ----------

function TargetForm({ plan, index, month, today, start: suggested, onSave, onClose }) {
  const { t, q, date } = usePortalLang();
  const amount = useAmount();
  const targets = plan?.targets || [];
  const old = index != null ? targets[index] : null;
  const prev = targets[(index ?? targets.length) - 1];
  const last = lastDayOf(month);
  const minStart = prev ? addDay(prev.start, 1) : `${month}-01`;
  const mode0 = old?.mode || suggested?.mode || "ayah";
  const thisMonthToday = today.slice(0, 7) === month ? today : null;
  // A new target starts the day after the one before it finishes (or today, if later).
  const after = [suggested?.start, thisMonthToday].filter((d) => d && d >= minStart && d <= last).sort().pop();
  const startDay = old?.start || (prev ? after || minStart : (plan?.startDate || defaultStart(month, today)));
  const [f, setF] = useState(() => ({
    mode: mode0,
    ...EMPTY_POS,
    ...(old ? { ...posFields(old.mode, old.from, "from"), ...posFields(old.mode, old.to, "to") } : suggested ? posFields(mode0, suggested.from, "from") : {}),
    start: startDay,
    by: old?.by || (addDay(startDay, 13) < last ? addDay(startDay, 13) : last),
    restDays: [...(plan?.restDays ?? [5])],
  }));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (patch) => { setError(""); setF((x) => ({ ...x, ...patch })); };
  // Counting another way keeps the same places (page 562 → Al-Mulk 1).
  const setMode = (mode) => {
    if (mode === f.mode) return;
    const keep = {};
    for (const [side, edge] of [["from", "start"], ["to", "end"]]) {
      const n = posOf(f.mode, f, side);
      if (Number.isInteger(n)) Object.assign(keep, posFields(mode, convertPosition(f.mode, n, mode, edge), side));
    }
    set({ mode, ...EMPTY_POS, ...keep });
  };

  const draftPlan = { ...(plan || {}), startDate: plan?.startDate && plan.startDate < f.start ? plan.startDate : f.start, restDays: f.restDays };
  const target = { mode: f.mode, from: posOf(f.mode, f, "from"), to: posOf(f.mode, f, "to"), start: f.start, by: f.by };
  const placed = Number.isInteger(target.from) && Number.isInteger(target.to) && target.to >= target.from && !!f.start && !!f.by && f.by >= f.start;
  const share = placed ? targetShare(draftPlan, target) : null;
  const name = placed ? describeTarget(target) : null;
  const daily = share && share.days ? amountRange(amount, share.unit, share.least, share.most) : "";
  const emptyDays = share && share.total < share.days ? share.days - share.total : 0;

  const save = async (e) => {
    e.preventDefault();
    const problem = checkTarget(target);
    if (problem) { setError(t(problem)); return; }
    if (f.start < minStart || f.start > last || f.by > last) { setError(t("Choose days in this month, after the target before it starts.")); return; }
    if (!share?.days) { setError(t("There are no study days between these two days.")); return; }
    setBusy(true);
    try { await onSave(target, f.restDays, draftPlan.startDate); }
    catch { setError(t("Couldn't save. Check your internet and try again.")); setBusy(false); }
  };

  const foot = (
    <>
      {error && <div className="mp-error" role="alert">{error}</div>}
      <div className="mp-actions">
        <button type="submit" className="hz-btn hz-btn-primary" disabled={busy}>{busy ? t("Saving…") : t("Save target")}</button>
        <button type="button" className="hz-btn hz-btn-outline" onClick={onClose} disabled={busy}>{t("Cancel")}</button>
      </div>
    </>
  );

  return (
    <Sheet title={old ? t("Change target") : t("New target")} Icon={Target} onClose={onClose} onSubmit={save} foot={foot}>
      <div className="mp-group">
        <span className="mp-label">{t("Count it by")}</span>
        <div className="mp-seg" role="group" aria-label={t("Count it by")}>
          <button type="button" aria-pressed={f.mode === "ayah"} onClick={() => setMode("ayah")}>{t("Ayah")}</button>
          <button type="button" aria-pressed={f.mode === "line"} onClick={() => setMode("line")}>{t("Line")}</button>
          <button type="button" aria-pressed={f.mode === "page"} onClick={() => setMode("page")}>{t("Page")}</button>
        </div>
      </div>
      <div className="mp-group mp-two">
        <PosInput mode={f.mode} f={f} set={set} side="from" edge="start" label={t("Start from")} />
        <PosInput mode={f.mode} f={f} set={set} side="to" edge="end" label={t("My target")} />
      </div>
      <div className="mp-group mp-two mp-two-keep">
        <div>
          <label className="mp-label" htmlFor="mp-start">{t("Start on")}</label>
          <input id="mp-start" className="hz-input" type="date" min={minStart} max={last} value={f.start} onChange={(e) => set({ start: e.target.value })} />
        </div>
        <div>
          <label className="mp-label" htmlFor="mp-by">{t("Finish by")}</label>
          <input id="mp-by" className="hz-input" type="date" min={f.start} max={last} value={f.by} onChange={(e) => set({ by: e.target.value })} />
        </div>
      </div>
      <div className="mp-group">
        <span className="mp-label">{t("Rest days (nothing planned)")}</span>
        <div className="mp-chips" role="group" aria-label={t("Rest days (nothing planned)")}>
          {WEEK.map(([n, wd]) => (
            <button key={n} type="button" className="mp-chip" aria-pressed={f.restDays.includes(n)}
              onClick={() => set({ restDays: f.restDays.includes(n) ? f.restDays.filter((x) => x !== n) : [...f.restDays, n] })}>{t(wd)}</button>
          ))}
        </div>
      </div>

      {share && share.days > 0 && (
        <div className="mp-calc" aria-live="polite">
          <div className="mp-calc-label">{t("Memorise each day")}</div>
          <div className="mp-calc-min">{daily}</div>
          <p>{q(name.main)} · {q(name.sub)}</p>
          <p>{t("{total} in {days} study days, from {start} to {by}.", { total: amount(share.unit, share.total), days: share.days, start: date(f.start, "wdm"), by: date(f.by, "wdm") })}</p>
          {emptyDays > 0 && <p>{t("{n} of these days have no new lesson.", { n: emptyDays })}</p>}
        </div>
      )}
      {share && share.days === 0 && <div className="mp-error">{t("There are no study days between these two days.")}</div>}
      {Number.isInteger(target.from) && Number.isInteger(target.to) && target.to < target.from && <div className="mp-error">{t("The target must come after the start.")}</div>}
    </Sheet>
  );
}

// ---------- Muraja'ah: form ----------

function MurajaForm({ plan, memorised, onSave, onClose }) {
  const { t, q } = usePortalLang();
  const m = plan.muraja;
  const blocks = pageRanges(memorised);
  // The page numbers come from the Hifz tracker: its biggest block of memorised pages.
  const big = blocks.reduce((a, b) => (!a || b[1] - b[0] > a[1] - a[0] ? b : a), null);
  const [f, setF] = useState(() => ({
    source: m ? m.source || "pages" : memorised.length ? "memorised" : "pages",
    from: String(m?.fromPage ?? big?.[0] ?? ""),
    to: String(m?.toPage ?? big?.[1] ?? ""),
    per: m?.perDay ?? 2,
    withYesterday: m ? !!m.withYesterday : true,
    withNew: m ? m.withNew !== false : true,
  }));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (patch) => { setError(""); setF((x) => ({ ...x, ...patch })); };
  const from = int(f.from), to = int(f.to);
  const pagesOk = from >= 1 && to <= TOTAL_PAGES && to >= from;
  const byTracker = f.source === "memorised";
  const count = byTracker ? memorised.length : pagesOk ? to - from + 1 : 0;
  const save = async (e) => {
    e.preventDefault();
    const next = byTracker
      ? { source: "memorised", ranges: blocks, perDay: f.per, withYesterday: f.withYesterday, withNew: f.withNew }
      : { source: "pages", fromPage: from, toPage: to, perDay: f.per, withYesterday: f.withYesterday, withNew: f.withNew };
    const problem = checkMuraja(next);
    if (problem) { setError(t(problem)); return; }
    setBusy(true);
    try { await onSave(next); } catch { setError(t("Couldn't save. Check your internet and try again.")); setBusy(false); }
  };
  const stop = async () => {
    setBusy(true);
    try { await onSave(null); } catch { setError(t("Couldn't save. Check your internet and try again.")); setBusy(false); }
  };
  const foot = (
    <>
      {error && <div className="mp-error" role="alert">{error}</div>}
      <div className="mp-actions">
        <button type="submit" className="hz-btn hz-btn-primary" disabled={busy}>{busy ? t("Saving…") : t("Save Muraja'ah")}</button>
        <button type="button" className="hz-btn hz-btn-outline" onClick={onClose} disabled={busy}>{t("Cancel")}</button>
      </div>
      {m && <div className="mp-also"><button type="button" className="mp-link mp-link-danger" onClick={stop} disabled={busy}>{t("No Muraja'ah")}</button></div>}
    </>
  );
  return (
    <Sheet title={t("My Muraja'ah")} Icon={RotateCw} onClose={onClose} onSubmit={save} foot={foot}>
      <div className="mp-group">
        <span className="mp-label">{t("How much each day")}</span>
        <div className="mp-chips" role="group" aria-label={t("How much each day")}>
          {MURAJA_AMOUNTS.map((n) => <button key={n} type="button" className="mp-chip" aria-pressed={f.per === n} onClick={() => set({ per: n })}>{murajaAmount(t, n)}</button>)}
        </div>
      </div>
      <div className="mp-group">
        <span className="mp-label">{t("Which pages")}</span>
        {memorised.length > 0 && (
          <div className="mp-seg mp-seg-two" role="group" aria-label={t("Which pages")}>
            <button type="button" aria-pressed={byTracker} onClick={() => set({ source: "memorised" })}>{t("All I've memorised")}</button>
            <button type="button" aria-pressed={!byTracker} onClick={() => set({ source: "pages" })}>{t("Pages I choose")}</button>
          </div>
        )}
        {byTracker ? (
          <p className="mp-hint"><b>{blocks.map(([a, b]) => q(describePages(a, b))).join(" · ")}</b><br />{t("From your Hifz tracker. It keeps up as your teacher adds pages.")}</p>
        ) : (
          <div className="mp-two mp-two-keep" style={{ marginTop: memorised.length ? 12 : 0 }}>
            <div>
              <label className="mp-label" htmlFor="mp-mur-from">{t("Revise from page")}</label>
              <NumberBox id="mp-mur-from" value={f.from} onChange={(v) => set({ from: v })} min={1} max={TOTAL_PAGES} />
              <span className="mp-hint">{from >= 1 && from <= TOTAL_PAGES ? <b>{q(describePosition("page", from, "start").sub)}</b> : ""}</span>
            </div>
            <div>
              <label className="mp-label" htmlFor="mp-mur-to">{t("To page")}</label>
              <NumberBox id="mp-mur-to" value={f.to} onChange={(v) => set({ to: v })} min={1} max={TOTAL_PAGES} />
              <span className="mp-hint">{to >= 1 && to <= TOTAL_PAGES ? <b>{q(describePosition("page", to, "end").sub)}</b> : ""}</span>
            </div>
          </div>
        )}
      </div>
      {count > 0 && <p className="mp-hint">{t("{n} pages, {per} a day: you go round them every {days} study days.", { n: count, per: murajaAmount(t, f.per), days: Math.ceil(count / f.per) })}</p>}
      <div className="mp-group">
        <label className="mp-switch"><input type="checkbox" checked={f.withNew} onChange={(e) => set({ withNew: e.target.checked })} />{t("Add each new Hifz page once it's done")}</label>
        <label className="mp-switch"><input type="checkbox" checked={f.withYesterday} onChange={(e) => set({ withYesterday: e.target.checked })} />{t("Also revise yesterday's lesson")}</label>
      </div>
    </Sheet>
  );
}

// ---------- changing one day ----------

function DayForm({ plan, day, mode, onSave, onClose }) {
  const { t, date } = usePortalLang();
  const own = day.own || {};
  const [rest, setRest] = useState(day.isRest);
  const [f, setF] = useState(() => ({
    ...EMPTY_POS,
    ...(mode && day.newPart ? { ...posFields(mode, day.newPart.from, "from"), ...posFields(mode, day.newPart.to, "to") } : {}),
    murFrom: String(day.muraja.find((m) => m.kind === "pages")?.from ?? ""),
    murTo: String([...day.muraja].reverse().find((m) => m.kind === "pages")?.to ?? ""),
  }));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (patch) => { setError(""); setF((x) => ({ ...x, ...patch })); };
  const restByWeek = (plan.restDays || []).includes(weekday(day.date));

  const save = async (e) => {
    e.preventDefault();
    const next = {};
    if (rest !== restByWeek) next.rest = rest;
    if (!rest && mode) {
      const a = posOf(mode, f, "from"), b = posOf(mode, f, "to");
      const any = mode === "ayah" ? f.fromSurah || f.toSurah : f.fromPage || f.toPage;
      if (any) {
        if (!Number.isInteger(a) || !Number.isInteger(b) || b < a) { setError(t("Choose where to start and your target.")); return; }
        if (!day.newPart || a !== day.newPart.from || b !== day.newPart.to || own.newFrom != null) { next.newFrom = a; next.newTo = b; }
      }
    }
    if (!rest && (f.murFrom || f.murTo)) {
      const a = int(f.murFrom), b = int(f.murTo);
      if (!(a >= 1 && b <= TOTAL_PAGES && b >= a)) { setError(t("Choose the pages to revise.")); return; }
      const planned = day.muraja.filter((m) => m.kind === "pages");
      const same = planned.length === 1 && planned[0].from === a && planned[0].to === b;
      if (!same || own.murFrom != null) { next.murFrom = a; next.murTo = b; }
    }
    send(Object.keys(next).length ? next : null);
  };
  const send = async (own) => {
    setBusy(true);
    try { await onSave(own); } catch { setError(t("Couldn't save. Check your internet and try again.")); setBusy(false); }
  };
  const foot = (
    <>
      {error && <div className="mp-error" role="alert">{error}</div>}
      <div className="mp-actions">
        <button type="submit" className="hz-btn hz-btn-primary" disabled={busy}>{busy ? t("Saving…") : t("Save day")}</button>
        <button type="button" className="hz-btn hz-btn-outline" onClick={onClose} disabled={busy}>{t("Cancel")}</button>
      </div>
      {Object.keys(own).length > 0 && <div className="mp-also"><button type="button" className="mp-link" onClick={() => send(null)} disabled={busy}>{t("Use the plan for this day")}</button></div>}
    </>
  );

  return (
    <Sheet title={`${t("Change this day")} · ${date(day.date, "wdm")}`} Icon={PenLine} onClose={onClose} onSubmit={save} foot={foot}>
      <div className="mp-group"><label className="mp-switch"><input type="checkbox" checked={rest} onChange={(e) => setRest(e.target.checked)} /><Coffee size={18} aria-hidden="true" />{t("Make it a rest day")}</label></div>
      {!rest && mode && (
        <div className="mp-group">
          <span className="mp-label">{t("New Hifz")}</span>
          <div className="mp-two">
            <PosInput mode={mode} f={f} set={set} side="from" edge="start" label={t("Start from")} />
            <PosInput mode={mode} f={f} set={set} side="to" edge="end" label={t("Up to")} />
          </div>
          <span className="mp-hint">{t("The days after this one share out what is left.")}</span>
        </div>
      )}
      {!rest && (
        <div className="mp-group">
          <span className="mp-label">{t("Muraja'ah")}</span>
          <div className="mp-two mp-two-keep">
            <div><label className="mp-label" htmlFor="mp-day-mur-from">{t("Revise from page")}</label><NumberBox id="mp-day-mur-from" value={f.murFrom} onChange={(v) => set({ murFrom: v })} min={1} max={TOTAL_PAGES} /></div>
            <div><label className="mp-label" htmlFor="mp-day-mur-to">{t("To page")}</label><NumberBox id="mp-day-mur-to" value={f.murTo} onChange={(v) => set({ murTo: v })} min={1} max={TOTAL_PAGES} /></div>
          </div>
        </div>
      )}
    </Sheet>
  );
}

// ---------- a target: the mini tracker ----------

function StatusPill({ status }) {
  const { t } = usePortalLang();
  const text = status === "reached" ? t("Reached") : status === "on-track" ? t("On track") : status === "behind" ? t("Behind") : status === "late" ? t("Past the finish day") : t("No finish day");
  return <span className={`mp-pill mp-pill-${status}`}>{status === "reached" && <Check size={13} strokeWidth={3} aria-hidden="true" />}{text}</span>;
}

function TargetCard({ plan, index, days, today, onEdit, onDelete }) {
  const { t, q, date } = usePortalLang();
  const tg = plan.targets[index];
  const amount = useAmount();
  const p = targetProgress(plan, days, index, today);
  const name = describeTarget(tg);
  const share = tg.by ? targetShare(plan, { ...tg, start: tg.start || plan.startDate }) : null;
  const each = share?.days ? amountRange(amount, p.unit, share.least, share.most) : amount(p.unit, tg.perDay || 0);
  const label = t("Target {n}", { n: index + 1 });
  return (
    <section className={`mp-card mp-target ${p.reached ? "mp-target-reached" : ""}`} aria-label={`${label}: ${q(name.main)}`}>
      <div className="mp-target-top">
        <div className="mp-row">
          <span className="mp-kicker mp-grow" style={{ margin: 0 }}><Target size={13} aria-hidden="true" style={{ verticalAlign: "-2px" }} /> {label}</span>
          <StatusPill status={p.status} />
        </div>
        <p className="mp-target-name">{q(name.main)}</p>
        <p className="mp-target-sub">{q(name.sub)}</p>
      </div>
      <div className="mp-target-body">
        <div className="mp-facts">
          <div className="mp-fact"><span>{t("Finish by")}</span><b>{tg.by ? date(tg.by, "wdm") : "—"}</b></div>
          <div className="mp-fact"><span>{t("Each day")}</span><b>{each}</b></div>
          <div className="mp-fact"><span>{t("Study days left")}</span><b>{p.reached || p.daysLeft == null ? "—" : p.daysLeft}</b></div>
        </div>
        <div className="mp-progress">
          <div className="mp-progress-head"><span>{t("{done} of {total} done", { done: amount(p.unit, p.done), total: amount(p.unit, p.total) })}</span><b>{p.percent}%</b></div>
          <div className="mp-bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.percent}><div style={{ width: `${p.percent}%` }} /></div>
        </div>
        {p.status === "behind" && <div className="mp-alert mp-alert-behind">{t("A little behind ({n} not ticked). Memorise about {each} a day from now to finish on time.", { n: amount(p.unit, p.behindBy), each: amount(p.unit, p.needNow) })}</div>}
        {p.status === "late" && <div className="mp-alert mp-alert-late">{t("The finish day has passed. {left} still to go: change the target to set a new day.", { left: amount(p.unit, p.left) })}</div>}
        {p.reached && <div className="mp-alert mp-alert-reached">{t("Target reached. MashaAllah! Set your next target below.")}</div>}
        {!p.reached && p.checkpoints.length > 0 && (
          <>
            <p className="mp-kicker" style={{ marginTop: 16 }}>{t("Where you'll be")}</p>
            <ol className="mp-checks">
              {p.checkpoints.map((c) => {
                const at = describeReach(p.unit, c.upTo);
                return (
                  <li key={c.date} className={`mp-check ${c.ticked ? "mp-check-ticked" : ""} ${c.finish ? "mp-check-finish" : ""}`}>
                    <span className="mp-dot" aria-hidden="true">{c.ticked ? <Check size={14} strokeWidth={3} /> : c.finish ? <Flag size={12} /> : null}</span>
                    <span className="mp-check-date">{date(c.date, "wdm")}</span>
                    <span className="mp-check-what">
                      {t("Up to {place}", { place: q(at.main) })}
                      <small>{q(at.sub)}{c.finish ? ` · ${t("Target")}` : ""}{c.ticked ? ` · ${t("Done")}` : ""}</small>
                    </span>
                  </li>
                );
              })}
            </ol>
            {p.unplanned > 0 && p.plannedEnd != null && <p className="mp-muted" style={{ margin: "8px 0 0" }}>{t("This month ends before the target. {left} will be left.", { left: amount(p.unit, p.unplanned) })}</p>}
          </>
        )}
        <div className="mp-target-foot">
          <button type="button" className="mp-link" onClick={onEdit}><PenLine size={15} aria-hidden="true" />{t("Change target")}</button>
          <span className="mp-grow" />
          <button type="button" className="mp-link mp-link-danger" onClick={onDelete}><Trash2 size={15} aria-hidden="true" />{t("Remove")}</button>
        </div>
      </div>
    </section>
  );
}

// A day's targets in words.
function useDayText() {
  const { t, q } = usePortalLang();
  const amount = useAmount();
  return useCallback((d) => {
    const parts = [];
    if (d.newPart) {
      const p = describePortion(d.newPart.mode, d.newPart.from, d.newPart.to);
      parts.push({ key: "new", Icon: BookOpenText, label: t("New Hifz"), badge: amount(d.newPart.mode, d.newPart.amount), main: [q(p.main)], sub: q(p.sub), changed: d.newPart.changed });
    }
    if (d.muraja.length) {
      const main = [], sub = [];
      for (const m of d.muraja) {
        if (m.kind === "yesterday") main.push(`${t("Yesterday's lesson")}: ${q(describePortion(m.mode, m.from, m.to).main)}`);
        else { const r = describeMuraja(m.from, m.to); main.push(m.fresh ? `${q(r.main)} (${t("just memorised")})` : q(r.main)); sub.push(q(r.sub)); }
      }
      parts.push({ key: "muraja", Icon: RotateCw, label: t("Muraja'ah"), main, sub: sub.join(" · "), changed: d.muraja.some((m) => m.changed) });
    }
    return parts;
  }, [t, q, amount]);
}

// ---------- the page ----------

// memorised: the Hifz tracker's memorised half-line ranges (none for a
// student without Hifz), for a Muraja'ah of everything memorised.
export default function MyHifzPlan({ repo, memorised: memorisedUnits }) {
  const { t, q, date, month: monthName } = usePortalLang();
  const today = maldivesToday();
  const [month, setMonth] = useState(maldivesMonth);
  const [plan, setPlan] = useState(undefined); // undefined while loading
  const [carried, setCarried] = useState(null);
  const [sheet, setSheet] = useState(null); // { kind: "target", index, start } | { kind: "muraja" } | { kind: "day", day }
  const [showEarlier, setShowEarlier] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    setPlan(undefined); setSheet(null); setCarried(null); setError(""); setShowEarlier(false);
    (async () => {
      try {
        const p = normalizePlan(await repo.load(month));
        if (!live) return;
        setPlan(p || null);
        if (!p) {
          const prev = shiftMonth(month, -1);
          const before = await repo.load(prev);
          if (live) setCarried(continuePlan(before, prev));
        }
      } catch {
        if (live) { setPlan(null); setError(t("Couldn't load your plan. Check your internet and try again.")); }
      }
    })();
    return () => { live = false; };
  }, [repo, month]); // eslint-disable-line react-hooks/exhaustive-deps

  const memorised = useMemo(() => unitsToPages(memorisedUnits), [memorisedUnits]);
  const days = useMemo(() => (plan ? planDays(plan, month, { memorised }) : []), [plan, month, memorised]);
  const stats = useMemo(() => planStats(days, today), [days, today]);
  const dayText = useDayText();
  const closeSheet = useCallback(() => setSheet(null), []);

  // Saves a change; shown at once, put back if it couldn't be saved.
  const change = async (next) => {
    const before = plan;
    setPlan(next);
    setError("");
    try { await repo.save(month, next); }
    catch { setPlan(before); setError(t("Couldn't save. Check your internet and try again.")); }
  };
  // Saves from a form: the form shows the error if it couldn't be saved.
  const saveNow = async (next) => { await repo.save(month, next); setPlan(next); setSheet(null); };

  const tick = (d, part) => {
    const was = plan.done?.[d.date] || {};
    const now = { ...was, [part]: !was[part] };
    const done = { ...(plan.done || {}) };
    if (now.new || now.muraja) done[d.date] = now; else delete done[d.date];
    change({ ...plan, done });
  };
  const saveTarget = async (index, target, restDays, startDate) => {
    const base = plan || { v: 2, startDate, restDays, targets: [], muraja: carried?.muraja || null, days: {}, done: {} };
    const targets = [...base.targets];
    const old = index != null ? targets[index] : null;
    if (index != null) targets[index] = target; else targets.push(target);
    targets.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
    // A target counted another way (ayahs ⇄ lines): its days' own new lessons no longer fit.
    const ownDays = { ...(base.days || {}) };
    if (old && unitOf(old.mode) !== unitOf(target.mode)) {
      for (const [d, own] of Object.entries(ownDays)) {
        if (d < old.start || own.newFrom == null) continue;
        const rest = { ...own };
        delete rest.newFrom; delete rest.newTo;
        if (Object.keys(rest).length) ownDays[d] = rest; else delete ownDays[d];
      }
    }
    await saveNow({ ...base, startDate: base.startDate && base.startDate < startDate ? base.startDate : startDate, restDays: [...restDays].sort(), targets, days: ownDays });
    // No Muraja'ah yet: choose it next, with its pages filled in.
    if (!base.muraja) setSheet({ kind: "muraja" });
  };
  const removeTarget = async (index) => {
    if (!(await confirmDialog({ title: t("Remove this target?"), message: t("Its days will be taken off your plan."), confirmLabel: t("Remove") }))) return;
    change({ ...plan, targets: plan.targets.filter((_, i) => i !== index) });
  };
  const saveDay = async (d, own) => {
    const ownDays = { ...(plan.days || {}) };
    if (own) ownDays[d.date] = own; else delete ownDays[d.date];
    setSheet(null);
    await change({ ...plan, days: ownDays });
  };
  const removePlan = async () => {
    if (!(await confirmDialog({ title: t("Delete this month's plan?"), message: t("Your plan and ticks for {month} will be removed.", { month: monthName(month) }), confirmLabel: t("Delete") }))) return;
    try { await repo.save(month, null); setPlan(null); setCarried(null); }
    catch { setError(t("Couldn't save. Check your internet and try again.")); }
  };

  const head = (
    <div className="mp-row" style={{ flexWrap: "wrap" }}>
      <h2 className="mp-title mp-grow"><CalendarDays size={22} aria-hidden="true" />{t("My Hifz Plan")}</h2>
      <div className="mp-month">
        <button type="button" className="mp-icon" onClick={() => setMonth((m) => shiftMonth(m, -1))} aria-label={t("Previous month")}><ChevronLeft className="mp-flip" size={18} aria-hidden="true" /></button>
        <strong aria-live="polite">{monthName(month)}</strong>
        <button type="button" className="mp-icon" onClick={() => setMonth((m) => shiftMonth(m, 1))} aria-label={t("Next month")}><ChevronRight className="mp-flip" size={18} aria-hidden="true" /></button>
      </div>
    </div>
  );
  const privateNote = <p className="mp-muted mp-private"><Lock size={13} aria-hidden="true" />{t("Your own plan. Only you can see it.")}</p>;
  // The unit a day's own new lesson is given in: ayahs, or lines for a page or line target.
  const activeUnit = (d) => { const m = [...(plan?.targets || [])].reverse().find((x) => (x.start || plan.startDate) <= d)?.mode; return m && unitOf(m); };
  const sheets = sheet && (
    sheet.kind === "target" ? <TargetForm plan={plan || carried} index={sheet.index} month={month} today={today} start={sheet.start} onSave={(tg, rd, sd) => saveTarget(sheet.index, tg, rd, sd)} onClose={closeSheet} />
    : sheet.kind === "muraja" ? <MurajaForm plan={plan} memorised={memorised} onSave={(m) => saveNow({ ...plan, muraja: m })} onClose={closeSheet} />
    : <DayForm plan={plan} day={sheet.day} mode={sheet.day.newPart?.mode || activeUnit(sheet.day.date)} onSave={(own) => saveDay(sheet.day, own)} onClose={closeSheet} />
  );

  if (plan === undefined) return <div className="mp"><style>{CSS}</style><section className="mp-card">{head}<p className="mp-muted" style={{ marginTop: 12 }}>{t("Loading…")}</p></section></div>;

  if (!plan) {
    const carriedTarget = carried?.targets?.[0];
    return (
      <div className="mp"><style>{CSS}</style>
        <section className="mp-card">
          {head}
          {privateNote}
          {error && <div className="mp-error" role="alert">{error}</div>}
          <div className="mp-empty">
            <span className="mp-empty-icon" aria-hidden="true"><Target size={30} /></span>
            <h3>{t("Set a short target")}</h3>
            <p>{t("Choose where to start, your target and the day to reach it. We'll tell you the least to memorise each day, and you tick it off as you go.")}</p>
            <button type="button" className="hz-btn hz-btn-primary" onClick={() => setSheet({ kind: "target", index: null, start: carriedTarget ? { mode: carriedTarget.mode, from: carriedTarget.from } : null })}><Plus size={18} aria-hidden="true" />{t("Set my target")}</button>
            {carriedTarget && <p className="mp-muted" style={{ marginTop: 12 }}>{t("It carries on from where last month's plan ends.")}</p>}
          </div>
        </section>
        {sheets}
      </div>
    );
  }

  const m = plan.muraja;
  const todayDay = days.find((d) => d.date === today);
  const shown = days.filter((d) => d.state !== "before");
  const earlier = shown.filter((d) => d.date < today);
  const earlierStudy = earlier.filter((d) => d.state === "study" && dayParts(d).length);
  const list = showEarlier ? shown : shown.filter((d) => d.date >= today);
  const hasTargets = plan.targets.length > 0;
  const partsOf = (d) => dayText(d).map(({ key, ...p }) => (
    <Part key={key} {...p} done={d.done[key]} disabled={d.date > today} onTick={() => tick(d, key)} />
  ));

  return (
    <div className="mp"><style>{CSS}</style>
      <section className="mp-card" aria-label={t("My Hifz Plan")}>
        {head}
        {privateNote}
        <div className="mp-stats">
          <span><Check size={16} aria-hidden="true" style={{ color: "#1E8A5A" }} />{t("{done} of {total} days done", { done: stats.finished, total: stats.studyDays })}</span>
          <span><Flame size={16} aria-hidden="true" style={{ color: "#E8962E" }} />{t(stats.streak === 1 ? "{n} day in a row" : "{n} days in a row", { n: stats.streak })}</span>
        </div>
        {error && <div className="mp-error" role="alert">{error}</div>}
      </section>

      {todayDay && todayDay.state !== "before" && (
        <section className="mp-card mp-today" aria-label={t("Today's targets")}>
          <h3>{t("Today's targets")} · {date(today, "wdm")}</h3>
          {todayDay.isRest ? <div className="mp-today-note"><Coffee size={20} aria-hidden="true" />{t("Rest day. Nothing planned today.")}</div>
            : dayText(todayDay).length ? <div className="mp-parts">{partsOf(todayDay)}</div>
            : <div className="mp-today-note"><Check size={20} aria-hidden="true" />{t("Nothing planned today.")}</div>}
          {dayFinished(todayDay) && <p className="mp-today-done">{t("All done for today. MashaAllah!")}</p>}
        </section>
      )}

      <h2 className="mp-kicker">{t("My targets")}</h2>
      {plan.targets.map((tg, i) => (
        <TargetCard key={`${tg.start}-${i}`} plan={plan} index={i} days={days} today={today}
          onEdit={() => setSheet({ kind: "target", index: i })} onDelete={() => removeTarget(i)} />
      ))}
      <button type="button" className="mp-add" onClick={() => setSheet({ kind: "target", index: null, start: hasTargets ? nextTargetStart(plan, days, today) : null })}>
        <Plus size={18} aria-hidden="true" />{hasTargets ? t("Add the next target") : t("Set my target")}
      </button>

      <h2 className="mp-kicker">{t("My Muraja'ah")}</h2>
      <section className="mp-card mp-mur" aria-label={t("My Muraja'ah")}>
        <span className="mp-mur-icon" aria-hidden="true"><RotateCw size={20} /></span>
        <div className="mp-grow">
          {m ? <>
            <strong>{murajaAmount(t, m.perDay)} {t("a day")}</strong>
            <span className="mp-muted">
              {m.source === "memorised"
                ? `${t("All I've memorised")}: ${pageRanges(memorised.length ? memorised : pagesOf(m.ranges)).map(([a, b]) => q(describePages(a, b))).join(" · ")}`
                : `${q(describeMuraja(m.fromPage, m.toPage).main)} · ${q(describeMuraja(m.fromPage, m.toPage).sub)}`}
              {m.withNew !== false ? ` · ${t("and each new Hifz page once it's done")}` : ""}
              {m.withYesterday ? ` · ${t("and yesterday's lesson")}` : ""}
            </span>
          </> : <><strong>{t("Not set yet")}</strong><span className="mp-muted">{t("Choose how much to revise each day.")}</span></>}
        </div>
        {m ? <button type="button" className="mp-icon" onClick={() => setSheet({ kind: "muraja" })} aria-label={t("Change Muraja'ah")}><PenLine size={16} aria-hidden="true" /></button>
          : <button type="button" className="hz-btn hz-btn-outline" onClick={() => setSheet({ kind: "muraja" })}><Plus size={16} aria-hidden="true" />{t("Add")}</button>}
      </section>

      <section className="mp-card" aria-label={t("Every day")}>
        <h2 className="mp-title" style={{ fontSize: 17 }}>{t("Every day")}</h2>
        {earlier.length > 0 && (
          <div className="mp-earlier">
            <span className="mp-grow">{t("Earlier this month: {done} of {total} days done", { done: earlierStudy.filter(dayFinished).length, total: earlierStudy.length })}</span>
            <button type="button" className="mp-link" onClick={() => setShowEarlier((v) => !v)} aria-expanded={showEarlier}>
              {showEarlier ? t("Hide") : t("Show")}<ChevronDown size={16} aria-hidden="true" style={{ transform: showEarlier ? "rotate(180deg)" : "none" }} />
            </button>
          </div>
        )}
        <div className="mp-days">
          {list.map((d) => {
            const edit = <button type="button" className="mp-icon mp-icon-plain" onClick={() => setSheet({ kind: "day", day: d })} aria-label={`${t("Change this day")}: ${date(d.date, "wdm")}`}><PenLine size={15} aria-hidden="true" /></button>;
            const dateBox = <span className="mp-date" aria-hidden="true"><small>{date(d.date, "wdm").split(/[ ،,]/)[0]}</small><b>{Number(d.date.slice(8))}</b></span>;
            if (d.isRest) return <div key={d.date} className="mp-day mp-day-rest">{dateBox}<Coffee size={16} aria-hidden="true" /><span className="mp-grow">{t("Rest day")}</span>{edit}</div>;
            const parts = dayParts(d);
            const finished = dayFinished(d);
            const missed = !finished && parts.length > 0 && d.date < today;
            return (
              <div key={d.date} role="group" aria-label={`${date(d.date, "wdm")}${finished ? ` · ${t("Done")}` : missed ? ` · ${t("Missed")}` : ""}`}
                className={`mp-day ${finished ? "mp-day-done" : ""} ${missed ? "mp-day-missed" : ""} ${d.date === today ? "mp-day-today" : ""}`}>
                {dateBox}
                {parts.length ? <div className="mp-parts">{partsOf(d)}</div> : <p className="mp-muted mp-grow" style={{ margin: "10px 0" }}>{hasTargets ? t("Nothing planned.") : t("Set a target to plan this day.")}</p>}
                {edit}
              </div>
            );
          })}
        </div>
      </section>

      <button type="button" className="mp-link mp-link-danger" style={{ alignSelf: "center" }} onClick={removePlan}><Trash2 size={15} aria-hidden="true" />{t("Delete this month's plan")}</button>
      {sheets}
    </div>
  );
}
