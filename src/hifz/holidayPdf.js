// A holiday plan as an A4 PDF to download and print: one row per day with the
// Hifz and Muraja'ah lessons and a box to tick. Used by the student (Holiday
// Plan) and the teacher (Holiday plan). Drawn on a canvas and saved with the
// exam reports' PDF maker, so it needs no pop-up or print window (the site's
// Content-Security-Policy stops scripts in those).

import { canvasToPagedPdf } from "../exams/examReport.js";
import { buildLessons, datesBetween, weekdayOf, describeLesson, surahNote, describeLines, fmtDay, fmtRange } from "./holidayPlan.js";

const W = 760; // width in canvas units
const PAD = 12; // the PDF page adds its own margin
const INNER = W - PAD * 2;
const MAX_PIXELS = 16_000_000; // iPhones can't draw a bigger canvas
const NAVY = "#123B67";
const MUTED = "#567493";
const LINE = "#C7DDF4";
const FONT = "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif";
const CELL_PAD = 9;
const HEAD_ROW = 30;

// Day · Hifz · ✓ · Muraja'ah · ✓
const COLS = [104, 278, 38, 278, 38];
const XS = COLS.map((_, i) => PAD + COLS.slice(0, i).reduce((a, b) => a + b, 0));

// Lines no wider than `max` for the current font.
function wrap(ctx, text, max) {
  const lines = [];
  let line = "";
  for (const word of String(text ?? "").split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > max) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

// Draws the sheet; a first pass with draw = false only measures the height.
function paint(ctx, { studentName, studentCode, teacherName, row }, draw) {
  const plan = row.plan || {};
  const { lessons } = buildLessons(plan, row.start_date, row.end_date);
  const byDate = (list) => new Map(list.map((l) => [l.date, l]));
  const hifz = byDate(lessons.hifz);
  const muraja = byDate(lessons.muraja);
  const rest = new Set(plan.restDays || []);
  const breaks = [];

  const font = (size, weight = 400) => { ctx.font = `${weight} ${size}px ${FONT}`; };
  const text = (str, x, y, { size = 13, weight = 400, color = NAVY, align = "left" } = {}) => {
    if (!draw) return;
    font(size, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(str, x, y);
  };
  const rect = (x, y, w, h, { fill, stroke = LINE } = {}) => {
    if (!draw) return;
    if (fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w, h); }
  };

  // ---- heading: the holiday on the left, the student on the right ----
  font(22, 700);
  const titleLines = wrap(ctx, row.title, INNER * 0.56);
  font(15, 700);
  const nameLines = wrap(ctx, studentName, INNER * 0.4);
  titleLines.forEach((l, i) => text(l, PAD, 28 + i * 27, { size: 22, weight: 700 }));
  nameLines.forEach((l, i) => text(l, W - PAD, 28 + i * 20, { size: 15, weight: 700, align: "right" }));
  const leftEnd = 28 + (titleLines.length - 1) * 27 + 22;
  const rightEnd = 28 + (nameLines.length - 1) * 20 + 22;
  text(`${fmtRange(row.start_date, row.end_date)}${teacherName ? ` · Teacher: ${teacherName}` : ""}`, PAD, leftEnd, { size: 13, color: MUTED });
  if (studentCode) text(studentCode, W - PAD, rightEnd, { size: 13, color: MUTED, align: "right" });
  let y = Math.max(leftEnd, rightEnd) + 14;
  if (draw) { ctx.fillStyle = "#176FD1"; ctx.fillRect(PAD, y, INNER, 3); }
  y += 17;

  // ---- the table ----
  ["Day", "Hifz", "✓", "Muraja'ah", "✓"].forEach((h, i) => {
    rect(XS[i], y, COLS[i], HEAD_ROW, { fill: "#EEF6FA" });
    const box = h === "✓";
    text(h, box ? XS[i] + COLS[i] / 2 : XS[i] + CELL_PAD, y + 20, { size: 13, weight: 700, align: box ? "center" : "left" });
  });
  y += HEAD_ROW;

  const cellLines = (l, w) => {
    if (!l) return null;
    font(13, 700);
    const what = wrap(ctx, describeLesson(l), w - CELL_PAD * 2);
    font(11.5);
    return { what, sub: wrap(ctx, `${surahNote(l)} · ${describeLines(l.lines)}`, w - CELL_PAD * 2) };
  };
  const cellHeight = (c) => (c ? c.what.length * 17 + c.sub.length * 15 + 13 : 0);

  for (const d of datesBetween(row.start_date, row.end_date)) {
    if (rest.has(weekdayOf(d))) {
      rect(XS[0], y, COLS[0], 28, { fill: "#F7FAFC" });
      rect(XS[1], y, INNER - COLS[0], 28, { fill: "#F7FAFC" });
      text(fmtDay(d), XS[0] + CELL_PAD, y + 19, { size: 13, weight: 700, color: "#8AA2B8" });
      text("Rest day", XS[1] + CELL_PAD, y + 19, { size: 12.5, color: "#8AA2B8" });
      y += 28;
    } else {
      const cells = [[hifz.get(d), 1], [muraja.get(d), 3]].map(([l, i]) => [cellLines(l, COLS[i]), i]);
      const h = Math.max(34, ...cells.map(([c]) => cellHeight(c)));
      COLS.forEach((w, i) => rect(XS[i], y, w, h));
      text(fmtDay(d), XS[0] + CELL_PAD, y + 21, { size: 13, weight: 700 });
      for (const [c, i] of cells) {
        if (!c) continue;
        c.what.forEach((l, k) => text(l, XS[i] + CELL_PAD, y + 20 + k * 17, { size: 13, weight: 700 }));
        c.sub.forEach((l, k) => text(l, XS[i] + CELL_PAD, y + 19 + c.what.length * 17 + k * 15, { size: 11.5, color: MUTED }));
        rect(XS[i + 1] + COLS[i + 1] / 2 - 8, y + h / 2 - 8, 16, 16, { stroke: NAVY });
      }
      y += h;
    }
    breaks.push(y + 1); // a new page may start after any day
  }

  // ---- note and signatures (kept together on one page) ----
  y += 26;
  text("Tick each lesson when it's done. If you miss a day, do that lesson the next day as well.", PAD, y, { size: 12, color: MUTED });
  y += 56;
  const half = (INNER - 40) / 2;
  ["Parent's signature", "Teacher's signature"].forEach((label, i) => {
    const x = PAD + i * (half + 40);
    if (draw) { ctx.fillStyle = "#8AA2B8"; ctx.fillRect(x, y, half, 1); }
    text(label, x, y + 17, { size: 12 });
  });
  y += 28;
  breaks.push(y);
  return { height: y, breaks };
}

export async function buildHolidayPdf(args) {
  await Promise.all(["400", "700"].map((w) => document.fonts?.load(`${w} 13px Inter`).catch(() => {})));
  const { height } = paint(document.createElement("canvas").getContext("2d"), args, false);
  const scale = Math.min(2, Math.sqrt(MAX_PIXELS / (W * height))); // 2 is sharp in print; less only for a very long plan
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(W * scale);
  canvas.height = Math.floor(height * scale);
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, height);
  const { breaks } = paint(ctx, args, true);
  return canvasToPagedPdf(canvas, W, height, breaks).blob;
}

// args: { studentName, studentCode, teacherName?, row } — saves "<holiday> - <student>.pdf".
export async function downloadHolidayPdf(args) {
  const url = URL.createObjectURL(await buildHolidayPdf(args));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${`${args.row.title} - ${args.studentName}`.replace(/[\\/:*?"<>|]+/g, " ").trim()}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
