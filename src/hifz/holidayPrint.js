// A holiday plan on paper: one row per day with the Hifz and Muraja'ah
// lessons and a box to tick, opened in a new window and sent to the printer.
// Used by the student (Holiday Plan) and the teacher (Holiday plan).

import { buildLessons, datesBetween, weekdayOf, describeLesson, surahNote, describeLines, fmtDay, fmtRange } from "./holidayPlan.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function holidaySheetHtml({ studentName, studentCode, teacherName, row }) {
  const plan = row.plan || {};
  const { lessons } = buildLessons(plan, row.start_date, row.end_date);
  const rest = new Set(plan.restDays || []);
  const cell = (l) => (l
    ? `<div class="what">${esc(describeLesson(l))}</div><div class="sub">${esc(surahNote(l))} · ${esc(describeLines(l.lines))}</div>`
    : `<div class="sub">—</div>`);
  const rows = datesBetween(row.start_date, row.end_date).map((d) => {
    if (rest.has(weekdayOf(d))) return `<tr class="rest"><td class="day">${esc(fmtDay(d))}</td><td colspan="4">Rest day</td></tr>`;
    const h = lessons.hifz.find((l) => l.date === d);
    const m = lessons.muraja.find((l) => l.date === d);
    return `<tr><td class="day">${esc(fmtDay(d))}</td>
      <td>${plan.hifz ? cell(h) : ""}</td><td class="box">${h ? "☐" : ""}</td>
      <td>${plan.muraja ? cell(m) : ""}</td><td class="box">${m ? "☐" : ""}</td></tr>`;
  }).join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(row.title)} – ${esc(studentName)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  body { font-family: Inter, -apple-system, "Segoe UI", Arial, sans-serif; color: #123B67; margin: 0; }
  header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #176FD1; padding-bottom: 10px; margin-bottom: 12px; }
  h1 { margin: 0; font-size: 22px; }
  .meta { font-size: 13px; color: #567493; margin-top: 4px; }
  .right { text-align: right; font-size: 13px; }
  .right b { font-size: 15px; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  th { text-align: left; background: #EEF6FA; padding: 7px 8px; border: 1px solid #C7DDF4; }
  td { padding: 6px 8px; border: 1px solid #C7DDF4; vertical-align: top; }
  td.day { white-space: nowrap; font-weight: 700; width: 92px; }
  td.box { width: 28px; text-align: center; font-size: 18px; }
  .what { font-weight: 700; }
  .sub { color: #567493; font-size: 11px; }
  tr.rest td { background: #F7FAFC; color: #8AA2B8; font-style: italic; }
  tr { break-inside: avoid; }
  .note { margin-top: 12px; font-size: 11.5px; color: #567493; }
  .sign { display: flex; gap: 40px; margin-top: 28px; font-size: 12px; }
  .sign div { flex: 1; border-top: 1px solid #8AA2B8; padding-top: 4px; }
</style></head><body>
<header>
  <div><h1>${esc(row.title)}</h1><div class="meta">${esc(fmtRange(row.start_date, row.end_date))}${teacherName ? ` · Teacher: ${esc(teacherName)}` : ""}</div></div>
  <div class="right"><b>${esc(studentName)}</b>${studentCode ? `<br>${esc(studentCode)}` : ""}</div>
</header>
<table>
  <thead><tr><th>Day</th><th>Hifz</th><th>✓</th><th>Muraja'ah</th><th>✓</th></tr></thead>
  <tbody>${rows}</tbody>
</table>
<p class="note">Tick each lesson when it's done. If you miss a day, do that lesson the next day as well.</p>
<div class="sign"><div>Parent's signature</div><div>Teacher's signature</div></div>
<script>window.onload = () => { window.focus(); window.print(); };</script>
</body></html>`;
}

export function printHolidaySheet(args) {
  const w = window.open("", "_blank");
  if (!w) return false;
  w.document.open();
  w.document.write(holidaySheetHtml(args));
  w.document.close();
  return true;
}
