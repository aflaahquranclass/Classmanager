// Public expense form (aflaahqc.com/expense), in English. Anyone with the link
// (teachers, staff) can send an expense they paid for the class with a photo
// or PDF of the bill. No sign-in. It waits for the admin under Admin →
// Finance → Expenses & income; approving adds it to the class expenses.
// Table, bucket and rules: 20261222_public_expense_form.sql.

import { useState, useEffect } from "react";
import { CheckCircle2, Upload, FileText, Receipt, Send } from "lucide-react";
import { supabase } from "../supabaseClient.js";
import { shrinkSlip } from "../workshops/workshops.js";
import { PAYMENT_METHODS, BILL_BUCKET, BILL_ACCEPT, BILL_MAX_BYTES } from "../payments/expenses.js";
import { maldivesToday } from "../dates.js";
import { CLASS_MODES } from "../classModes.js";

const PICK_MAX_BYTES = 50 * 1024 * 1024; // big phone photos are shrunk first

const EMPTY = {
  submittedBy: "", contact: "", description: "", amount: "",
  date: "", paidTo: "", paymentMethod: "Cash", notes: "", mode: "",
};

const MESSAGES = {
  bill: "The bill couldn’t be uploaded. Check the file and try again.",
  bigBill: "The bill file is too big. Upload a photo or a smaller PDF (up to 20 MB).",
  noBill: "Please attach a photo or PDF of the bill.",
  busy: "Lots of expenses are being sent right now. Please try again in a little while.",
  invalid: "Please check the details and try again.",
  save: "The expense couldn’t be sent. Please try again.",
};

function fieldErrors(f, today) {
  const e = {};
  if (f.submittedBy.trim().length < 2) e.submittedBy = "Write your full name.";
  if (!/^[+0-9 -]{7,20}$/.test(f.contact.trim())) e.contact = "Write a valid phone / Viber number.";
  if (f.description.trim().length < 2) e.description = "Say what the expense was for.";
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(f.amount.trim()) || Number(f.amount) <= 0) e.amount = "Write the amount, e.g. 450 or 450.50.";
  if (!f.mode) e.mode = "Choose online or physical classes.";
  if (!f.date) e.date = "Choose the date it was paid.";
  else if (f.date > today) e.date = "The date can’t be in the future.";
  return e;
}

