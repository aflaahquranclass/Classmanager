// Student portal → My Hifz Plan: the student plans their own month — how much
// to memorise each day (by ayah, line or page, from where to where), their
// Muraja'ah each day and their rest days — then ticks each day's targets when
// they're done. It is the student's own: teachers don't see it. The plan's
// rules are in src/hifz/myPlan.js, where it's kept in src/hifz/myPlanRepo.js.

import { useState, useEffect, useMemo, useCallback } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Check, PenLine, BookOpenText, RotateCw, Flame, Lock, Coffee, Trash2, Sparkles } from "lucide-react";
import { TP } from "./shared.jsx";
import { usePortalLang } from "./portalLang.jsx";
import { maldivesToday, maldivesMonth } from "./dates.js";
import SurahSelect from "./hifz/SurahSelect.jsx";
import { SURAH_AYAH_COUNTS } from "./hifz/ayahs.js";
import { LINES_PER_PAGE, TOTAL_PAGES } from "./hifz/quran.js";
import { confirmDialog } from "./ConfirmDialog.jsx";
import {
  planDays, planStats, newHifzOutlook, continuePlan, shiftMonth, defaultStart, describePortion, describePosition, describePages, amountWord,
  checkNewHifz, checkMuraja, dayParts, dayFinished, lineOf, pageLineOf, ayahNumberOf, ayahRef, MAX_PER_DAY, weekday,
} from "./hifz/myPlan.js";

// Saturday first, as the header's week strip.
const WEEK = [[6, "Saturday"], [0, "Sunday"], [1, "Monday"], [2, "Tuesday"], [3, "Wednesday"], [4, "Thursday"], [5, "Friday"]];
const MODES = [["ayah", "Ayah"], ["line", "Line"], ["page", "Page"]];

