// My Hifz Plan: the student's own plan for one month (Student portal → My
// Hifz Plan). Only the student sees it; teachers don't.
//
// The student sets short targets ("from Al-Mulk 1 to Al-Qalam 52 by 20
// December"); the plan works out the least they must memorise each day to
// get there, and they pick their Muraja'ah. A plan (one JSON document a month):
// {
//   startDate: "2026-12-08",          first day of the plan (days before it are empty)
//   restDays: [5],                    weekdays with nothing planned (0 Sunday … 6 Saturday)
//   targets: [{ mode, from, to, start, by, perDay }]   one after another, by start
//     mode "ayah": from/to are ayah numbers 1–6236 (the whole Quran in order)
//     mode "line": from/to are Mushaf lines, (page - 1) * 15 + (line - 1)
//     mode "page": from/to are page numbers 1–604
//     start: the target's first day; by: the day to reach `to` (both in the month)
//     perDay: how many ayahs / lines / pages each day; both ends are included.
//     A target runs until it's reached or the next target starts.
//   muraja: { fromPage, toPage, perDay, withYesterday } | null
//     perDay pages a day, going round from fromPage to toPage and starting
//     again; withYesterday adds the last study day's new lesson.
//   days: { "2026-12-10": { rest, newFrom, newTo, murFrom, murTo } }
//     one day changed by hand: a rest day, or its own new lesson or
//     Muraja'ah. The days after a changed new lesson carry on from its end.
//   done: { "2026-12-10": { new: true, muraja: true } }   ticked by the student
// }
// Plans saved before targets existed have newHifz: { mode, perDay, from, to }
// instead; they're read as one target with no date (normalizePlan).

import { pageToUnit, describeRange, SURAHS, LINES_PER_PAGE, UNITS_PER_LINE, TOTAL_PAGES } from "./quran.js";
import { TOTAL_AYAHS, ayahRef, SURAH_FIRST_AYAH, SURAH_AYAH_COUNTS } from "./ayahs.js";
import { ayahPortion, describeAyahs, ayahAtLine, ayahName } from "./tasks.js";

export const PLAN_MODES = ["ayah", "line", "page"];
export const TOTAL_LINES = TOTAL_PAGES * LINES_PER_PAGE;
const LIMIT = { ayah: TOTAL_AYAHS, line: TOTAL_LINES - 1, page: TOTAL_PAGES };
const FIRST = { ayah: 1, line: 0, page: 1 };
export const MAX_PER_DAY = { ayah: 300, line: 300, page: 40 };
// Muraja'ah amounts to pick from, in pages (20 pages = 1 Juz).
export const MURAJA_AMOUNTS = [1, 2, 3, 4, 5, 10, 20];

export const lineOf = (page, line) => (page - 1) * LINES_PER_PAGE + (line - 1);
export const pageLineOf = (n) => ({ page: Math.floor(n / LINES_PER_PAGE) + 1, line: (n % LINES_PER_PAGE) + 1 });
export const weekday = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// "2026-12" → every date in that month.
export function monthDays(month) {
  const [y, m] = month.split("-").map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}
export const lastDayOf = (month) => monthDays(month).pop();
export function shiftMonth(month, by) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
// The Saturday a date's week starts on (the portal's weeks run Saturday to Friday).
const weekOf = (date) => {
  const back = (weekday(date) + 1) % 7;
  return new Date(Date.parse(`${date}T00:00:00Z`) - back * 86400000).toISOString().slice(0, 10);
};

// ---------- words ----------

// A portion of the new lesson, [a, b] in its mode, in half-line units.
export function portionUnits(mode, a, b) {
  if (mode === "ayah") { const p = ayahPortion(a, b); return { start: p.start, end: p.end, startAyah: p.startAyah, endAyah: p.endAyah }; }
  if (mode === "line") return { start: a * UNITS_PER_LINE, end: (b + 1) * UNITS_PER_LINE };
  return { start: pageToUnit(a), end: pageToUnit(b + 1) };
}