export async function submitExpense(form, picked) {
  const file = await shrinkSlip(picked);
  if (file.size > BILL_MAX_BYTES) throw new Error("bigBill");
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const path = `new/expense-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const up = await supabase.storage.from(BILL_BUCKET).upload(path, file, { contentType: file.type || undefined });
  if (up.error) throw new Error("bill");
  const { error } = await supabase.rpc("submit_expense", {
    p_expense: {
      submitted_by: form.submittedBy.trim(),
      contact: form.contact.trim(),
      description: form.description.trim(),
      amount: form.amount.trim(),
      expense_date: form.date,
      paid_to: form.paidTo.trim(),
      payment_method: form.paymentMethod,
      notes: form.notes.trim(),
      mode: form.mode,
    },
    p_bill_path: path,
  });
  if (error) {
    const m = error.message || "";
    if (/too many/.test(m)) throw new Error("busy");
    if (/not valid/.test(m)) throw new Error("invalid");
    if (/bill is missing/.test(m)) throw new Error("bill");
    throw new Error("save");
  }
}

function Field({ label, required, error, hint, children }) {
  return (
    <label className="xp-f">
      <span className="xp-l">{label}{required && <em aria-hidden="true"> *</em>}</span>
      {children}
      {hint && !error && <small className="xp-hint">{hint}</small>}
      {error && <span className="xp-err" role="alert">{error}</span>}
    </label>
  );
}

export default function ExpenseSubmitPage() {
  const today = maldivesToday();
  const [form, setForm] = useState({ ...EMPTY, date: today });
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => { document.title = "Expense form — Aflaah Quran Class"; }, []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setErrors((x) => ({ ...x, [k]: "" }));
    setError("");
  };

  const pickFile = (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > PICK_MAX_BYTES) { setErrors((x) => ({ ...x, bill: MESSAGES.bigBill })); return; }
    setErrors((x) => ({ ...x, bill: "" }));
    setFile(f);
    setPreview(f.type.startsWith("image/") && f.type !== "image/heic" ? URL.createObjectURL(f) : "");
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = fieldErrors(form, today);
    if (!file) errs.bill = MESSAGES.noBill;
    setErrors(errs);
    if (Object.keys(errs).length) {
      setError("Some details are missing — see the highlighted fields.");
      return;
    }
    setBusy(true); setError("");
    try {
      await submitExpense(form, file);
      setSent(true);
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(MESSAGES[err.message] || MESSAGES.save);
    } finally {
      setBusy(false);
    }
  };

  const again = () => {
    setForm((f) => ({ ...EMPTY, submittedBy: f.submittedBy, contact: f.contact, mode: f.mode, date: today }));
    setFile(null); setPreview(""); setErrors({}); setError(""); setSent(false);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="xp">
      <style>{CSS}</style>
      <header className="xp-hero">
        <img className="xp-logo" src="/images/logo-full-white.png" alt="Aflaah Quran Class" />
        <div className="xp-hero-icon" aria-hidden="true"><Receipt size={26} /></div>
        <h1>Expense form</h1>
        <p>Paid for something for the class? Send the details and a photo of the bill. The admin will check it and add it to the class accounts.</p>
      </header>

      <main className="xp-card">
        {sent ? (
          <div className="xp-done">
            <CheckCircle2 size={48} aria-hidden="true" />
            <h2>Expense sent</h2>
            <p>Thank you! The admin will check your bill and add it to the class expenses.</p>
            <button type="button" className="xp-btn" onClick={again}>Send another expense</button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
            <h2 className="xp-sec"><span>1</span> Your details</h2>
            <div className="xp-grid">
              <Field label="Your name" required error={errors.submittedBy}>
                <input className="xp-in" value={form.submittedBy} onChange={set("submittedBy")} autoComplete="name" placeholder="Full name" />
              </Field>
              <Field label="Phone / Viber number" required error={errors.contact}>
                <input className="xp-in" type="tel" inputMode="tel" value={form.contact} onChange={set("contact")} autoComplete="tel" placeholder="e.g. 7771234" />
              </Field>
            </div>

            <h2 className="xp-sec"><span>2</span> Expense details</h2>
            <div className="xp-f">
              <span className="xp-l">Which classes was it for?<em aria-hidden="true"> *</em></span>
              <div className="xp-modes" role="radiogroup" aria-label="Which classes was it for?">
                {CLASS_MODES.map((m) => (
                  <button key={m.key} type="button" role="radio" aria-checked={form.mode === m.key} className={`xp-mode ${form.mode === m.key ? "on" : ""}`}
                    onClick={() => { setForm((f) => ({ ...f, mode: m.key })); setErrors((x) => ({ ...x, mode: "" })); setError(""); }}>
                    {m.en} classes
                  </button>
                ))}
              </div>
              {errors.mode && <span className="xp-err" role="alert">{errors.mode}</span>}
            </div>
            <Field label="What was it for?" required error={errors.description}>
              <input className="xp-in" value={form.description} onChange={set("description")} placeholder="e.g. Printing exam papers for December" />
            </Field>
            <div className="xp-grid">
              <Field label="Amount (MVR)" required error={errors.amount}>
                <input className="xp-in" inputMode="decimal" value={form.amount} onChange={set("amount")} placeholder="0.00" />
              </Field>
              <Field label="Date paid" required error={errors.date}>
                <input className="xp-in" type="date" max={today} value={form.date} onChange={set("date")} />
              </Field>
              <Field label="Paid by">
                <select className="xp-in" value={form.paymentMethod} onChange={set("paymentMethod")}>
                  {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </Field>
              <Field label="Paid to (shop / person)">
                <input className="xp-in" value={form.paidTo} onChange={set("paidTo")} placeholder="e.g. Novelty Bookshop" />
              </Field>
            </div>

            <h2 className="xp-sec"><span>3</span> Bill</h2>
            <label className={`xp-drop ${file ? "xp-drop-has" : ""} ${errors.bill ? "xp-drop-err" : ""}`}>
              <input type="file" accept={BILL_ACCEPT} onChange={pickFile} aria-label="Bill photo or PDF" />
              {preview ? <img src={preview} alt="Selected bill" /> : file ? <FileText size={30} aria-hidden="true" /> : <Upload size={30} aria-hidden="true" />}
              <strong>{file ? file.name : "Upload bill photo or PDF *"}</strong>
              <small>{file ? "Tap to change" : "A clear photo of the receipt is fine"}</small>
            </label>
            {errors.bill && <span className="xp-err xp-err-block" role="alert">{errors.bill}</span>}

            <Field label="Notes">
              <textarea className="xp-in" rows={3} value={form.notes} onChange={set("notes")} placeholder="Anything else the admin should know" />
            </Field>

            {error && <div className="xp-alert" role="alert">{error}</div>}
            <button type="submit" className="xp-btn xp-btn-wide" disabled={busy}>
              {busy ? "Sending…" : <><Send size={18} aria-hidden="true" /> Send expense</>}
            </button>
          </form>
        )}
      </main>
      <footer className="xp-foot">© {today.slice(0, 4)} Aflaah Quran Class</footer>
    </div>
  );
}

const CSS = `
body { margin: 0; background: #EEF6FA; }
.xp { min-height: 100vh; background: #EEF6FA; font-family: Inter, system-ui, -apple-system, "Segoe UI", sans-serif; color: #123B67; padding-bottom: 32px; }
.xp * { box-sizing: border-box; }
.xp-hero { background: linear-gradient(135deg, #0D4F85, #0A94B1); color: #fff; text-align: center; padding: 28px 20px 84px; }
.xp-logo { display: block; height: 54px; margin: 0 auto 18px; }
.xp-hero-icon { width: 52px; height: 52px; border-radius: 16px; background: rgba(255,255,255,.16); display: inline-flex; align-items: center; justify-content: center; margin-bottom: 10px; }
.xp-hero h1 { margin: 0 0 8px; font-size: 28px; font-weight: 700; letter-spacing: -.01em; }
.xp-hero p { margin: 0 auto; max-width: 520px; font-size: 15px; line-height: 1.55; opacity: .92; }
.xp-card { position: relative; max-width: 640px; margin: -60px auto 0; background: #fff; border: 1px solid #C7DDF4; border-radius: 20px; padding: 24px; box-shadow: 0 14px 40px rgba(18,59,103,.10); }
@media (max-width: 560px) { .xp-card { margin: -60px 12px 0; padding: 18px; } }
.xp-sec { display: flex; align-items: center; gap: 10px; font-size: 16px; font-weight: 700; margin: 8px 0 14px; color: #123B67; }
.xp-sec:not(:first-child) { margin-top: 24px; padding-top: 20px; border-top: 1px solid #E4EFF9; }
.xp-sec span { width: 26px; height: 26px; border-radius: 50%; background: linear-gradient(135deg, #0D4F85, #0A94B1); color: #fff; font-size: 13px; display: inline-flex; align-items: center; justify-content: center; }
.xp-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0 14px; }
@media (max-width: 560px) { .xp-grid { grid-template-columns: 1fr; } }
.xp-f { display: flex; flex-direction: column; gap: 6px; margin-bottom: 14px; }
.xp-l { font-size: 13px; font-weight: 600; color: #123B67; }
.xp-l em { color: #A5432C; font-style: normal; }
.xp-modes { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.xp-mode { border: 1.5px solid #C7DDF4; border-radius: 12px; padding: 12px; font: inherit; font-size: 15px; font-weight: 600; color: #123B67; background: #F8FBFE; cursor: pointer; }
.xp-mode.on { border-color: #0A94B1; background: #E3F4F8; box-shadow: 0 0 0 3px rgba(10,148,177,.18); }
.xp-in { width: 100%; border: 1px solid #C7DDF4; border-radius: 12px; padding: 11px 12px; font-size: 16px; font-family: inherit; color: #123B67; background: #F8FBFE; transition: border-color .15s, box-shadow .15s; }
.xp-in:focus { outline: none; border-color: #0A94B1; box-shadow: 0 0 0 3px rgba(10,148,177,.18); background: #fff; }
textarea.xp-in { resize: vertical; }
.xp-hint { font-size: 12px; color: #567493; }
.xp-err { font-size: 12.5px; color: #A5432C; }
.xp-err-block { display: block; margin: -8px 0 14px; }
.xp-drop { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; text-align: center; border: 2px dashed #C7DDF4; border-radius: 14px; background: #F4F9FD; padding: 22px 14px; cursor: pointer; color: #567493; margin-bottom: 14px; transition: border-color .15s; }
.xp-drop:hover { border-color: #0A94B1; }
.xp-drop input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.xp-drop img { max-height: 180px; max-width: 100%; border-radius: 10px; object-fit: contain; }
.xp-drop strong { color: #123B67; font-size: 15px; word-break: break-all; }
.xp-drop small { font-size: 12.5px; }
.xp-drop-has { border-style: solid; border-color: #0A94B1; background: #fff; }
.xp-drop-err { border-color: #A5432C; }
.xp-alert { background: #FBEAE6; color: #A5432C; border-radius: 12px; padding: 10px 12px; font-size: 14px; margin-bottom: 14px; }
.xp-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; border: 0; border-radius: 12px; padding: 13px 22px; font-size: 16px; font-weight: 600; font-family: inherit; color: #fff; background: linear-gradient(135deg, #0D4F85, #0A94B1); cursor: pointer; box-shadow: 0 8px 20px rgba(13,79,133,.25); }
.xp-btn:disabled { opacity: .6; cursor: default; }
.xp-btn-wide { width: 100%; }
.xp-done { text-align: center; padding: 18px 6px; color: #1E6B45; }
.xp-done h2 { color: #123B67; margin: 12px 0 6px; font-size: 22px; }
.xp-done p { color: #567493; margin: 0 0 20px; line-height: 1.5; }
.xp-foot { text-align: center; color: #567493; font-size: 12px; margin-top: 22px; }
`;
