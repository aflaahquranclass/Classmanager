// My Hifz Plan: the student's own plan for one month (Student portal → My
// Hifz Plan). Only the student sees it; teachers don't.
//
// A plan (saved as one JSON document per month):
// {
//   startDate: "2026-12-08",          first day of the plan (days before it are empty)
//   restDays: [5],                    weekdays with nothing planned (0 Sunday … 6 Saturday)
//   newHifz: { mode, perDay, from, to } | null
//     mode "ayah": from/to are ayah numbers 1–6236 (the whole Quran in order)
//     mode "line": from/to are Mushaf lines, (page - 1) * 15 + (line - 1)
//     mode "page": from/to are page numbers 1–604
//     perDay: how many ayahs / lines / pages each day; both ends are included.
//   muraja: { fromPage, toPage, perDay, withYesterday } | null
//     perDay pages a day, going round from fromPage to toPage and starting
//     again; withYesterday adds the last study day's new lesson.
//   days: { "2026-12-10": { rest, newFrom, newTo, murFrom, murTo } }
//     one day changed by hand: a rest day, or its own new lesson or
//     Muraja'ah. The days after a changed new lesson carry on from its end.
//   done: { "2026-12-10": { new: true, muraja: true } }   ticked by the student
// }

import { pageToUnit, describeRange, describeUnit, SURAHS, LINES_PER_PAGE, UNITS_PER_LINE, TOTAL_PAGES } from "./quran.js";
import { TOTAL_AYAHS, ayahRef, SURAH_FIRST_AYAH, SURAH_AYAH_COUNTS } from "./ayahs.js";
import { ayahPortion, describeAyahs } from "./tasks.js";

export const PLAN_MODES = ["ayah", "line", "page"];
export const TOTAL_LINES = TOTAL_PAGES * LINES_PER_PAGE;
const LIMIT = { ayah: TOTAL_AYAHS, line: TOTAL_LINES - 1, page: TOTAL_PAGES };
const FIRST = { ayah: 1, line: 0, page: 1 };
export const MAX_PER_DAY = { ayah: 100, line: 150, page: 20 };

export const lineOf = (page, line) => (page - 1) * LINES_PER_PAGE + (line - 1);
export const pageLineOf = (n) => ({ page: Math.floor(n / LINES_PER_PAGE) + 1, line: (n % LINES_PER_PAGE) + 1 });
export const weekday = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();

// "2026-12" → every date in that month.
export function monthDays(month) {
  const [y, m] = month.split("-").map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}
export function shiftMonth(month, by) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// A portion of the new lesson, [a, b] in its mode, in half-line units.
export function portionUnits(mode, a, b) {
  if (mode === "ayah") { const p = ayahPortion(a, b); return { start: p.start, end: p.end, startAyah: p.startAyah, endAyah: p.endAyah }; }
  if (mode === "line") return { start: a * UNITS_PER_LINE, end: (b + 1) * UNITS_PER_LINE };
  return { start: pageToUnit(a), end: pageToUnit(b + 1) };
}

// Where a portion is, in words: { main, sub }. By ayah the ayahs come first
// ("Al-Mulk 1 – 5", "p. 562, lines 2–7"); by line or page the place on the
// Mushaf does, with the ayahs it holds under it.
export function describePortion(mode, a, b) {
  const p = portionUnits(mode, a, b);
  const place = describeRange([p.start, p.end]);
  const ayahs = describeAyahs(p);
  return mode === "ayah" ? { main: ayahs, sub: place } : { main: place, sub: ayahs };
}
// One position in words: "Al-Mulk 1", "p. 562, line 3", "p. 562".
export function describePosition(mode, n) {
  if (mode === "ayah") { const r = ayahRef(n); return `${SURAHS[r.surah - 1].name} ${r.ayah}`; }
  return mode === "line" ? describeUnit(n * UNITS_PER_LINE) : `p. ${n}`;
}
export const describePages = (a, b) => describeRange([pageToUnit(a), pageToUnit(b + 1)]);

// "5 ayahs" / "7 lines" / "1 page" (the English; the screen translates the word).
export function amountWord(mode, n) {
  const word = { ayah: ["ayah", "ayahs"], line: ["line", "lines"], page: ["page", "pages"] }[mode];
  return n === 1 ? word[0] : word[1];
}

// Is the plan's new lesson set up properly? An error message, or "".
export function checkNewHifz(h) {
  if (!h) return "";
  if (!PLAN_MODES.includes(h.mode)) return "Choose ayah, line or page.";
  if (!Number.isInteger(h.perDay) || h.perDay < 1 || h.perDay > MAX_PER_DAY[h.mode]) return "Choose how much to memorise each day.";
  if (!Number.isInteger(h.from) || !Number.isInteger(h.to) || h.from < FIRST[h.mode] || h.to > LIMIT[h.mode]) return "Choose where to start and where to finish.";
  if (h.to < h.from) return "The finish must come after the start.";
  return "";
}
export function checkMuraja(m) {
  if (!m) return "";
  if (!Number.isInteger(m.fromPage) || !Number.isInteger(m.toPage) || m.fromPage < 1 || m.toPage > TOTAL_PAGES || m.toPage < m.fromPage) return "Choose the pages to revise.";
  if (!Number.isInteger(m.perDay) || m.perDay < 1 || m.perDay > 40) return "Choose how many pages to revise each day.";
  return "";
}

