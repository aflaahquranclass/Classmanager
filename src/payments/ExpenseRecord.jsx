// Admin → Finance → Expenses & income: the expense record form and the
// month's expense list. Each expense keeps its details (what, how much, when,
// who was paid, how) and a photo or PDF of the bill, stored in the private
// expense-bills bucket. Table columns and bucket: 20261221_expense_bills.sql.

import { useState, useEffect } from "react";
import { Upload, FileText, Receipt, X, ExternalLink } from "lucide-react";
import { supabase } from "../supabaseClient.js";
import { TP, fmtMoney } from "../shared.jsx";
import { maldivesToday } from "../dates.js";
import { confirmDialog } from "../ConfirmDialog.jsx";
import { CLASS_MODES, modeOf, normalMode } from "../classModes.js";
import { ModeBadge } from "../ModeBadge.jsx";

import { BILL_BUCKET, BILL_MAX_BYTES, BILL_ACCEPT, PAYMENT_METHODS } from "./expenses.js";
export { BILL_BUCKET, BILL_MAX_BYTES, BILL_ACCEPT, PAYMENT_METHODS };

const isPdf = (path) => /\.pdf$/i.test(path || "");

export const rowToExpense = (r) => ({
  id: r.id,
  description: r.description,
  amount: r.amount,
  date: r.expense_date,
  paidTo: r.paid_to || "",
  paymentMethod: r.payment_method || "",
  billPath: r.bill_path || "",
  notes: r.notes || "",
  mode: normalMode(r.mode),
});

