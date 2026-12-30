// The physical-class partner's pages: view only. Everything comes from one
// database function, partner_overview(), which gives the physical classes
// only (plus the number of students and teachers in both parts); the partner
// can't read or change any table.
import { useState, useEffect, useCallback, useMemo } from "react";
import { LayoutDashboard, Wallet, Layers, UserPlus, Users, GraduationCap, RotateCw, CheckCircle2 } from "lucide-react";
import { supabase } from "../supabaseClient.js";
import { TP, monthLabel, shiftMonth, fmtMoney } from "../shared.jsx";
import { maldivesMonth } from "../dates.js";
import { monthSummary, openingMonth, PHYSICAL_START_MONTH } from "./partnerData.js";

const PARTNER_SECTIONS = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { key: "unpaid", label: "Unpaid students", icon: Wallet },
  { key: "classes", label: "Physical classes", icon: Layers },
  { key: "registrations", label: "Registrations", icon: UserPlus },
];

const RED = "#A8381F";
const GREEN = "#3B6D11";
const STATUS = { pending: "Waiting", waitlist: "Waiting list", accepted: "Accepted", rejected: "Rejected" };
const day = (iso) => new Intl.DateTimeFormat("en-GB", { timeZone: "Indian/Maldives", day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));

function MonthPicker({ month, setMonth }) {
  const first = month <= PHYSICAL_START_MONTH;
  const btn = { width: "44px", padding: 0, justifyContent: "center" };
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
      <button type="button" className="tp-btn-outline" style={{ ...btn, opacity: first ? 0.4 : 1 }} disabled={first} onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month">‹</button>
      <span style={{ fontSize: "14px", fontWeight: 600, color: TP.navy, minWidth: "120px", textAlign: "center" }} aria-live="polite">{monthLabel(month)}</span>
      <button type="button" className="tp-btn-outline" style={btn} onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month">›</button>
    </div>
  );
}

function CountCard({ icon: Icon, label, counts }) {
  return (
    <div className="lc-stat-card">
      <div className="lc-stat-icon" style={{ background: "#E6F1FB" }}><Icon size={22} color={TP.navy} aria-hidden="true" /></div>
      <div>
        <div className="lc-stat-value">{counts.total}</div>
        <div className="lc-stat-label">{label}</div>
        <div className="lc-stat-label">Online {counts.online} · Physical {counts.physical}</div>
      </div>
    </div>
  );
}

function Money({ label, value, color }) {
  return (
    <div>
      <div style={{ fontSize: "13px", color: TP.secondaryText, marginBottom: "4px" }}>{label}</div>
      <div style={{ fontSize: "20px", fontWeight: 600, color }}>{fmtMoney(value)}</div>
    </div>
  );
}

function Table({ head, children }) {
  return (
    <div className="tp-table-wrap"><table className="tp-list-table">
      <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </table></div>
  );
}

const card = { marginBottom: "18px" };
const cardTitle = { fontSize: "15px", fontWeight: 600, color: TP.navy, marginBottom: "12px" };
const empty = { fontSize: "14px", color: TP.secondaryText };

