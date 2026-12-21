// Admin → Finance → Physical → Partnership: the physical classes' profit or
// loss for the month shared between the partners (60 / 40 profit, 50 / 50
// loss), and the loans the physical classes borrowed, with each partner's
// half of what is left to repay. Rules: src/partnership.js. Loans tables:
// 20261224_partnership_loans.sql.

import { useState, useEffect, useCallback } from "react";
import { Handshake, Plus, Trash2, Landmark, X } from "lucide-react";
import { supabase } from "../supabaseClient.js";
import { TP, monthLabel, fmtMoney } from "../shared.jsx";
import { maldivesToday } from "../dates.js";
import { confirmDialog } from "../ConfirmDialog.jsx";
import { PARTNERS, splitResult, loanBalance, loansTotal } from "../partnership.js";

const CSS = `
.pt-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: 12px; margin-bottom: 14px; }
.pt-partner { border: 1px solid ${TP.border}; border-radius: 14px; padding: 14px; background: #FFFFFF; }
.pt-partner b { display: block; font-size: 15px; color: ${TP.navy}; }
.pt-partner small { display: block; font-size: 12px; color: ${TP.secondaryText}; margin: 2px 0 8px; }
.pt-partner .pt-amt { font-size: 24px; font-weight: 700; }
.pt-head { display: flex; align-items: center; gap: 8px; font-size: 15px; font-weight: 600; color: ${TP.navy}; margin-bottom: 10px; }
.pt-note { font-size: 12px; color: ${TP.secondaryText}; margin-top: 10px; }
.pt-loan { border: 1px solid ${TP.border}; border-radius: 12px; padding: 12px; margin-bottom: 10px; }
.pt-loan-top { display: flex; justify-content: space-between; gap: 10px; align-items: baseline; flex-wrap: wrap; }
.pt-loan-top b { color: ${TP.navy}; }
.pt-meta { font-size: 12px; color: ${TP.secondaryText}; }
.pt-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: flex-end; margin-top: 10px; }
.pt-row label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: ${TP.secondaryText}; flex: 1 1 140px; }
.pt-error { background: #FBEAE6; color: #A5432C; border-radius: 8px; padding: 8px 10px; font-size: 13px; margin-bottom: 10px; }
`;

// result: the month's received-so-far figures for the physical classes
// ({ fees, otherIncome, salaries, expenses, profit }); estimated: the same
// if every active student pays.
export default function Partnership({ month, result, estimated, showToast }) {
  const shares = splitResult(result.profit);
  const estShares = splitResult(estimated.profit);
  const loss = result.profit < 0;
  return (
    <>
      <style>{CSS}</style>
      <div className="tp-card" style={{ marginBottom: "14px" }}>
        <div className="pt-head"><Handshake size={18} aria-hidden="true" /> Physical classes — {loss ? "loss" : "profit"} share for {monthLabel(month)}</div>
        <div className="tp-table-wrap"><table className="tp-list-table" style={{ marginBottom: "14px" }}>
          <tbody>
            <tr><td>Student fees received</td><td style={{ textAlign: "right" }}>{fmtMoney(result.fees)}</td></tr>
            <tr><td>Other income (registration fees …)</td><td style={{ textAlign: "right" }}>+ {fmtMoney(result.otherIncome)}</td></tr>
            <tr><td>Teacher salaries</td><td style={{ textAlign: "right" }}>− {fmtMoney(result.salaries)}</td></tr>
            <tr><td>Expenses</td><td style={{ textAlign: "right" }}>− {fmtMoney(result.expenses)}</td></tr>
            <tr style={{ fontWeight: 700 }}><td>{loss ? "Loss" : "Profit"}</td><td style={{ textAlign: "right", color: loss ? "#A5432C" : "#1E7A4C" }}>{fmtMoney(result.profit)}</td></tr>
          </tbody>
        </table></div>
        <div className="pt-grid">
          {shares.map((s) => (
            <div key={s.key} className="pt-partner">
              <b>{s.name}</b>
              <small>{s.percent}% of the {loss ? "loss" : "profit"}</small>
              <div className="pt-amt" style={{ color: s.amount < 0 ? "#A5432C" : TP.navy }}>{fmtMoney(s.amount)}</div>
              <div className="pt-meta">If every student pays: {fmtMoney(estShares.find((e) => e.key === s.key).amount)} ({estShares.find((e) => e.key === s.key).percent}%)</div>
            </div>
          ))}
        </div>
        <div className="pt-note">
          Profit is shared {PARTNERS.map((p) => `${p.profit}%`).join(" / ")} and a loss {PARTNERS.map((p) => `${p.loss}%`).join(" / ")} ({PARTNERS.map((p) => p.name.split(" ")[0]).join(" / ")}). Counts only physical classes, from fees received so far; teacher salaries include adjustments and bonuses. Loan repayments are not counted here — they are below.
        </div>
      </div>
      <Loans showToast={showToast} />
    </>
  );
}