// Where a portion is, in words: { main, sub }. By ayah the ayahs come first
// ("Al-Mulk 1 – 5", "p. 562, lines 2–7"); by line or page the place on the
// Mushaf does, with its surah and ayahs under it.
export function describePortion(mode, a, b) {
  const p = portionUnits(mode, a, b);
  const place = describeRange([p.start, p.end]);
  const ayahs = describeAyahs(p);
  return mode === "ayah" ? { main: ayahs, sub: place } : { main: place, sub: ayahs };
}

// One position in words, with the other way of saying it under it:
// ayah → { "Al-Mulk 1", "p. 562" }; page → { "p. 562", "Al-Mulk 1" }.
// `edge` "start" names the first ayah on a page or line, "end" the last.
export function describePosition(mode, n, edge = "start") {
  if (mode === "ayah") {
    const r = ayahRef(n);
    const u = portionUnits("ayah", n, n);
    const page = Math.floor((edge === "end" ? u.end - 1 : u.start) / (LINES_PER_PAGE * UNITS_PER_LINE)) + 1;
    return { main: `${SURAHS[r.surah - 1].name} ${r.ayah}`, sub: `p. ${page}` };
  }
  if (mode === "line") {
    const { page, line } = pageLineOf(n);
    return { main: `p. ${page}, line ${line}`, sub: ayahName(ayahAtLine(n * UNITS_PER_LINE, edge)) };
  }
  const u = edge === "end" ? pageToUnit(n + 1) - 1 : pageToUnit(n);
  return { main: `p. ${n}`, sub: ayahName(ayahAtLine(u, edge)) };
}

// The same place counted another way: page 562 → its first line, or Al-Mulk 1.
// `edge` "start" takes the first ayah / line / page it covers, "end" the last.
export function convertPosition(mode, n, toMode, edge = "start") {
  if (mode === toMode) return n;
  const p = portionUnits(mode, n, n);
  const u = edge === "end" ? p.end - 1 : p.start;
  if (toMode === "page") return Math.floor(u / (LINES_PER_PAGE * UNITS_PER_LINE)) + 1;
  if (toMode === "line") return Math.floor(u / UNITS_PER_LINE);
  const r = ayahAtLine(u, edge);
  return ayahNumberOf(r.surah, r.ayah);
}

// A target in words: { main: "Al-Mulk 1 → Al-Qalam 52", sub: "p. 562 → p. 566" }.
export function describeTarget(t) {
  const a = describePosition(t.mode, t.from, "start");
  const b = describePosition(t.mode, t.to, "end");
  return { main: `${a.main} → ${b.main}`, sub: `${a.sub} → ${b.sub}` };
}
// Muraja'ah pages: { main: "p. 582 – 583", sub: "An-Naba 1 – 30" }.
export const describePages = (a, b) => describeRange([pageToUnit(a), pageToUnit(b + 1)]);
export const describeMuraja = (a, b) => ({ main: describePages(a, b), sub: describeAyahs([pageToUnit(a), pageToUnit(b + 1)]) });

// "ayah" / "ayahs" / "line" … (the English; the screen translates the word).
export function amountWord(mode, n) {
  const word = { ayah: ["ayah", "ayahs"], line: ["line", "lines"], page: ["page", "pages"] }[mode];
  return n === 1 ? word[0] : word[1];
}

// ---------- checks ----------

// Is a target set up properly? An error message, or "".
export function checkTarget(t) {
  if (!t) return "";
  if (!PLAN_MODES.includes(t.mode)) return "Choose ayah, line or page.";
  if (!Number.isInteger(t.from) || !Number.isInteger(t.to) || t.from < FIRST[t.mode] || t.to > LIMIT[t.mode]) return "Choose where to start and your target.";
  if (t.to < t.from) return "The target must come after the start.";
  if (!Number.isInteger(t.perDay) || t.perDay < 1 || t.perDay > MAX_PER_DAY[t.mode]) return "Choose how much to memorise each day.";
  if (t.by && t.start && t.by < t.start) return "Choose a finish day after the start day.";
  return "";
}
export function checkMuraja(m) {
  if (!m) return "";
  if (!Number.isInteger(m.fromPage) || !Number.isInteger(m.toPage) || m.fromPage < 1 || m.toPage > TOTAL_PAGES || m.toPage < m.fromPage) return "Choose the pages to revise.";
  if (!Number.isInteger(m.perDay) || m.perDay < 1 || m.perDay > 40) return "Choose how many pages to revise each day.";
  return "";
}