export default function PartnerPortal({ section }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pickedMonth, setMonth] = useState(null);

  const load = useCallback(async () => {
    setBusy(true);
    const { data: next, error: err } = await supabase.rpc("partner_overview");
    setBusy(false);
    setError(!!err);
    if (!err) setData(next);
  }, []);
  useEffect(() => { load(); }, [load]);

  const month = pickedMonth || (data ? openingMonth(data, maldivesMonth()) : maldivesMonth());
  const sum = useMemo(() => (data ? monthSummary(data, month) : null), [data, month]);

  const current = PARTNER_SECTIONS.find((s) => s.key === section) || PARTNER_SECTIONS[0];
  const Icon = current.icon;
  const picker = <MonthPicker month={month} setMonth={setMonth} />;

  return (
    <div>
      <div className="tp-header">
        <div className="tp-title-group">
          <span className="tp-title-icon" aria-hidden="true"><Icon size={22} /></span>
          <h1 className="tp-title">{current.label}</h1>
        </div>
        <div className="tp-actions" style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          {data && (current.key === "dashboard" || current.key === "unpaid") && picker}
          <button type="button" className="tp-btn-outline" onClick={load} disabled={busy}><RotateCw size={16} aria-hidden="true" /> {busy ? "Loading…" : "Refresh"}</button>
        </div>
      </div>

      {error && <div className="tp-card" role="alert" style={{ ...card, color: RED }}>Couldn’t load the latest details. Tap Refresh to try again.</div>}
      {!data && !error && <div className="lc-loading-row"><span className="lc-spinner"></span>Loading…</div>}

      {data && current.key === "dashboard" && (
        <>
          <div className="lc-grid-3">
            <CountCard icon={Users} label="Total students" counts={data.counts.students} />
            <CountCard icon={GraduationCap} label="Total teachers" counts={data.counts.teachers} />
          </div>
          <div className="tp-card" style={card}>
            <div style={cardTitle}>Physical classes fees — {monthLabel(month)}</div>
            <div className="lc-grid-3" style={{ marginBottom: 0 }}>
              <Money label="Expected" value={sum.expected} color={TP.navy} />
              <Money label="Received" value={sum.received} color={GREEN} />
              <Money label="Pending" value={sum.pending} color={RED} />
            </div>
          </div>
          <div className="tp-card" style={card}>
            <div style={cardTitle}>Physical classes now</div>
            <div style={{ fontSize: "14px", color: TP.navy, lineHeight: 1.8 }}>
              <div>{data.classes.length} classes, {data.students.length} students</div>
              <div>{sum.unpaid.length} of {sum.students.length} students unpaid for {monthLabel(month)}</div>
              <div>{data.registrations.filter((r) => r.status === "pending").length} new registrations waiting, {data.registrations.filter((r) => r.status === "waitlist").length} on the waiting list</div>
            </div>
          </div>
        </>
      )}

      {data && current.key === "unpaid" && (
        <div className="tp-card" style={card}>
          <div style={cardTitle}>Physical students who haven’t paid — {monthLabel(month)} ({sum.unpaid.length})</div>
          {sum.unpaid.length === 0 ? (
            <div style={{ ...empty, display: "flex", alignItems: "center", gap: "8px" }}><CheckCircle2 size={16} aria-hidden="true" />{sum.students.length ? "Everyone has paid for this month." : "No fees are due for this month."}</div>
          ) : (
            <Table head={["Student", "Student ID", "Class", "Phone", "Fee due"]}>
              {sum.unpaid.map((s) => (
                <tr key={s.id}><td>{s.name}</td><td>{s.code}</td><td>{s.className}</td><td>{s.phone || "—"}</td><td style={{ color: RED, fontWeight: 600 }}>{fmtMoney(s.fee)}</td></tr>
              ))}
            </Table>
          )}
        </div>
      )}

      {data && current.key === "classes" && (data.classes.length === 0 ? <div className="tp-card" style={empty}>No physical classes yet.</div> : data.classes.map((c) => {
        const list = data.students.filter((s) => s.classId === c.id);
        return (
          <div key={c.id} className="tp-card" style={card}>
            <div style={{ ...cardTitle, marginBottom: "4px" }}>{c.name}</div>
            <div style={{ fontSize: "13px", color: TP.secondaryText, marginBottom: "12px" }}>
              {[(c.days || []).join(", "), [c.startTime, c.endTime].filter(Boolean).join("–"), c.teacher || "No teacher yet", `${list.length} student${list.length === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
            </div>
            {list.length > 0 && (
              <Table head={["Student", "Student ID", "Phone", "Fees from"]}>
                {list.map((s) => <tr key={s.id}><td>{s.name}</td><td>{s.code}</td><td>{s.phone || "—"}</td><td>{s.joinedMonth ? monthLabel(s.joinedMonth) : "—"}</td></tr>)}
              </Table>
            )}
          </div>
        );
      }))}

      {data && current.key === "registrations" && (
        <div className="tp-card" style={card}>
          <div style={cardTitle}>Physical class registrations ({data.registrations.length})</div>
          {data.registrations.length === 0 ? <div style={empty}>No registrations yet.</div> : (
            <Table head={["Name", "Age", "Island", "Class", "Sent", "Status"]}>
              {data.registrations.map((r) => (
                <tr key={r.id}><td>{r.name}</td><td>{r.age}</td><td>{r.island}</td><td>{r.classLabel}</td><td>{day(r.createdAt)}</td><td>{STATUS[r.status] || r.status}</td></tr>
              ))}
            </Table>
          )}
        </div>
      )}
    </div>
  );
}