const EMPTY_LOAN = { lender: "", description: "", amount: "", date: "" };

function Loans({ showToast }) {
  const [loans, setLoans] = useState(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(EMPTY_LOAN);
  const [paying, setPaying] = useState(null); // loan id with the repayment form open
  const [pay, setPay] = useState({ amount: "", date: "", note: "" });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from("partnership_loans")
      .select("*, repayments:partnership_loan_repayments(*)")
      .order("loan_date", { ascending: false });
    if (err) { setError(/relation|does not exist|schema cache/i.test(err.message) ? "The loans list isn't set up in the database yet." : err.message); setLoans([]); return; }
    setError("");
    setLoans((data || []).map((l) => ({ ...l, repayments: [...(l.repayments || [])].sort((a, b) => a.paid_date.localeCompare(b.paid_date)) })));
  }, []);
  useEffect(() => { load(); }, [load]);

  const addLoan = async (e) => {
    e.preventDefault();
    if (!form.lender.trim() || !(Number(form.amount) > 0)) { setError("Write who lent it and the amount."); return; }
    setBusy(true);
    const { error: err } = await supabase.from("partnership_loans").insert({
      lender: form.lender.trim(), description: form.description.trim() || null,
      amount: Number(form.amount), loan_date: form.date || maldivesToday(),
    });
    setBusy(false);
    if (err) { setError(`Couldn’t save the loan: ${err.message}`); return; }
    setForm(EMPTY_LOAN); setAdding(false); showToast?.("Loan added");
    load();
  };

  const addRepayment = async (e, loan) => {
    e.preventDefault();
    if (!(Number(pay.amount) > 0)) { setError("Write the amount repaid."); return; }
    setBusy(true);
    const { error: err } = await supabase.from("partnership_loan_repayments").insert({
      loan_id: loan.id, amount: Number(pay.amount), paid_date: pay.date || maldivesToday(), note: pay.note.trim() || null,
    });
    setBusy(false);
    if (err) { setError(`Couldn’t save the repayment: ${err.message}`); return; }
    setPaying(null); setPay({ amount: "", date: "", note: "" }); showToast?.("Repayment recorded");
    load();
  };

  const removeLoan = async (loan) => {
    if (!(await confirmDialog({ title: "Delete this loan?", message: `${loan.lender} — ${fmtMoney(loan.amount)}, with its ${loan.repayments.length} repayment${loan.repayments.length === 1 ? "" : "s"}.`, confirmLabel: "Delete" }))) return;
    const { error: err } = await supabase.from("partnership_loans").delete().eq("id", loan.id);
    if (err) { setError(err.message); return; }
    showToast?.("Loan deleted");
    load();
  };

  const removeRepayment = async (r) => {
    if (!(await confirmDialog({ title: "Delete this repayment?", message: `${fmtMoney(r.amount)} on ${r.paid_date}.`, confirmLabel: "Delete" }))) return;
    const { error: err } = await supabase.from("partnership_loan_repayments").delete().eq("id", r.id);
    if (err) { setError(err.message); return; }
    load();
  };

  const total = loansTotal(loans || []);

  return (
    <div className="tp-card">
      <div className="pt-head" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}><Landmark size={18} aria-hidden="true" /> Loans of the physical classes</span>
        {!adding && <button type="button" className="tp-btn-outline" onClick={() => { setAdding(true); setError(""); }}><Plus size={16} aria-hidden="true" /> Add loan</button>}
      </div>
      {error && <div className="pt-error" role="alert">{error}</div>}

      {adding && (
        <form className="pt-loan" onSubmit={addLoan} style={{ borderColor: TP.blue }}>
          <div className="pt-row" style={{ marginTop: 0 }}>
            <label>Lent by (bank / person)<input className="lc-input" value={form.lender} onChange={(e) => setForm((f) => ({ ...f, lender: e.target.value }))} maxLength={120} /></label>
            <label>Amount (MVR)<input className="lc-input" type="number" min="0" step="0.01" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} /></label>
            <label>Date<input className="lc-input" type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} /></label>
          </div>
          <div className="pt-row">
            <label>What for (optional)<input className="lc-input" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} maxLength={300} placeholder="e.g. Chairs and tables for the class room" /></label>
          </div>
          <div className="pt-row">
            <button type="submit" className="lc-btn lc-btn-primary" disabled={busy}>{busy ? "Saving…" : "Save loan"}</button>
            <button type="button" className="lc-btn" onClick={() => { setAdding(false); setForm(EMPTY_LOAN); }}>Cancel</button>
          </div>
        </form>
      )}

      {loans === null && <div className="pt-meta">Loading…</div>}
      {loans && loans.length === 0 && !adding && !error && <div className="pt-meta">No loans recorded.</div>}

      {(loans || []).map((loan) => {
        const b = loanBalance(loan);
        return (
          <div key={loan.id} className="pt-loan">
            <div className="pt-loan-top">
              <b>{loan.lender} · {fmtMoney(b.amount)}</b>
              <span style={{ fontWeight: 700, color: b.left > 0 ? "#A5432C" : "#1E7A4C" }}>{b.left > 0 ? `${fmtMoney(b.left)} left` : "Repaid"}</span>
            </div>
            <div className="pt-meta">{loan.loan_date}{loan.description ? ` · ${loan.description}` : ""} · repaid {fmtMoney(b.repaid)}</div>
            {b.left > 0 && <div className="pt-meta" style={{ marginTop: "4px" }}>Each owes: {b.shares.map((s) => `${s.name} ${fmtMoney(s.amount)}`).join(" · ")}</div>}
            {loan.repayments.length > 0 && (
              <div className="tp-table-wrap" style={{ marginTop: "8px" }}><table className="tp-list-table">
                <thead><tr><th>Repaid on</th><th>Amount</th><th>Note</th><th></th></tr></thead>
                <tbody>
                  {loan.repayments.map((r) => (
                    <tr key={r.id}>
                      <td>{r.paid_date}</td><td>{fmtMoney(r.amount)}</td><td>{r.note || "—"}</td>
                      <td style={{ textAlign: "right" }}><button type="button" className="lc-btn" onClick={() => removeRepayment(r)} aria-label="Delete repayment"><X size={14} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
            {paying === loan.id ? (
              <form onSubmit={(e) => addRepayment(e, loan)}>
                <div className="pt-row">
                  <label>Amount repaid<input className="lc-input" type="number" min="0" step="0.01" value={pay.amount} onChange={(e) => setPay((p) => ({ ...p, amount: e.target.value }))} /></label>
                  <label>Date<input className="lc-input" type="date" value={pay.date} onChange={(e) => setPay((p) => ({ ...p, date: e.target.value }))} /></label>
                  <label>Note (optional)<input className="lc-input" value={pay.note} onChange={(e) => setPay((p) => ({ ...p, note: e.target.value }))} maxLength={300} /></label>
                </div>
                <div className="pt-row">
                  <button type="submit" className="lc-btn lc-btn-primary" disabled={busy}>{busy ? "Saving…" : "Save repayment"}</button>
                  <button type="button" className="lc-btn" onClick={() => setPaying(null)}>Cancel</button>
                </div>
              </form>
            ) : (
              <div className="pt-row">
                {b.left > 0 && <button type="button" className="lc-btn lc-btn-primary" onClick={() => { setPaying(loan.id); setPay({ amount: "", date: "", note: "" }); setError(""); }}>Record repayment</button>}
                <button type="button" className="lc-btn lc-btn-danger" onClick={() => removeLoan(loan)}><Trash2 size={14} aria-hidden="true" /> Delete</button>
              </div>
            )}
          </div>
        );
      })}

      {loans && loans.length > 0 && (
        <div className="pt-grid" style={{ marginTop: "12px", marginBottom: 0 }}>
          <div className="pt-partner"><b>Still to repay</b><small>All loans · repaid {fmtMoney(total.repaid)} of {fmtMoney(total.amount)}</small><div className="pt-amt" style={{ color: total.left > 0 ? "#A5432C" : "#1E7A4C" }}>{fmtMoney(total.left)}</div></div>
          {total.shares.map((s) => (
            <div key={s.key} className="pt-partner"><b>{s.name}</b><small>Owes {s.percent}% of what is left</small><div className="pt-amt" style={{ color: TP.navy }}>{fmtMoney(s.amount)}</div></div>
          ))}
        </div>
      )}
    </div>
  );
}