// Uploads the bill (if any), then saves the expense. Removes the file again if
// the row can't be saved, so no orphan bills are left behind.
// mode: online or physical, the part of the class it was for (classModes.js).
export async function saveExpense(month, form, file, mode) {
  let billPath = null;
  if (file) {
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    billPath = `${month}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const up = await supabase.storage.from(BILL_BUCKET).upload(billPath, file, { contentType: file.type || undefined });
    if (up.error) throw new Error(`Couldn’t upload the bill: ${up.error.message}`);
  }
  const { data, error } = await supabase.from("class_expenses").insert({
    month,
    description: form.description.trim(),
    amount: Number(form.amount) || 0,
    expense_date: form.date || null,
    paid_to: form.paidTo.trim() || null,
    payment_method: form.paymentMethod || null,
    bill_path: billPath,
    notes: form.notes.trim() || null,
    mode: normalMode(mode),
  }).select().single();
  if (error) {
    if (billPath) await supabase.storage.from(BILL_BUCKET).remove([billPath]);
    throw new Error(`Couldn’t save the expense: ${error.message}`);
  }
  return rowToExpense(data);
}

export async function deleteExpense(expense) {
  const { error } = await supabase.from("class_expenses").delete().eq("id", expense.id);
  if (error) throw new Error(error.message);
  if (expense.billPath) await supabase.storage.from(BILL_BUCKET).remove([expense.billPath]);
}

async function billUrl(path) {
  const { data, error } = await supabase.storage.from(BILL_BUCKET).createSignedUrl(path, 600);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

const EMPTY = { description: "", amount: "", date: "", paidTo: "", paymentMethod: "Cash", notes: "" };

const CSS = `
.ex-section { font-size: 12px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: ${TP.teal}; margin: 4px 0 10px; }
.ex-label { display: block; font-size: 12px; color: #5B6B79; margin-bottom: 4px; }
.ex-req { color: #A5432C; }
.ex-drop { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; text-align: center;
  border: 1.5px dashed ${TP.border}; border-radius: 12px; background: ${TP.bg}; padding: 18px 12px; cursor: pointer; color: ${TP.secondaryText}; margin-bottom: 12px; }
.ex-drop:hover { border-color: ${TP.teal}; }
.ex-drop input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.ex-drop img { max-height: 140px; max-width: 100%; border-radius: 8px; object-fit: contain; }
.ex-drop strong { color: ${TP.navy}; font-size: 14px; font-weight: 600; word-break: break-all; }
.ex-drop small { font-size: 12px; }
.ex-drop-has { border-style: solid; border-color: ${TP.teal}; background: #fff; }
.ex-clear { position: relative; z-index: 1; }
.ex-error { background: #FBEAE6; color: #A5432C; border-radius: 8px; padding: 8px 10px; font-size: 13px; margin-bottom: 10px; }
.ex-meta { font-size: 12px; color: ${TP.secondaryText}; margin-top: 2px; }
.ex-bill-btn { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
textarea.lc-input { font-family: inherit; }
.ex-viewer { position: fixed; inset: 0; background: rgba(10,30,50,.7); z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 20px; }
.ex-viewer-box { background: #fff; border-radius: 14px; max-width: 760px; width: 100%; max-height: 90vh; display: flex; flex-direction: column; overflow: hidden; }
.ex-viewer-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 14px; border-bottom: 1px solid ${TP.border}; }
.ex-viewer-body { overflow: auto; padding: 14px; display: flex; justify-content: center; }
.ex-viewer-body img { max-width: 100%; height: auto; }
.ex-viewer-body iframe { width: 100%; height: 70vh; border: 0; }
`;

export function ExpenseForm({ month, mode, onSaved, showToast }) {
  const [form, setForm] = useState({ ...EMPTY, date: maldivesToday() });
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const pickFile = (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > BILL_MAX_BYTES) { setError("The bill file is too big — 10 MB at most."); return; }
    setError("");
    setFile(f);
    setPreview(f.type.startsWith("image/") && f.type !== "image/heic" ? URL.createObjectURL(f) : "");
  };
  const clearFile = (e) => { e.preventDefault(); e.stopPropagation(); setFile(null); setPreview(""); };

  const dateMonth = form.date ? form.date.slice(0, 7) : "";
  const canSave = form.description.trim() && Number(form.amount) > 0 && !busy;

  const submit = async (e) => {
    e.preventDefault();
    if (!canSave) return;
    setBusy(true); setError("");
    try {
      // The expense counts in the month of its date; with no date, the month on screen.
      const saved = await saveExpense(dateMonth || month, form, file, mode);
      onSaved?.(saved, dateMonth || month);
      setForm({ ...EMPTY, date: form.date, paymentMethod: form.paymentMethod });
      setFile(null); setPreview("");
      showToast?.("Expense recorded");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="tp-card" style={{ marginBottom: "14px" }} onSubmit={submit}>
      <style>{CSS}</style>
      <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "15px", fontWeight: 600, marginBottom: "14px", color: TP.navy }}>
        <Receipt size={18} aria-hidden="true" /> Expense record <ModeBadge mode={mode} always />
      </div>
      <div className="ex-meta" style={{ marginBottom: "12px" }}>Saved as a {modeOf(mode).en.toLowerCase()} class expense. Switch Online / Physical at the top of Finance to record the other.</div>

      <div className="ex-section">Expense details</div>
      <label className="ex-label" htmlFor="ex-desc">What was it for? <span className="ex-req">*</span></label>
      <input id="ex-desc" className="lc-input" style={{ marginBottom: "10px" }} value={form.description} onChange={set("description")} placeholder="e.g. Printing exam papers for December" />

      <div className="lc-form-grid">
        <div>
          <label className="ex-label" htmlFor="ex-amount">Amount (MVR) <span className="ex-req">*</span></label>
          <input id="ex-amount" className="lc-input" type="number" inputMode="decimal" min="0" step="0.01" value={form.amount} onChange={set("amount")} placeholder="0.00" />
        </div>
        <div>
          <label className="ex-label" htmlFor="ex-date">Date paid</label>
          <input id="ex-date" className="lc-input" type="date" value={form.date} onChange={set("date")} />
        </div>
        <div>
          <label className="ex-label" htmlFor="ex-method">Paid by</label>
          <select id="ex-method" className="lc-input" value={form.paymentMethod} onChange={set("paymentMethod")}>
            {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        <div>
          <label className="ex-label" htmlFor="ex-paidto">Paid to (shop / person)</label>
          <input id="ex-paidto" className="lc-input" value={form.paidTo} onChange={set("paidTo")} placeholder="e.g. Novelty Bookshop" />
        </div>
      </div>

      <div className="ex-section">Bill</div>
      <label className={`ex-drop ${file ? "ex-drop-has" : ""}`}>
        <input type="file" accept={BILL_ACCEPT} onChange={pickFile} aria-label="Bill photo or PDF" />
        {preview ? <img src={preview} alt="Selected bill" /> : file ? <FileText size={28} aria-hidden="true" /> : <Upload size={28} aria-hidden="true" />}
        <strong>{file ? file.name : "Upload bill photo or PDF"}</strong>
        <small>{file ? "Tap to change" : "Photo of the receipt is fine · up to 10 MB"}</small>
        {file && <button type="button" className="lc-btn ex-clear" onClick={clearFile}>Remove file</button>}
      </label>

      <label className="ex-label" htmlFor="ex-notes">Notes</label>
      <textarea id="ex-notes" className="lc-input" rows={2} style={{ marginBottom: "12px", resize: "vertical" }} value={form.notes} onChange={set("notes")} placeholder="Anything else to remember about this expense" />

      {dateMonth && dateMonth !== month && (
        <div className="ex-meta" style={{ marginBottom: "10px" }}>This will be counted in the month of its date, not the month shown.</div>
      )}
      {error && <div className="ex-error" role="alert">{error}</div>}
      <button type="submit" className="lc-btn lc-btn-primary" disabled={!canSave}>{busy ? "Saving…" : "Save expense"}</button>
    </form>
  );
}

function BillViewer({ expense, onClose }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    billUrl(expense.billPath).then(setUrl).catch((e) => setError(e.message));
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expense.billPath]);
  return (
    <div className="ex-viewer" role="dialog" aria-modal="true" aria-label="Bill" onClick={onClose}>
      <div className="ex-viewer-box" onClick={(e) => e.stopPropagation()}>
        <div className="ex-viewer-head">
          <div>
            <div style={{ fontWeight: 600, color: TP.navy }}>{expense.description}</div>
            <div className="ex-meta">{fmtMoney(expense.amount)}{expense.paidTo ? ` · ${expense.paidTo}` : ""}</div>
          </div>
          <div style={{ display: "flex", gap: "6px" }}>
            {url && <a className="lc-btn ex-bill-btn" href={url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} aria-hidden="true" /> Open</a>}
            <button type="button" className="lc-btn" onClick={onClose} aria-label="Close"><X size={16} aria-hidden="true" /></button>
          </div>
        </div>
        <div className="ex-viewer-body">
          {error ? <div className="ex-error">{error}</div> : !url ? <div className="ex-meta">Loading…</div>
            : isPdf(expense.billPath) ? <iframe src={url} title="Bill PDF" /> : <img src={url} alt="Bill" />}
        </div>
      </div>
    </div>
  );
}

export function ExpenseList({ title, expenses, onRemove }) {
  const [viewing, setViewing] = useState(null);
  const remove = async (e) => {
    const ok = await confirmDialog({
      title: "Remove this expense?",
      message: `${e.description} — ${fmtMoney(e.amount)}${e.billPath ? ". Its bill file is deleted too." : ""}`,
      confirmLabel: "Remove", danger: true,
    });
    if (ok) onRemove(e);
  };
  return (
    <div className="tp-card">
      <style>{CSS}</style>
      <div style={{ fontSize: "15px", fontWeight: 600, marginBottom: "10px", color: TP.navy }}>{title}</div>
      {expenses.length === 0 ? (
        <div style={{ color: TP.secondaryText, fontSize: "14px" }}>No expenses logged for this month.</div>
      ) : (
        <div className="tp-table-wrap"><table className="tp-list-table">
          <thead><tr><th>Expense</th><th>Date</th><th>Amount</th><th>Bill</th><th></th></tr></thead>
          <tbody>
            {expenses.map((e) => (
              <tr key={e.id}>
                <td>
                  <div>{e.description}</div>
                  {(e.paidTo || e.paymentMethod) && (
                    <div className="ex-meta">{[e.paidTo, e.paymentMethod].filter(Boolean).join(" · ")}</div>
                  )}
                  {e.notes && <div className="ex-meta" style={{ fontStyle: "italic" }}>{e.notes}</div>}
                </td>
                <td style={{ whiteSpace: "nowrap" }}>{e.date || "—"}</td>
                <td style={{ whiteSpace: "nowrap" }}>{fmtMoney(e.amount)}</td>
                <td>
                  {e.billPath
                    ? <button type="button" className="lc-btn ex-bill-btn" onClick={() => setViewing(e)}><FileText size={14} aria-hidden="true" /> View bill</button>
                    : <span className="ex-meta">—</span>}
                </td>
                <td style={{ textAlign: "right" }}><button type="button" className="lc-btn lc-btn-danger" onClick={() => remove(e)}>Remove</button></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
      {viewing && <BillViewer expense={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}

// Expenses sent from the public form (aflaahqc.com/expense), waiting for the
// admin. Approve adds one to the class expenses of the month of its date
// (approve_expense_submission); Reject marks it rejected and deletes its bill.
// Table: 20261222_public_expense_form.sql.
const rowToSubmission = (r) => ({
  id: r.id,
  submittedBy: r.submitted_by,
  contact: r.contact,
  description: r.description,
  amount: r.amount,
  date: r.expense_date,
  paidTo: r.paid_to || "",
  paymentMethod: r.payment_method || "",
  billPath: r.bill_path,
  notes: r.notes || "",
  mode: normalMode(r.mode),
  createdAt: r.created_at,
});

export function SubmittedExpenses({ onApproved, showToast }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [modes, setModes] = useState({}); // id → the part the admin chose, if changed

  const load = async () => {
    const { data, error: err } = await supabase.from("expense_submissions").select("*").eq("status", "pending").order("created_at");
    if (err) { setRows([]); setError(/relation|does not exist|schema cache/i.test(err.message) ? "" : err.message); return; }
    setRows((data || []).map(rowToSubmission));
  };
  useEffect(() => { load(); }, []);

  const approve = async (s) => {
    setBusyId(s.id); setError("");
    const { data, error: err } = await supabase.rpc("approve_expense_submission", { p_id: s.id, p_mode: modes[s.id] || s.mode });
    setBusyId(null);
    if (err) { setError(err.message); return; }
    setRows((r) => r.filter((x) => x.id !== s.id));
    onApproved?.(rowToExpense(data), data.month);
    showToast?.("Expense approved and added");
  };

  const reject = async (s) => {
    const ok = await confirmDialog({
      title: "Reject this expense?",
      message: `${s.description} — ${fmtMoney(s.amount)}, sent by ${s.submittedBy}. It won't be added, and its bill file is deleted.`,
      confirmLabel: "Reject", danger: true,
    });
    if (!ok) return;
    setBusyId(s.id); setError("");
    const { error: err } = await supabase.from("expense_submissions").update({ status: "rejected", reviewed_at: new Date().toISOString() }).eq("id", s.id);
    if (!err) await supabase.storage.from(BILL_BUCKET).remove([s.billPath]);
    setBusyId(null);
    if (err) { setError(err.message); return; }
    setRows((r) => r.filter((x) => x.id !== s.id));
    showToast?.("Expense rejected");
  };

  if (rows === null || (rows.length === 0 && !error)) return null;
  return (
    <div className="tp-card" style={{ marginBottom: "14px", borderColor: TP.teal }}>
      <style>{CSS}</style>
      <div style={{ fontSize: "15px", fontWeight: 600, marginBottom: "4px", color: TP.navy }}>Sent from the expense form ({rows.length})</div>
      <div className="ex-meta" style={{ marginBottom: "12px" }}>Check each bill. Approving adds it to the expenses of the month it was paid.</div>
      {error && <div className="ex-error" role="alert">{error}</div>}
      {rows.map((s) => (
        <div key={s.id} style={{ border: `1px solid ${TP.border}`, borderRadius: "12px", padding: "12px", marginBottom: "10px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", alignItems: "baseline" }}>
            <div style={{ fontWeight: 600, color: TP.navy }}>{s.description}</div>
            <div style={{ fontWeight: 700, color: TP.navy, whiteSpace: "nowrap" }}>{fmtMoney(s.amount)}</div>
          </div>
          <div className="ex-meta">{[s.date, s.paidTo, s.paymentMethod].filter(Boolean).join(" · ")}</div>
          <div className="ex-meta">Sent by <strong>{s.submittedBy}</strong> · {s.contact}</div>
          <label className="ex-meta" style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "6px" }}>
            For
            <select className="lc-input" style={{ width: "auto", padding: "4px 8px", minHeight: 0, height: "32px" }} value={modes[s.id] || s.mode} onChange={(e) => setModes((m) => ({ ...m, [s.id]: e.target.value }))} aria-label="Online or physical class expense">
              {CLASS_MODES.map((m) => <option key={m.key} value={m.key}>{m.en} classes</option>)}
            </select>
          </label>
          {s.notes && <div className="ex-meta" style={{ fontStyle: "italic" }}>{s.notes}</div>}
          <div style={{ display: "flex", gap: "8px", marginTop: "10px", flexWrap: "wrap" }}>
            <button type="button" className="lc-btn ex-bill-btn" onClick={() => setViewing(s)}><FileText size={14} aria-hidden="true" /> View bill</button>
            <button type="button" className="lc-btn lc-btn-primary" disabled={busyId === s.id} onClick={() => approve(s)}>Approve</button>
            <button type="button" className="lc-btn lc-btn-danger" disabled={busyId === s.id} onClick={() => reject(s)}>Reject</button>
          </div>
        </div>
      ))}
      {viewing && <BillViewer expense={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}
