// An exam's student list as an A4 PDF (Exams → Schedule Exams → Download PDF):
// a heading per examiner with their students under it in a table.
// Drawn on a canvas and saved with the exam reports' PDF maker.

import { canvasToPagedPdf } from "./examReport.js";

const W = 760; // width in canvas units; drawn at SCALE for sharp print
const SCALE = 2;
const PAD = 36;
const NAVY = "#123B67";
const TEXT = "#1B2733";
const MUTED = "#567493";
const LINE = "#C9D8E6";
const HEAD_BG = "#EAF4FB";
const ZEBRA = "#F8FBFE";
const FONT = "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif";
const ROW_LINE = 17; // line height inside a table cell
const CELL_PAD = 8;

// Column share of the table width (# · Time · Student · ID · Juz); a list may give its own.
const COLS = [0.06, 0.23, 0.26, 0.13, 0.32];

let logo = null;
function loadLogo() {
  if (!logo) {
    logo = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = "/images/logo-full-white.png";
    });
  }
  return logo;
}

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

// Draws the list; a first pass with draw = false only measures the height.
function paint(ctx, { title, subtitle, head, sections, cols = COLS }, logoImg, draw) {
  const breaks = [];
  const inner = W - PAD * 2;
  const widths = cols.slice(0, head.length).map((c) => c * inner);
  const xs = widths.map((_, i) => PAD + widths.slice(0, i).reduce((a, b) => a + b, 0));
  let y = 0;

  const text = (str, x, yy, { size = 13, weight = 400, color = TEXT, align = "left" } = {}) => {
    if (!draw) return;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(str, x, yy);
  };

  // ---- header band ----
  if (draw) {
    const g = ctx.createLinearGradient(0, 0, W, 110);
    g.addColorStop(0, "#0D4F85");
    g.addColorStop(0.55, "#176FD1");
    g.addColorStop(1, "#0A94B1");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, 110);
    if (logoImg) { const h = 52; ctx.drawImage(logoImg, PAD, 29, (logoImg.width / logoImg.height) * h, h); }
  }
  text(title, W - PAD, 50, { size: 22, weight: 700, color: "#FFFFFF", align: "right" });
  text(subtitle, W - PAD, 78, { size: 13, weight: 600, color: "rgba(255,255,255,.88)", align: "right" });
  y = 110 + 10;
  breaks.push(y);

  // One table row; returns its height. Header rows are bold on a tint.
  const row = (cells, { header = false, zebra = false } = {}) => {
    ctx.font = `${header ? 700 : 400} 12.5px ${FONT}`;
    const lines = cells.map((c, i) => wrap(ctx, c, widths[i] - CELL_PAD * 2));
    const h = Math.max(...lines.map((l) => l.length)) * ROW_LINE + CELL_PAD * 1.5;
    if (draw) {
      if (header || zebra) { ctx.fillStyle = header ? HEAD_BG : ZEBRA; ctx.fillRect(PAD, y, inner, h); }
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 1;
      ctx.strokeRect(PAD + 0.5, y + 0.5, inner - 1, h);
      xs.slice(1).forEach((x) => { ctx.beginPath(); ctx.moveTo(x + 0.5, y); ctx.lineTo(x + 0.5, y + h); ctx.stroke(); });
    }
    lines.forEach((ls, i) => ls.forEach((l, k) =>
      text(l, xs[i] + CELL_PAD, y + CELL_PAD + 11 + k * ROW_LINE, { size: 12.5, weight: header ? 700 : i === 2 ? 600 : 400, color: header ? NAVY : TEXT })));
    y += h;
    return h;
  };

  for (const sec of sections) {
    breaks.push(y); // a new page may start at an examiner, not between their name and table
    if (sec.heading) {
      y += 22;
      if (draw) { ctx.fillStyle = "#176FD1"; ctx.fillRect(PAD, y - 15, 4, 20); }
      text(sec.heading, PAD + 12, y, { size: 15, weight: 700, color: NAVY });
      if (sec.note) text(sec.note, W - PAD, y, { size: 12, weight: 600, color: MUTED, align: "right" });
      y += 12;
    } else y += 16;
    row(head, { header: true });
    sec.rows.forEach((r, i) => { row(r, { zebra: i % 2 === 1 }); breaks.push(y); });
    y += 6;
  }

  y += 22;
  text(`Aflaah Quran Class · downloaded ${new Date().toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Indian/Maldives" })}`,
    PAD, y, { size: 11, color: MUTED });
  y += 16;
  breaks.push(y);
  return { height: y, breaks };
}

// list: { title, subtitle, head: [..], cols?, sections: [{ heading?, note?, rows: [[..]] }] } → PDF Blob
export async function buildExamListPdf(list) {
  const logoImg = await loadLogo();
  const measure = document.createElement("canvas").getContext("2d");
  const { height } = paint(measure, list, logoImg, false);
  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = Math.ceil(height * SCALE);
  const ctx = canvas.getContext("2d");
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, height);
  ctx.textBaseline = "alphabetic";
  const { breaks } = paint(ctx, list, logoImg, true);
  return canvasToPagedPdf(canvas, W, height, breaks).blob;
}