// Days of the Muraja'ah going round [fromPage, toPage]: the k-th study day's
// pages, as one or two page ranges (two when it comes back to the start).
export function murajaPages(m, k) {
  const len = m.toPage - m.fromPage + 1;
  const per = Math.min(m.perDay, len);
  const first = m.fromPage + ((k * per) % len);
  const last = first + per - 1;
  if (last <= m.toPage) return [[first, last]];
  return [[first, m.toPage], [m.fromPage, m.fromPage + (last - m.toPage) - 1]];
}

// Each day of the month: { date, state, isRest, newPart, muraja, done, ... }.
//   state: "before" (before the plan starts), "rest", "study"
//   newPart: { from, to, amount } in the plan's mode, or null (none, or the target is reached)
//   muraja: [{ kind: "pages", from, to } | { kind: "yesterday", from, to, mode }]
export function planDays(plan, month) {
  const dates = monthDays(month);
  if (!plan) return dates.map((date) => ({ date, state: "before", isRest: false, newPart: null, muraja: [], done: {} }));
  const h = plan.newHifz && !checkNewHifz(plan.newHifz) ? plan.newHifz : null;
  const m = plan.muraja && !checkMuraja(plan.muraja) ? plan.muraja : null;
  const rest = new Set(plan.restDays || []);
  let cursor = h ? h.from : null;
  let studyIndex = 0;
  let lastNew = null;
  return dates.map((date) => {
    const own = plan.days?.[date] || {};
    const done = plan.done?.[date] || {};
    if (!plan.startDate || date < plan.startDate) return { date, state: "before", isRest: false, newPart: null, muraja: [], done, own };
    const isRest = own.rest ?? rest.has(weekday(date));
    if (isRest) return { date, state: "rest", isRest: true, newPart: null, muraja: [], done, own };

    let newPart = null;
    if (h) {
      if (Number.isInteger(own.newFrom) && Number.isInteger(own.newTo)) {
        newPart = { from: own.newFrom, to: own.newTo, changed: true };
        cursor = own.newTo + 1;
      } else if (cursor <= h.to) {
        newPart = { from: cursor, to: Math.min(h.to, cursor + h.perDay - 1) };
        cursor = newPart.to + 1;
      }
      if (newPart) newPart.amount = newPart.to - newPart.from + 1;
    }

    const muraja = [];
    if (m?.withYesterday && lastNew) muraja.push({ kind: "yesterday", mode: h?.mode, from: lastNew.from, to: lastNew.to });
    if (Number.isInteger(own.murFrom) && Number.isInteger(own.murTo)) muraja.push({ kind: "pages", from: own.murFrom, to: own.murTo, changed: true });
    else if (m) for (const [from, to] of murajaPages(m, studyIndex)) muraja.push({ kind: "pages", from, to });

    studyIndex += 1;
    if (newPart) lastNew = newPart;
    return { date, state: "study", isRest: false, newPart, muraja, done, own };
  });
}

// A day is finished when every part of it is ticked.
export const dayParts = (d) => [...(d.newPart ? ["new"] : []), ...(d.muraja.length ? ["muraja"] : [])];
export const dayFinished = (d) => d.state === "study" && dayParts(d).length > 0 && dayParts(d).every((p) => d.done[p]);

// How the month is going, up to and including `today`.
export function planStats(days, today) {
  const study = days.filter((d) => d.state === "study" && dayParts(d).length);
  const sofar = study.filter((d) => d.date <= today);
  const finished = study.filter(dayFinished);
  const missed = sofar.filter((d) => d.date < today && !dayFinished(d));
  // Current run of finished days, counting back from today (today not done yet doesn't break it).
  let streak = 0;
  for (let i = sofar.length - 1; i >= 0; i--) {
    if (dayFinished(sofar[i])) streak += 1;
    else if (sofar[i].date === today) continue;
    else break;
  }
  return { studyDays: study.length, finished: finished.length, missed: missed.length, streak };
}

// Where the new lesson ends this month, and whether it reaches the finish.
export function newHifzOutlook(plan, days) {
  const h = plan?.newHifz;
  if (!h || checkNewHifz(h)) return null;
  const parts = days.filter((d) => d.newPart).map((d) => d.newPart);
  const last = parts[parts.length - 1];
  const reached = !!last && last.to >= h.to;
  const finishDay = reached ? days.find((d) => d.newPart && d.newPart.to >= h.to)?.date : null;
  const left = last ? Math.max(0, h.to - last.to) : h.to - h.from + 1;
  return { days: parts.length, reached, finishDay, left, lastTo: last?.to ?? null };
}

// A new plan for the month after `prev`: the same settings, carrying on from
// where `prev`'s new lesson ended this month.
export function continuePlan(prev, prevMonth) {
  if (!prev) return null;
  const days = planDays(prev, prevMonth);
  const out = newHifzOutlook(prev, days);
  const next = {
    startDate: `${shiftMonth(prevMonth, 1)}-01`,
    restDays: [...(prev.restDays || [])],
    newHifz: prev.newHifz ? { ...prev.newHifz } : null,
    muraja: prev.muraja ? { ...prev.muraja } : null,
    days: {}, done: {},
  };
  if (next.newHifz && out?.lastTo != null) {
    if (out.reached) next.newHifz = null;
    else next.newHifz.from = out.lastTo + 1;
  }
  return next;
}

// Ayah number (1–6236) of a surah and ayah, and the surah and ayah of one.
export const ayahNumberOf = (surah, ayah) => SURAH_FIRST_AYAH[surah - 1] + clamp(ayah, 1, SURAH_AYAH_COUNTS[surah - 1]) - 1;
export { ayahRef };

// The day a new plan for `month` starts on: today in this month, else the 1st.
export function defaultStart(month, today) {
  return today.slice(0, 7) === month ? today : `${month}-01`;
}
