// Admin → Finance → Salaries → Salary sheets: one card per teacher with what
// they get from each class this month (paid students only), a place to
// adjust their salary and add bonuses (as many as needed), and the sheet to download or share
// with them. The teacher's share % is never shown on the sheet.

import { useState, useEffect } from "react";
import { Download, Share2, Save, Plus, X } from "lucide-react";
import { supabase } from "../supabaseClient.js";
import { TP, monthLabel, fmtMoney } from "../shared.jsx";
import { salarySheet, bonusList } from "./salary.js";
import { drawSalarySheet, downloadSalarySheet } from "./salaryImage.js";
import { useSalaryAdjustments, salaryExtrasTotal } from "../admin/adminData.js";
export { useSalaryAdjustments, salaryExtrasTotal };

const EMPTY_BONUS = { amount: "", note: "" };
// The form keeps text as typed; there is always at least one bonus row to fill.
const toForm = (a) => {
  const bonuses = bonusList(a).map((b) => ({ amount: String(b.amount), note: b.note }));
  return {
    adjustment: a?.adjustment ? String(a.adjustment) : "",
    adjustmentNote: a?.adjustmentNote || "",
    bonuses: bonuses.length ? bonuses : [EMPTY_BONUS],
  };
};
const formKey = (f) => JSON.stringify([String(f.adjustment).trim(), String(f.adjustmentNote).trim(), bonusList(f)]);
const sameForm = (a, b) => formKey(a) === formKey(b);

const canShareFiles = () => typeof navigator !== "undefined" && !!navigator.canShare && navigator.canShare({ files: [new File([""], "x.png", { type: "image/png" })] });

function TeacherSalaryCard({ teacher, students, payments, classes, month, modeName, saved, onSave }) {
  const [form, setForm] = useState(() => toForm(saved));
  const [status, setStatus] = useState("");
  useEffect(() => { setForm(toForm(saved)); setStatus(""); }, [saved, month]);

  const sheet = salarySheet({ teacherId: teacher.id, students, payments, classes, adj: form });
  const dirty = !sameForm(form, toForm(saved));
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setBonus = (i, k) => (e) => setForm((f) => ({ ...f, bonuses: f.bonuses.map((b, j) => (j === i ? { ...b, [k]: e.target.value } : b)) }));
  const addBonus = () => setForm((f) => ({ ...f, bonuses: [...f.bonuses, EMPTY_BONUS] }));
  const removeBonus = (i) => setForm((f) => {
    const bonuses = f.bonuses.filter((_, j) => j !== i);
    return { ...f, bonuses: bonuses.length ? bonuses : [EMPTY_BONUS] };
  });
  // The sheet says which part it is for (a teacher in both gets one of each).
  const args = { teacherName: teacher.name, monthText: modeName ? `${monthLabel(month)} · ${modeName} classes` : monthLabel(month), sheet };

  const save = async () => {
    setStatus("Saving…");
    try { await onSave(teacher.id, form); setStatus("Saved"); }
    catch { setStatus("Couldn't save. Try again."); }
  };
  const download = async () => {
    try { await downloadSalarySheet(args); } catch { setStatus("Couldn't make the sheet."); }
  };
  const share = async () => {
    try {
      const canvas = await drawSalarySheet(args);
      const blob = await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error())), "image/png"));
      const file = new File([blob], `Salary - ${teacher.name} - ${args.monthText}.png`, { type: "image/png" });
      await navigator.share({ files: [file], title: `Salary — ${args.monthText}` });
    } catch (e) {
      if (e?.name !== "AbortError") setStatus("Couldn't share. Use Download instead.");
    }
  };

  return (
    <div className="tp-card tp-salary-card">
      <div className="tp-salary-head">
        <div style={{ fontSize: "16px", fontWeight: 700, color: TP.navy }}>{teacher.name}</div>
        <div style={{ fontSize: "18px", fontWeight: 800, color: TP.blue }}>{fmtMoney(sheet.total)}</div>
      </div>

      {sheet.rows.length === 0 ? (
        <div style={{ color: TP.secondaryText, fontSize: "13px", margin: "6px 0 12px" }}>No students with this teacher in {monthLabel(month)}.</div>
      ) : (
        <div className="tp-table-wrap"><table className="tp-list-table">
          <thead><tr><th>Class</th><th>Paid students</th><th style={{ textAlign: "right" }}>Amount</th></tr></thead>
          <tbody>
            {sheet.rows.map((r) => (
              <tr key={r.key}>
                <td>{r.name}</td>
                <td>{r.paid}<span style={{ color: TP.secondaryText, fontSize: "12px" }}> of {r.students}</span></td>
                <td style={{ textAlign: "right" }}>{fmtMoney(r.amount)}</td>
              </tr>
            ))}
            <tr style={{ fontWeight: 700 }}>
              <td>From classes</td>
              <td>{sheet.paid}</td>
              <td style={{ textAlign: "right" }}>{fmtMoney(sheet.fromClasses)}</td>
            </tr>
          </tbody>
        </table></div>
      )}

      <div className="tp-salary-form">
        <div>
          <label>Adjust salary (+ or −)</label>
          <input className="lc-input" type="number" step="0.01" value={form.adjustment} onChange={set("adjustment")} placeholder="0" />
          <input className="lc-input" value={form.adjustmentNote} onChange={set("adjustmentNote")} placeholder="Reason (shown on the sheet)" />
        </div>
        <div>
          <label>{form.bonuses.length > 1 ? `Bonuses (${form.bonuses.length})` : "Bonus"}</label>
          {form.bonuses.map((b, i) => (
            <div key={i} className="tp-salary-bonus">
              <div className="tp-salary-bonus-amount">
                <input className="lc-input" type="number" min="0" step="0.01" value={b.amount} onChange={setBonus(i, "amount")} placeholder="0" aria-label={`Bonus ${i + 1} amount`} />
                {(form.bonuses.length > 1 || b.amount || b.note) && (
                  <button type="button" className="tp-salary-bonus-remove" onClick={() => removeBonus(i)} title="Remove this bonus" aria-label={`Remove bonus ${i + 1}`}><X size={16} /></button>
                )}
              </div>
              <input className="lc-input" value={b.note} onChange={setBonus(i, "note")} placeholder="Reason (shown on the sheet)" aria-label={`Bonus ${i + 1} reason`} />
            </div>
          ))}
          <button type="button" className="tp-salary-bonus-add" onClick={addBonus}><Plus size={15} /> Add bonus</button>
        </div>
      </div>

      <div className="tp-salary-actions">
        <button type="button" className="tp-btn-outline" onClick={save} disabled={!dirty}><Save size={16} /> Save</button>
        <button type="button" className="tp-btn-gradient" onClick={download}><Download size={16} /> Download sheet</button>
        {canShareFiles() && <button type="button" className="tp-btn-outline" onClick={share}><Share2 size={16} /> Share</button>}
        {(status || dirty) && <span style={{ fontSize: "12px", color: TP.secondaryText }}>{dirty && status !== "Saving…" ? "Not saved yet" : status}</span>}
      </div>
    </div>
  );
}