const CSS = `
  .mp { display: flex; flex-direction: column; gap: 16px; }
  .mp-card { background: #FFFFFF; border: 1px solid #E3ECF5; border-radius: 16px; box-shadow: 0 1px 2px rgba(16,40,70,0.04), 0 4px 16px rgba(16,40,70,0.05); padding: 18px; }
  .mp-top { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .mp-top h2 { margin: 0; flex: 1; min-width: 160px; display: flex; align-items: center; gap: 10px; font-size: 19px; color: #0F2F8A; }
  .mp-top h2 svg { color: ${TP.blue}; }
  .mp-private { display: flex; align-items: center; gap: 6px; margin: 8px 0 0; font-size: 13px; color: ${TP.secondaryText}; }
  .mp-month { display: flex; align-items: center; gap: 4px; }
  .mp-month strong { min-width: 128px; text-align: center; font-size: 15px; color: ${TP.navy}; }
  .mp-icon-btn { width: 40px; height: 40px; display: inline-flex; align-items: center; justify-content: center; border: 1px solid ${TP.border}; border-radius: 11px; background: #FFFFFF; color: ${TP.navy}; cursor: pointer; }
  .mp-icon-btn:focus-visible, .mp-tick:focus-visible, .mp-chip:focus-visible { outline: 2px solid ${TP.blue}; outline-offset: 2px; }
  [dir="rtl"] .mp-month svg, [dir="rtl"] .mp-flip { transform: scaleX(-1); }

  .mp-sum { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; margin-top: 14px; }
  .mp-sum div { background: #F3F8FD; border: 1px solid #E1EDF8; border-radius: 12px; padding: 10px 12px; min-width: 0; }
  .mp-sum span { display: block; font-size: 12px; color: ${TP.secondaryText}; }
  .mp-sum strong { display: block; margin-top: 2px; font-size: 15px; color: ${TP.navy}; overflow-wrap: anywhere; }
  .mp-bar { height: 10px; border-radius: 999px; background: #E8EFF6; overflow: hidden; margin-top: 14px; }
  .mp-bar > div { height: 100%; border-radius: inherit; background: linear-gradient(90deg, ${TP.gradStart}, ${TP.blue} 50%, #22D3E0); transition: width 0.6s ease; }
  .mp-outlook { margin: 10px 0 0; font-size: 14px; color: #1452A8; }
  .mp-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 14px; }

  .mp-today { background: linear-gradient(135deg, ${TP.gradStart} 0%, ${TP.blue} 100%); color: #FFFFFF; border: none; }
  .mp-today h3 { margin: 0 0 12px; font-size: 13px; letter-spacing: 0.06em; text-transform: uppercase; opacity: 0.85; }
  .mp-today .mp-part { background: rgba(255,255,255,0.12); border-color: rgba(255,255,255,0.25); }
  .mp-today .mp-part-label, .mp-today .mp-part-sub { color: rgba(255,255,255,0.8); }
  .mp-today .mp-part-main { color: #FFFFFF; }
  .mp-today .mp-tick { border-color: rgba(255,255,255,0.7); background: transparent; color: transparent; }
  .mp-today .mp-tick[aria-pressed="true"] { background: #FFFFFF; color: #1E8A5A; border-color: #FFFFFF; }
  .mp-today-rest { display: flex; align-items: center; gap: 10px; font-size: 16px; font-weight: 600; }

  .mp-parts { display: grid; gap: 8px; }
  .mp-part { display: flex; align-items: center; gap: 12px; border: 1px solid #E1EDF8; border-radius: 12px; padding: 10px 12px; background: #FAFCFE; }
  .mp-part-text { flex: 1; min-width: 0; }
  .mp-part-label { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 700; color: ${TP.secondaryText}; text-transform: uppercase; letter-spacing: 0.04em; }
  .mp-part-main { display: block; margin-top: 2px; font-size: 16px; font-weight: 700; color: ${TP.navy}; }
  .mp-part-sub { display: block; font-size: 13px; color: ${TP.secondaryText}; margin-top: 1px; }
  .mp-tick { flex-shrink: 0; width: 44px; height: 44px; border-radius: 50%; border: 2px solid ${TP.border}; background: #FFFFFF; color: transparent; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; transition: background 0.15s, border-color 0.15s; }
  .mp-tick[aria-pressed="true"] { background: #1E8A5A; border-color: #1E8A5A; color: #FFFFFF; }
  .mp-tick:disabled { cursor: default; opacity: 0.5; }

  .mp-days { display: grid; gap: 10px; }
  .mp-day { border: 1px solid #E3ECF5; border-radius: 14px; padding: 12px; background: #FFFFFF; }
  .mp-day-head { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
  .mp-day-date { flex: 1; font-weight: 700; color: ${TP.navy}; font-size: 15px; }
  .mp-badge { font-size: 12px; font-weight: 700; padding: 3px 9px; border-radius: 999px; background: #EEF4FB; color: #1452A8; white-space: nowrap; }
  .mp-badge-done { background: #E3F6EC; color: #1E7A50; }
  .mp-badge-missed { background: #FDECEC; color: #B03A3A; }
  .mp-badge-today { background: ${TP.blue}; color: #FFFFFF; }
  .mp-day-done { border-color: #9FD9BE; background: linear-gradient(160deg, #ECFAF4, #FFFFFF 60%); }
  .mp-day-missed { border-color: #F2C9C9; }
  .mp-day-today { border-color: ${TP.blue}; box-shadow: 0 0 0 1px ${TP.blue}; }
  .mp-day-rest { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 14px; border: 1px dashed #D5E3F0; color: ${TP.secondaryText}; font-size: 14px; }
  .mp-day-rest .mp-day-date { color: ${TP.secondaryText}; font-weight: 600; }
  .mp-none { font-size: 14px; color: ${TP.secondaryText}; }

  .mp-empty { text-align: center; padding: 34px 20px; }
  .mp-empty-icon { display: inline-grid; place-items: center; width: 64px; height: 64px; border-radius: 20px; background: #EAF1FB; color: ${TP.blue}; margin-bottom: 12px; }
  .mp-empty h3 { margin: 0 0 6px; font-size: 20px; color: ${TP.navy}; }
  .mp-empty p { margin: 0 auto 16px; max-width: 440px; color: ${TP.secondaryText}; line-height: 1.5; }

  .mp-form h3 { margin: 0 0 4px; font-size: 17px; color: ${TP.navy}; display: flex; align-items: center; gap: 8px; }
  .mp-form h3 svg { color: ${TP.blue}; }
  .mp-section { border-top: 1px solid #E8EFF6; padding-top: 16px; margin-top: 16px; }
  .mp-section:first-of-type { border-top: none; padding-top: 0; margin-top: 0; }
  .mp-switch { display: flex; align-items: center; gap: 10px; font-weight: 600; color: ${TP.navy}; cursor: pointer; min-height: 40px; }
  .mp-switch input { width: 20px; height: 20px; accent-color: ${TP.blue}; }
  .mp-two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .mp-pos { display: grid; grid-template-columns: minmax(0, 1fr) 96px; gap: 8px; }
  .mp-pos-one { grid-template-columns: minmax(0, 1fr); }
  .mp-chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .mp-chip { min-height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid ${TP.border}; background: #FFFFFF; color: ${TP.navy}; font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
  .mp-chip[aria-pressed="true"] { background: ${TP.blue}; color: #FFFFFF; border-color: ${TP.blue}; }
  .mp-per { display: flex; align-items: center; gap: 10px; }
  .mp-per .hz-input { max-width: 110px; }
  .mp-hint { margin: 8px 0 0; font-size: 13px; color: ${TP.secondaryText}; }
  .mp-error { margin-top: 14px; padding: 10px 12px; border-radius: 12px; background: #FDECEC; color: #9B2C2C; font-size: 14px; }
  .mp-changed { font-size: 11px; font-weight: 700; color: #7A5410; background: #FFF4DC; border-radius: 999px; padding: 2px 7px; text-transform: none; letter-spacing: 0; }

  @media (max-width: 560px) {
    .mp-two { grid-template-columns: minmax(0, 1fr); }
    .mp-card { padding: 14px; }
    .mp-month strong { min-width: 110px; }
  }
`;