// ---------- the days ----------

// A plan in today's shape (see the top of this file).
export function normalizePlan(plan) {
  if (!plan) return plan;
  if (plan.targets) return plan;
  const { newHifz, ...rest } = plan;
  return { ...rest, targets: newHifz ? [{ ...newHifz, start: plan.startDate, by: null }] : [] };
}

const isRestDay = (plan, date) => plan.days?.[date]?.rest ?? (plan.restDays || []).includes(weekday(date));

// The study days (not rest days, not before the plan) from `from` to `to`, both included.
export function studyDates(plan, from, to) {
  const out = [];
  for (let d = from; d <= to; d = new Date(Date.parse(`${d}T00:00:00Z`) + 86400000).toISOString().slice(0, 10)) {
    if (plan.startDate && d < plan.startDate) continue;
    if (!isRestDay(plan, d)) out.push(d);
  }
  return out;
}

// The least to memorise each day to cover a target between its start and
// finish days: e.g. 82 ayahs over 16 study days → 6.
export function minPerDay(plan, t) {
  const total = t.to - t.from + 1;
  const days = studyDates(plan, t.start, t.by).length;
  return days ? Math.ceil(total / days) : total;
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

// Each day of the month: { date, state, isRest, newPart, muraja, done, own }.
//   state: "before" (before the plan starts), "rest", "study"
//   newPart: { target, mode, from, to, amount, changed } or null
//   muraja: [{ kind: "pages", from, to } | { kind: "yesterday", from, to, mode }]
export function planDays(rawPlan, month) {
  const plan = normalizePlan(rawPlan);
  const dates = monthDays(month);
  if (!plan) return dates.map((date) => ({ date, state: "before", isRest: false, newPart: null, muraja: [], done: {}, own: {} }));
  const targets = (plan.targets || []).map((t, i) => ({ ...t, i, start: t.start || plan.startDate })).filter((t) => !checkTarget(t));
  const m = plan.muraja && !checkMuraja(plan.muraja) ? plan.muraja : null;
  const cursor = targets.map((t) => t.from);
  let studyIndex = 0;
  let lastNew = null;
  return dates.map((date) => {
    const own = plan.days?.[date] || {};
    const done = plan.done?.[date] || {};
    if (!plan.startDate || date < plan.startDate) return { date, state: "before", isRest: false, newPart: null, muraja: [], done, own };
    if (isRestDay(plan, date)) return { date, state: "rest", isRest: true, newPart: null, muraja: [], done, own };

    // The target running today: the last one that has started.
    const t = [...targets].reverse().find((x) => x.start <= date);
    let newPart = null;
    if (t) {
      if (Number.isInteger(own.newFrom) && Number.isInteger(own.newTo)) {
        newPart = { from: own.newFrom, to: own.newTo, changed: true };
        cursor[targets.indexOf(t)] = own.newTo + 1;
      } else if (cursor[targets.indexOf(t)] <= t.to) {
        const from = cursor[targets.indexOf(t)];
        newPart = { from, to: Math.min(t.to, from + t.perDay - 1) };
        cursor[targets.indexOf(t)] = newPart.to + 1;
      }
      if (newPart) Object.assign(newPart, { target: t.i, mode: t.mode, amount: newPart.to - newPart.from + 1 });
    }

    const muraja = [];
    if (m?.withYesterday && lastNew) muraja.push({ kind: "yesterday", mode: lastNew.mode, from: lastNew.from, to: lastNew.to });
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

// ---------- the mini tracker ----------

// How a target is going, from the ticked days:
// {
//   total, done, percent           amount in the target, ticked so far
//   reached                        every bit of it ticked
//   plannedEnd, finishDay          where the plan gets to this month, and the day it reaches the target (or null)
//   left, daysLeft, needNow        still to memorise, study days left until `by`, least a day from now on
//   status                         "reached" | "on-track" | "behind" | "late" | "open" (no finish day)
//   checkpoints: [{ date, upTo, ticked, finish }]   the last study day of each week: where you'll be by then
// }
export function targetProgress(rawPlan, days, i, today) {
  const plan = normalizePlan(rawPlan);
  const t = plan.targets[i];
  const mine = days.filter((d) => d.newPart?.target === i);
  const total = t.to - t.from + 1;
  const inTarget = (p) => Math.max(0, Math.min(p.to, t.to) - Math.max(p.from, t.from) + 1);
  const done = Math.min(total, mine.filter((d) => d.done.new).reduce((n, d) => n + inTarget(d.newPart), 0));
  const last = mine[mine.length - 1];
  const plannedEnd = last ? last.newPart.to : null;
  const finishDay = mine.find((d) => d.newPart.to >= t.to)?.date || null;
  const left = total - done;
  const todayDone = !!plan.done?.[today]?.new && mine.some((d) => d.date === today);
  const daysLeft = t.by ? studyDates(plan, today, t.by).filter((d) => !(d === today && todayDone)).length : null;
  const needNow = left === 0 ? 0 : daysLeft ? Math.ceil(left / daysLeft) : t.by ? left : null;
  const status = left === 0 ? "reached" : !t.by ? "open" : today > t.by ? "late" : needNow > t.perDay ? "behind" : "on-track";

  // Checkpoints: by the end of each week (its last planned day), and the finish.
  const byWeek = new Map();
  for (const d of mine) byWeek.set(weekOf(d.date), d);
  let planned = 0;
  let ticked = true;
  const checkpoints = [];
  for (const d of mine) {
    planned += 1;
    ticked = ticked && !!d.done.new;
    if (byWeek.get(weekOf(d.date)) === d || d.date === finishDay) {
      checkpoints.push({ date: d.date, upTo: Math.min(d.newPart.to, t.to), ticked, finish: d.newPart.to >= t.to, days: planned });
    }
  }
  return { total, done, percent: Math.round((done / total) * 100), reached: left === 0, plannedEnd, finishDay, left, daysLeft, needNow, status, checkpoints };
}

// Where the next target starts: just after where the last target's days get
// to this month, on the day after it's planned to finish (null when it doesn't
// finish this month).
export function nextTargetStart(rawPlan, days, today) {
  const plan = normalizePlan(rawPlan);
  const last = plan.targets.length - 1;
  if (last < 0) return null;
  const t = plan.targets[last];
  const p = targetProgress(plan, days, last, today);
  const start = p.finishDay ? new Date(Date.parse(`${p.finishDay}T00:00:00Z`) + 86400000).toISOString().slice(0, 10) : null;
  return { mode: t.mode, from: Math.min(LIMIT[t.mode], (p.plannedEnd ?? t.from - 1) + 1), start };
}

// A new plan for the month after `prev`: the same rest days and Muraja'ah,
// and a target that carries on from where `prev`'s last target got to.
export function continuePlan(rawPrev, prevMonth) {
  if (!rawPrev) return null;
  const prev = normalizePlan(rawPrev);
  const month = shiftMonth(prevMonth, 1);
  const next = {
    startDate: `${month}-01`,
    restDays: [...(prev.restDays || [])],
    targets: [],
    muraja: prev.muraja ? { ...prev.muraja } : null,
    days: {}, done: {},
  };
  const i = prev.targets.length - 1;
  if (i >= 0) {
    const t = prev.targets[i];
    const p = targetProgress(prev, planDays(prev, prevMonth), i, lastDayOf(prevMonth));
    const from = (p.plannedEnd ?? t.from - 1) + 1;
    if (from <= t.to) {
      const carried = { mode: t.mode, from, to: t.to, start: next.startDate, by: lastDayOf(month), perDay: t.perDay };
      carried.perDay = Math.max(1, Math.min(MAX_PER_DAY[t.mode], minPerDay(next, carried)));
      next.targets.push(carried);
    }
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