// modeName: "Online" or "Physical" — the part of the classes the sheets are for.
export function SalarySheets({ teachers, students, payments, classes, month, modeName, adjustments, onSave }) {
  if (teachers.length === 0) return null;
  return (
    <>
      <style>{`
        .tp-salary-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 420px), 1fr)); gap: 14px; margin-bottom: 14px; }
        .tp-salary-head { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; margin-bottom: 8px; }
        .tp-salary-form { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 12px; }
        .tp-salary-form label { display: block; font-size: 12px; color: ${TP.secondaryText}; margin-bottom: 4px; }
        .tp-salary-form .lc-input { margin-bottom: 6px; }
        .tp-salary-bonus + .tp-salary-bonus { border-top: 1px dashed ${TP.border}; padding-top: 8px; margin-top: 2px; }
        .tp-salary-bonus-amount { display: flex; gap: 6px; align-items: stretch; }
        .tp-salary-bonus-amount .lc-input { flex: 1; min-width: 0; }
        .tp-salary-bonus-remove { flex: none; width: 42px; margin-bottom: 6px; display: inline-flex; align-items: center; justify-content: center; border: 1px solid ${TP.border}; border-radius: 10px; background: #fff; color: ${TP.secondaryText}; cursor: pointer; }
        .tp-salary-bonus-remove:hover { color: #B42318; border-color: #F3C3BE; background: #FEF3F2; }
        .tp-salary-bonus-add { display: inline-flex; align-items: center; gap: 6px; border: 1px dashed ${TP.blue}; border-radius: 10px; background: transparent; color: ${TP.blue}; font-weight: 600; font-size: 13px; padding: 7px 12px; cursor: pointer; }
        .tp-salary-bonus-add:hover { background: rgba(23,111,209,0.06); }
        .tp-salary-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 8px; }
        .tp-salary-actions .tp-btn-outline, .tp-salary-actions .tp-btn-gradient { height: 40px; min-height: 40px; }
        @media (max-width: 520px) { .tp-salary-form { grid-template-columns: 1fr; } }
      `}</style>
      <div style={{ fontSize: "15px", fontWeight: 600, color: TP.navy, margin: "4px 0 10px" }}>{modeName ? `${modeName} salary sheets` : "Salary sheets"} — {monthLabel(month)}</div>
      <div className="tp-salary-grid">
        {teachers.map((t) => (
          <TeacherSalaryCard key={t.id} teacher={t} students={students} payments={payments} classes={classes} month={month} modeName={modeName} saved={adjustments[t.id]} onSave={onSave} />
        ))}
      </div>
    </>
  );
}