// ---------- the form's fields ⇄ a plan ----------

const num = (v) => (v === "" || v == null ? NaN : Number(v));
const int = (v) => { const n = num(v); return Number.isInteger(n) ? n : NaN; };

// A position in the plan's mode → the form's fields for it.
function posFields(mode, n, side) {
  if (!Number.isInteger(n)) return {};
  if (mode === "ayah") { const r = ayahRef(n); return { [`${side}Surah`]: r.surah, [`${side}Ayah`]: String(r.ayah) }; }
  if (mode === "line") { const p = pageLineOf(n); return { [`${side}Page`]: String(p.page), [`${side}Line`]: String(p.line) }; }
  return { [`${side}Page`]: String(n) };
}
// The form's fields → a position in `mode` (NaN when not filled in).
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

function formOf(plan, month, today) {
  const h = plan?.newHifz;
  const m = plan?.muraja;
  const mode = h?.mode || "ayah";
  return {
    startDate: plan?.startDate || defaultStart(month, today),
    restDays: plan ? [...(plan.restDays || [])] : [5],
    newOn: plan ? !!h : true,
    mode,
    perDay: String(h?.perDay ?? 5),
    fromSurah: null, fromAyah: "", toSurah: null, toAyah: "", fromPage: "", fromLine: "1", toPage: "", toLine: "15",
    ...(h ? { ...posFields(mode, h.from, "from"), ...posFields(mode, h.to, "to") } : {}),
    murOn: plan ? !!m : true,
    murFrom: String(m?.fromPage ?? ""), murTo: String(m?.toPage ?? ""), murPer: String(m?.perDay ?? 2),
    withYesterday: m ? !!m.withYesterday : true,
  };
}

function planOfForm(f, old) {
  const newHifz = f.newOn ? { mode: f.mode, perDay: int(f.perDay), from: posOf(f.mode, f, "from"), to: posOf(f.mode, f, "to") } : null;
  const muraja = f.murOn ? { fromPage: int(f.murFrom), toPage: int(f.murTo), perDay: int(f.murPer), withYesterday: !!f.withYesterday } : null;
  // Days changed by hand keep their changes, except a new lesson in another mode.
  const days = {};
  for (const [date, own] of Object.entries(old?.days || {})) {
    const keep = { ...own };
    if (!newHifz || old?.newHifz?.mode !== newHifz.mode) { delete keep.newFrom; delete keep.newTo; }
    if (Object.keys(keep).length) days[date] = keep;
  }
  return { startDate: f.startDate, restDays: [...f.restDays].sort(), newHifz, muraja, days, done: old?.done || {} };
}

// ---------- pieces ----------

function NumberBox({ value, onChange, min, max, label, id }) {
  return <input id={id} className="hz-input" type="number" inputMode="numeric" min={min} max={max} aria-label={label} value={value}
    onChange={(e) => onChange(e.target.value)} />;
}

// Where a portion starts or ends: surah and ayah, page and line, or page.
function PosInput({ mode, f, set, side, label }) {
  const { t } = usePortalLang();
  const id = `mp-${side}`;
  return (
    <div className="hz-field">
      <label htmlFor={id}>{label}</label>
      {mode === "ayah" && (
        <div className="mp-pos">
          <SurahSelect id={id} value={f[`${side}Surah`]} onChange={(s) => set({ [`${side}Surah`]: s })} placeholder={t("Surah")} />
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
      {mode === "page" && (
        <div className="mp-pos mp-pos-one">
          <NumberBox id={id} value={f[`${side}Page`]} onChange={(v) => set({ [`${side}Page`]: v })} min={1} max={TOTAL_PAGES} label={`${label}: ${t("Page")}`} />
        </div>
      )}
      {mode !== "ayah" && <span className="mp-hint">{t("Page")} 1–{TOTAL_PAGES}{mode === "line" ? ` · ${t("Line")} 1–${LINES_PER_PAGE}` : ""}</span>}
    </div>
  );
}

// One target of a day (New Hifz or Muraja'ah) with its tick.
function Part({ Icon, label, main, sub, done, onTick, disabled, changed }) {
  const { t } = usePortalLang();
  return (
    <div className="mp-part">
      <div className="mp-part-text">
        <span className="mp-part-label"><Icon size={14} aria-hidden="true" />{label}{changed && <span className="mp-changed">{t("Changed")}</span>}</span>
        {main.map((m, i) => <span key={i} className="mp-part-main">{m}</span>)}
        {sub && <span className="mp-part-sub">{sub}</span>}
      </div>
      <button type="button" className="mp-tick" aria-pressed={!!done} disabled={disabled} onClick={onTick}
        aria-label={`${label}: ${done ? t("Done") : t("Not done yet")}`} title={disabled ? t("You can tick a day once it comes.") : undefined}>
        <Check size={22} strokeWidth={3} aria-hidden="true" />
      </button>
    </div>
  );
}

// A day's targets in words.
function useDayText(plan) {
  const { t, q } = usePortalLang();
  const mode = plan?.newHifz?.mode;
  return useCallback((d) => {
    const parts = [];
    if (d.newPart) {
      const p = describePortion(mode, d.newPart.from, d.newPart.to);
      parts.push({ key: "new", Icon: BookOpenText, label: t("New Hifz"), main: [q(p.main)], sub: `${q(p.sub)} · ${d.newPart.amount} ${t(amountWord(mode, d.newPart.amount))}`, changed: d.newPart.changed });
    }
    if (d.muraja.length) {
      const main = d.muraja.map((m) => (m.kind === "yesterday"
        ? `${t("Yesterday's lesson")}: ${q(describePortion(m.mode, m.from, m.to).main)}`
        : q(describePages(m.from, m.to))));
      parts.push({ key: "muraja", Icon: RotateCw, label: t("Muraja'ah"), main, changed: d.muraja.some((m) => m.changed) });
    }
    return parts;
  }, [mode, t, q]);
}

// ---------- the plan form ----------

function PlanForm({ month, plan, carried, today, onSave, onCancel }) {
  const { t, date, month: monthName } = usePortalLang();
  const [f, setF] = useState(() => formOf(plan || carried, month, today));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const first = `${month}-01`;
  const last = `${month}-${String(new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate()).padStart(2, "0")}`;

  const draft = planOfForm(f, plan);
  const draftError = (draft.newHifz && t(checkNewHifz(draft.newHifz))) || (draft.muraja && t(checkMuraja(draft.muraja))) || "";
  const outlook = !draftError && draft.newHifz ? newHifzOutlook(draft, planDays(draft, month)) : null;
  const mode = f.mode;

  const save = async (e) => {
    e.preventDefault();
    if (!f.newOn && !f.murOn) { setError(t("Choose New Hifz, Muraja'ah or both.")); return; }
    if (!f.startDate || f.startDate < first || f.startDate > last) { setError(t("Choose a start day in this month.")); return; }
    if (draftError) { setError(draftError); return; }
    setBusy(true);
    setError("");
    try { await onSave(draft); } catch { setError(t("Couldn't save. Check your internet and try again.")); setBusy(false); }
  };

  return (
    <form className="mp-card mp-form" onSubmit={save} aria-label={t("Plan for {month}", { month: monthName(month) })}>
      <div className="mp-top" style={{ marginBottom: 14 }}>
        <h2><CalendarDays size={22} aria-hidden="true" />{t("Plan for {month}", { month: monthName(month) })}</h2>
      </div>
      {carried && !plan && <p className="mp-hint" style={{ marginTop: -6, marginBottom: 14 }}>{t("Carried on from where last month's plan ends. Change anything you like.")}</p>}

      <div className="mp-section">
        <label className="mp-switch"><input type="checkbox" checked={f.newOn} onChange={(e) => set({ newOn: e.target.checked })} /><BookOpenText size={18} aria-hidden="true" />{t("Memorise new each day")}</label>
        {f.newOn && <>
          <div className="hz-field">
            <span>{t("Count it by")}</span>
            <div className="mp-chips" role="group" aria-label={t("Count it by")}>
              {MODES.map(([key, label]) => <button key={key} type="button" className="mp-chip" aria-pressed={mode === key} onClick={() => set({ mode: key, perDay: String(key === "page" ? 1 : key === "line" ? 5 : 5) })}>{t(label)}</button>)}
            </div>
          </div>
          <div className="mp-two">
            <PosInput mode={mode} f={f} set={set} side="from" label={t("Start from")} />
            <PosInput mode={mode} f={f} set={set} side="to" label={t("Finish at")} />
          </div>
          <div className="hz-field">
            <label htmlFor="mp-per">{t("How much each day")}</label>
            <div className="mp-per">
              <NumberBox id="mp-per" value={f.perDay} onChange={(v) => set({ perDay: v })} min={1} max={MAX_PER_DAY[mode]} />
              <span>{t(amountWord(mode, int(f.perDay)))}</span>
            </div>
          </div>
          {outlook && (
            <p className="mp-outlook">
              {outlook.reached ? t("You'll reach the finish on {date}, in sha Allah.", { date: date(outlook.finishDay, "wdm") })
                : t("This month covers {n} study days. {left} {unit} will be left for next month.", { n: outlook.days, left: outlook.left, unit: t(amountWord(mode, outlook.left)) })}
            </p>
          )}
        </>}
      </div>

      <div className="mp-section">
        <label className="mp-switch"><input type="checkbox" checked={f.murOn} onChange={(e) => set({ murOn: e.target.checked })} /><RotateCw size={18} aria-hidden="true" />{t("Muraja'ah each day")}</label>
        {f.murOn && <>
          <div className="mp-two">
            <div className="hz-field"><label htmlFor="mp-mur-from">{t("Revise from page")}</label><NumberBox id="mp-mur-from" value={f.murFrom} onChange={(v) => set({ murFrom: v })} min={1} max={TOTAL_PAGES} /></div>
            <div className="hz-field"><label htmlFor="mp-mur-to">{t("To page")}</label><NumberBox id="mp-mur-to" value={f.murTo} onChange={(v) => set({ murTo: v })} min={1} max={TOTAL_PAGES} /></div>
          </div>
          <div className="hz-field">
            <label htmlFor="mp-mur-per">{t("Pages each day")}</label>
            <div className="mp-per"><NumberBox id="mp-mur-per" value={f.murPer} onChange={(v) => set({ murPer: v })} min={1} max={40} /><span>{t("pages")}</span></div>
          </div>
          <p className="mp-hint">{t("Each day carries on from the day before, and starts again from the first page when it reaches the last.")}</p>
          <label className="mp-switch" style={{ marginTop: 8 }}><input type="checkbox" checked={f.withYesterday} onChange={(e) => set({ withYesterday: e.target.checked })} />{t("Also revise yesterday's lesson")}</label>
        </>}
      </div>

      <div className="mp-section">
        <div className="mp-two">
          <div className="hz-field" style={{ marginTop: 0 }}>
            <label htmlFor="mp-start">{t("Start the plan on")}</label>
            <input id="mp-start" className="hz-input" type="date" min={first} max={last} value={f.startDate} onChange={(e) => set({ startDate: e.target.value })} />
          </div>
        </div>
        <div className="hz-field">
          <span>{t("Rest days (nothing planned)")}</span>
          <div className="mp-chips" role="group" aria-label={t("Rest days (nothing planned)")}>
            {WEEK.map(([n, name]) => (
              <button key={n} type="button" className="mp-chip" aria-pressed={f.restDays.includes(n)}
                onClick={() => set({ restDays: f.restDays.includes(n) ? f.restDays.filter((x) => x !== n) : [...f.restDays, n] })}>{t(name)}</button>
            ))}
          </div>
        </div>
      </div>

      {error && <div className="mp-error" role="alert">{error}</div>}
      <div className="mp-actions">
        <button type="submit" className="hz-btn hz-btn-primary" disabled={busy}>{busy ? t("Saving…") : t("Save plan")}</button>
        <button type="button" className="hz-btn hz-btn-outline" onClick={onCancel} disabled={busy}>{t("Cancel")}</button>
      </div>
    </form>
  );
}

// ---------- changing one day ----------

function DayForm({ plan, day, onSave, onCancel }) {
  const { t, date } = usePortalLang();
  const mode = plan.newHifz?.mode;
  const own = day.own || {};
  const [rest, setRest] = useState(day.isRest);
  const [f, setF] = useState(() => ({
    ...(mode && day.newPart ? { ...posFields(mode, day.newPart.from, "from"), ...posFields(mode, day.newPart.to, "to") } : { fromSurah: null, fromAyah: "", toSurah: null, toAyah: "", fromPage: "", fromLine: "1", toPage: "", toLine: "15" }),
    murFrom: String(day.muraja.find((m) => m.kind === "pages")?.from ?? ""),
    murTo: String([...day.muraja].reverse().find((m) => m.kind === "pages")?.to ?? ""),
  }));
  const [error, setError] = useState("");
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const restByWeek = (plan.restDays || []).includes(weekday(day.date));

  const save = async (e) => {
    e.preventDefault();
    const next = {};
    if (rest !== restByWeek) next.rest = rest;
    if (!rest && mode) {
      const a = posOf(mode, f, "from"), b = posOf(mode, f, "to");
      const any = (mode === "ayah" ? f.fromSurah || f.toSurah : f.fromPage || f.toPage);
      if (any) {
        if (!Number.isInteger(a) || !Number.isInteger(b) || b < a) { setError(t("Choose where to start and where to finish.")); return; }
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
    await onSave(Object.keys(next).length ? next : null);
  };

  return (
    <div className="hz-modal-back" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <form className="hz-modal mp-form" role="dialog" aria-modal="true" aria-label={t("Change this day")} onSubmit={save} style={{ maxHeight: "90vh", overflowY: "auto" }}>
        <h3><PenLine size={18} aria-hidden="true" />{t("Change this day")} · {date(day.date, "wdm")}</h3>
        <label className="mp-switch" style={{ marginTop: 10 }}><input type="checkbox" checked={rest} onChange={(e) => setRest(e.target.checked)} /><Coffee size={18} aria-hidden="true" />{t("Make it a rest day")}</label>
        {!rest && mode && (
          <div className="mp-section">
            <h3><BookOpenText size={18} aria-hidden="true" />{t("New Hifz")}</h3>
            <PosInput mode={mode} f={f} set={set} side="from" label={t("Start from")} />
            <PosInput mode={mode} f={f} set={set} side="to" label={t("Finish at")} />
            <p className="mp-hint">{t("The days after this one carry on from where it ends.")}</p>
          </div>
        )}
        {!rest && (
          <div className="mp-section">
            <h3><RotateCw size={18} aria-hidden="true" />{t("Muraja'ah")}</h3>
            <div className="mp-two">
              <div className="hz-field"><label htmlFor="mp-day-mur-from">{t("Revise from page")}</label><NumberBox id="mp-day-mur-from" value={f.murFrom} onChange={(v) => set({ murFrom: v })} min={1} max={TOTAL_PAGES} /></div>
              <div className="hz-field"><label htmlFor="mp-day-mur-to">{t("To page")}</label><NumberBox id="mp-day-mur-to" value={f.murTo} onChange={(v) => set({ murTo: v })} min={1} max={TOTAL_PAGES} /></div>
            </div>
          </div>
        )}
        {error && <div className="mp-error" role="alert">{error}</div>}
        <div className="mp-actions">
          <button type="submit" className="hz-btn hz-btn-primary">{t("Save day")}</button>
          {(day.own && Object.keys(day.own).length > 0) && <button type="button" className="hz-btn hz-btn-outline" onClick={() => onSave(null)}>{t("Use the plan for this day")}</button>}
          <button type="button" className="hz-btn hz-btn-ghost" onClick={onCancel}>{t("Cancel")}</button>
        </div>
      </form>
    </div>
  );
}

// ---------- the page ----------

export default function MyHifzPlan({ repo }) {
  const { t, q, date, month: monthName } = usePortalLang();
  const today = maldivesToday();
  const [month, setMonth] = useState(maldivesMonth);
  const [plan, setPlan] = useState(undefined); // undefined while loading
  const [carried, setCarried] = useState(null);
  const [editing, setEditing] = useState(false);
  const [editDay, setEditDay] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    setPlan(undefined); setEditing(false); setCarried(null); setError("");
    (async () => {
      try {
        const p = await repo.load(month);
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

  const days = useMemo(() => (plan ? planDays(plan, month) : []), [plan, month]);
  const stats = useMemo(() => planStats(days, today), [days, today]);
  const outlook = useMemo(() => (plan ? newHifzOutlook(plan, days) : null), [plan, days]);
  const dayText = useDayText(plan);

  // Saves a change; shown at once, put back if it couldn't be saved.
  const change = async (next) => {
    const before = plan;
    setPlan(next);
    setError("");
    try { await repo.save(month, next); }
    catch { setPlan(before); setError(t("Couldn't save. Check your internet and try again.")); }
  };
  const tick = (d, part) => {
    const was = plan.done?.[d.date] || {};
    const now = { ...was, [part]: !was[part] };
    const done = { ...(plan.done || {}) };
    if (now.new || now.muraja) done[d.date] = now; else delete done[d.date];
    change({ ...plan, done });
  };
  const saveDay = async (d, own) => {
    const daysOwn = { ...(plan.days || {}) };
    if (own) daysOwn[d.date] = own; else delete daysOwn[d.date];
    setEditDay(null);
    await change({ ...plan, days: daysOwn });
  };
  const savePlan = async (next) => {
    await repo.save(month, next);
    setPlan(next);
    setEditing(false);
  };
  const remove = async () => {
    if (!(await confirmDialog({ title: t("Delete this month's plan?"), message: t("Your plan and ticks for {month} will be removed.", { month: monthName(month) }), confirmLabel: t("Delete") }))) return;
    try { await repo.save(month, null); setPlan(null); setCarried(null); }
    catch { setError(t("Couldn't save. Check your internet and try again.")); }
  };

  const monthBar = (
    <div className="mp-month">
      <button type="button" className="mp-icon-btn" onClick={() => setMonth((m) => shiftMonth(m, -1))} aria-label={t("Previous month")}><ChevronLeft size={18} aria-hidden="true" /></button>
      <strong aria-live="polite">{monthName(month)}</strong>
      <button type="button" className="mp-icon-btn" onClick={() => setMonth((m) => shiftMonth(m, 1))} aria-label={t("Next month")}><ChevronRight size={18} aria-hidden="true" /></button>
    </div>
  );
  const head = (
    <div className="mp-top">
      <h2><CalendarDays size={22} aria-hidden="true" />{t("My Hifz Plan")}</h2>
      {monthBar}
    </div>
  );
  const privateNote = <p className="mp-private"><Lock size={14} aria-hidden="true" />{t("Your own plan. Only you can see it.")}</p>;

  if (plan === undefined) return <div className="mp"><style>{CSS}</style><section className="mp-card">{head}<p className="mp-none" style={{ marginTop: 12 }}>{t("Loading…")}</p></section></div>;

  if (editing) {
    return (
      <div className="mp"><style>{CSS}</style>
        <PlanForm month={month} plan={plan} carried={carried} today={today} onSave={savePlan} onCancel={() => setEditing(false)} />
      </div>
    );
  }

  if (!plan) {
    return (
      <div className="mp"><style>{CSS}</style>
        <section className="mp-card">
          {head}
          {privateNote}
          {error && <div className="mp-error" role="alert">{error}</div>}
          <div className="mp-empty">
            <span className="mp-empty-icon" aria-hidden="true"><CalendarDays size={30} /></span>
            <h3>{t("Plan your month")}</h3>
            <p>{t("Choose how much to memorise each day and your Muraja'ah. Then tick each day's targets when you finish them.")}</p>
            <button type="button" className="hz-btn hz-btn-primary" onClick={() => setEditing(true)}><Sparkles size={18} aria-hidden="true" />{t("Make my plan")}</button>
          </div>
        </section>
      </div>
    );
  }

  const h = plan.newHifz;
  const m = plan.muraja;
  const todayDay = days.find((d) => d.date === today);
  const shown = days.filter((d) => d.state !== "before");
  const pct = stats.studyDays ? Math.round((stats.finished / stats.studyDays) * 100) : 0;

  const partsOf = (d) => dayText(d).map(({ key, ...p }) => (
    <Part key={key} {...p} done={d.done[key]} disabled={d.date > today} onTick={() => tick(d, key)} />
  ));

  return (
    <div className="mp"><style>{CSS}</style>
      <section className="mp-card" aria-label={t("My Hifz Plan")}>
        {head}
        {privateNote}
        <div className="mp-sum">
          {h && <div><span>{t("New Hifz")}</span><strong>{h.perDay} {t(amountWord(h.mode, h.perDay))} · {t("each day")}</strong>
            <span>{q(describePosition(h.mode, h.from))} → {q(describePosition(h.mode, h.to))}</span></div>}
          {m && <div><span>{t("Muraja'ah")}</span><strong>{m.perDay} {t(amountWord("page", m.perDay))} · {t("each day")}</strong><span>{q(describePages(m.fromPage, m.toPage))}</span></div>}
          <div><span>{t("Days done")}</span><strong>{t("{done} of {total}", { done: stats.finished, total: stats.studyDays })}</strong>
            <span><Flame size={12} aria-hidden="true" style={{ color: "#E8962E", verticalAlign: "-1px" }} /> {t(stats.streak === 1 ? "{n} day in a row" : "{n} days in a row", { n: stats.streak })}</span></div>
        </div>
        <div className="mp-bar" role="progressbar" aria-label={t("Days done")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><div style={{ width: `${pct}%` }} /></div>
        {outlook && (
          <p className="mp-outlook">
            {outlook.reached ? t("You'll reach the finish on {date}, in sha Allah.", { date: date(outlook.finishDay, "wdm") })
              : t("This month covers {n} study days. {left} {unit} will be left for next month.", { n: outlook.days, left: outlook.left, unit: t(amountWord(h.mode, outlook.left)) })}
          </p>
        )}
        {error && <div className="mp-error" role="alert">{error}</div>}
        <div className="mp-actions">
          <button type="button" className="hz-btn hz-btn-outline" onClick={() => setEditing(true)}><PenLine size={16} aria-hidden="true" />{t("Edit plan")}</button>
          <button type="button" className="hz-btn hz-btn-ghost" onClick={remove}><Trash2 size={16} aria-hidden="true" />{t("Delete")}</button>
        </div>
      </section>

      {todayDay && todayDay.state !== "before" && (
        <section className="mp-card mp-today" aria-label={t("Today's targets")}>
          <h3>{t("Today's targets")} · {date(today, "wdm")}</h3>
          {todayDay.isRest ? <div className="mp-today-rest"><Coffee size={20} aria-hidden="true" />{t("Rest day. Nothing planned today.")}</div>
            : dayText(todayDay).length ? <div className="mp-parts">{partsOf(todayDay)}</div>
            : <div className="mp-today-rest"><Check size={20} aria-hidden="true" />{t("Nothing planned today.")}</div>}
          {dayFinished(todayDay) && <p style={{ margin: "12px 0 0", fontWeight: 700 }}>{t("All done for today. MashaAllah!")}</p>}
        </section>
      )}

      <section className="mp-card" aria-label={t("Every day")}>
        <div className="mp-top" style={{ marginBottom: 12 }}><h2 style={{ fontSize: 17 }}>{t("Every day")}</h2></div>
        <div className="mp-days">
          {shown.map((d) => {
            const isToday = d.date === today;
            if (d.isRest) {
              return (
                <div key={d.date} className="mp-day-rest">
                  <Coffee size={16} aria-hidden="true" />
                  <span className="mp-day-date">{date(d.date, "wdm")}</span>
                  <span>{t("Rest day")}</span>
                  <button type="button" className="mp-icon-btn" onClick={() => setEditDay(d)} aria-label={`${t("Change this day")}: ${date(d.date, "wdm")}`}><PenLine size={15} aria-hidden="true" /></button>
                </div>
              );
            }
            const parts = dayParts(d);
            const finished = dayFinished(d);
            const missed = !finished && parts.length > 0 && d.date < today;
            return (
              <div key={d.date} className={`mp-day ${finished ? "mp-day-done" : ""} ${missed ? "mp-day-missed" : ""} ${isToday ? "mp-day-today" : ""}`}>
                <div className="mp-day-head">
                  <span className="mp-day-date">{date(d.date, "wdm")}</span>
                  {isToday && <span className="mp-badge mp-badge-today">{t("Today")}</span>}
                  {finished && <span className="mp-badge mp-badge-done">{t("Done")}</span>}
                  {missed && <span className="mp-badge mp-badge-missed">{t("Missed")}</span>}
                  <button type="button" className="mp-icon-btn" onClick={() => setEditDay(d)} aria-label={`${t("Change this day")}: ${date(d.date, "wdm")}`}><PenLine size={15} aria-hidden="true" /></button>
                </div>
                {parts.length ? <div className="mp-parts">{partsOf(d)}</div> : <p className="mp-none" style={{ margin: 0 }}>{h ? t("New Hifz target reached. MashaAllah!") : t("Nothing planned.")}</p>}
              </div>
            );
          })}
        </div>
      </section>

      {editDay && <DayForm plan={plan} day={editDay} onSave={(own) => saveDay(editDay, own)} onCancel={() => setEditDay(null)} />}
    </div>
  );
}
