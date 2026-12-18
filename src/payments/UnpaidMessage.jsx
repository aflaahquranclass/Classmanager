// Finance → "Message unpaid": the admin writes one message and it goes by SMS
// (and to the student app, for those with a login) to every student who
// hasn't paid the month's fee. {name}, {fee}, {month}, … are filled in per
// student. The wording is kept as the payment reminder template
// (Notifications → Templates), so it's already there next time.

import { useState, useEffect, useMemo, useRef } from "react";
import { Send, X, Smartphone, Bell } from "lucide-react";
import { supabase } from "../supabaseClient.js";
import { TP, monthLabel, fmtMoney } from "../shared.jsx";
import { confirmDialog } from "../ConfirmDialog.jsx";
import { THAANA_FONT } from "../exams/reportStrings.js";
import { thaanaChange, hasThaana } from "../notifications/thaanaKeyboard.js";
import { PLACEHOLDER_LABELS, DEFAULT_TEMPLATE_BODIES, fillTemplate, smsParts, SMS_MAX_PARTS, smsMaxChars, reminderSubject } from "../notifications/templates.js";
import { loadTemplates, loadDvNames, createNotification } from "../notifications/smsSend.js";

const PLACEHOLDERS = ["name", "student_id", "month", "fee", "class"];

// students: the month's unpaid students. teachers: for {teacher}.
export default function UnpaidMessage({ students, teachers, monthKey, onClose, showToast }) {
  const [body, setBody] = useState(null); // null while the saved wording loads
  const [dhivehi, setDhivehi] = useState(false);
  const [dvNames, setDvNames] = useState({});
  const [skip, setSkip] = useState({}); // student id → true when unticked
  const [bySms, setBySms] = useState(true);
  const [inApp, setInApp] = useState(true);
  const [sending, setSending] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    loadTemplates().then((t) => {
      const saved = t.payment_reminder?.body?.trim() || DEFAULT_TEMPLATE_BODIES.payment_reminder;
      setBody(saved);
      setDhivehi(hasThaana(saved));
    });
    loadDvNames().then(setDvNames);
  }, []);

  const sorted = useMemo(() => [...students].sort((a, b) => a.name.localeCompare(b.name)), [students]);
  const reachable = (s) => (bySms && s.phone) || (inApp && s.userId);
  const selected = sorted.filter((s) => reachable(s) && !skip[s.id]);
  const text = body || "";
  const fill = (s) => fillTemplate(text, s, { teacherName: teachers.find((t) => t.id === s.teacherId)?.name || "", monthKey, dvNames });
  const preview = selected[0] ? fill(selected[0]) : text;
  const parts = smsParts(preview);
  // The longest SMS once each student's name, class and fee are filled in.
  // Over MessageOwl's limit it goes as two (or more) SMS: the first 10 parts,
  // then the rest (send-sms splits it).
  const longest = bySms ? selected.filter((s) => s.phone).reduce((best, s) => {
    const t = fill(s);
    return t.length > (best?.text.length || 0) ? { name: s.name, text: t } : best;
  }, null) : null;
  const longestParts = longest ? smsParts(longest.text) : 0;
  const tooLong = longestParts > SMS_MAX_PARTS;

  const insert = (key) => {
    const el = ref.current;
    const tag = `{${key}}`;
    const at = el ? el.selectionStart : text.length;
    const end = el ? el.selectionEnd : text.length;
    setBody(text.slice(0, at) + tag + text.slice(end));
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(at + tag.length, at + tag.length); });
  };

  const send = async () => {
    if (!selected.length || !text.trim()) return;
    const smsCount = bySms ? selected.filter((s) => s.phone).length : 0;
    const appCount = inApp ? selected.filter((s) => s.userId).length : 0;
    const how = [smsCount && `${smsCount} by SMS`, appCount && `${appCount} in the student app`].filter(Boolean).join(", ");
    if (!(await confirmDialog({
      title: `Send this message to ${selected.length} unpaid student${selected.length === 1 ? "" : "s"}?`,
      message: `About the ${monthLabel(monthKey)} fee — ${how}.`,
      confirmLabel: "Send", danger: false,
    }))) return;
    setSending(true);
    // Keep the wording for next time (it's also the payment reminder template).
    await supabase.from("sms_templates").upsert({ key: "payment_reminder", body: text, updated_at: new Date().toISOString() }, { onConflict: "key" });
    const res = await createNotification({
      title: reminderSubject(text, monthLabel(monthKey)),
      body: text, audience: "payment_reminder", audienceLabel: `Payment reminder — ${monthLabel(monthKey)}`,
      inApp, sms: bySms, email: false,
      recipients: selected.map((s) => ({ student_id: s.id, user_id: s.userId, name: s.name, phone: s.phone, email: s.email, body: fill(s) })),
    });
    setSending(false);
    showToast(res.ok ? `Message sent to ${selected.length} unpaid student${selected.length === 1 ? "" : "s"}. ${res.message}` : res.message);
    if (res.ok) onClose();
  };

  return (
    <div className="lc-modal-backdrop" onClick={() => !sending && onClose()}>
      <div className="lc-modal-sheet um-sheet" role="dialog" aria-modal="true" aria-labelledby="um-title" onClick={(e) => e.stopPropagation()}>
        <style>{`
          .um-sheet { max-width: 640px !important; }
          .um-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; margin-bottom: 12px; }
          .um-title { font-size: 18px; font-weight: 700; color: ${TP.navy}; margin: 0; }
          .um-sub { font-size: 13px; color: ${TP.secondaryText}; margin-top: 2px; }
          .um-label { display: flex; justify-content: space-between; align-items: center; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: ${TP.secondaryText}; margin: 14px 0 6px; }
          .um-switch { display: inline-flex; border: 1px solid ${TP.border}; border-radius: 999px; overflow: hidden; }
          .um-switch button { border: none; background: #fff; padding: 4px 12px; font: inherit; font-size: 12px; font-weight: 600; color: ${TP.navy}; cursor: pointer; text-transform: none; letter-spacing: 0; }
          .um-switch button[aria-pressed="true"] { background: linear-gradient(90deg, ${TP.blue}, ${TP.teal}); color: #fff; }
          .um-text { width: 100%; box-sizing: border-box; min-height: 140px; resize: vertical; font: inherit; font-size: 14px; line-height: 1.5; }
          .um-text.um-dv { font-family: ${THAANA_FONT}; line-height: 1.9; font-size: 16px; }
          .um-chips { display: flex; flex-wrap: wrap; gap: 6px; }
          .um-chip { border: 1px solid ${TP.border}; background: #fff; color: ${TP.navy}; border-radius: 999px; padding: 5px 12px; min-height: 32px; font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
          .um-chip:hover { background: #F3F9FD; }
          .um-preview { unicode-bidi: plaintext; text-align: start; white-space: pre-wrap; font-size: 14px; color: #1B2733; background: #F7FBFE; border-radius: 10px; padding: 10px 12px; line-height: 1.6; }
          .um-meta { font-size: 12px; color: ${TP.secondaryText}; margin-top: 4px; }
          .um-people { max-height: 220px; overflow: auto; border: 1px solid ${TP.border}; border-radius: 12px; }
          .um-person { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-top: 1px solid #E3EEF8; font-size: 14px; cursor: pointer; }
          .um-person:first-child { border-top: none; }
          .um-person small { display: block; font-size: 12px; color: ${TP.secondaryText}; }
          .um-ways { display: flex; gap: 8px; flex-wrap: wrap; }
          .um-way { flex: 1 1 200px; display: flex; align-items: center; gap: 10px; padding: 10px 12px; border: 1px solid ${TP.border}; border-radius: 12px; cursor: pointer; font-size: 14px; }
          .um-way small { display: block; font-size: 12px; color: ${TP.secondaryText}; }
          .um-link { border: none; background: none; color: ${TP.blue}; font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; padding: 0; text-transform: none; letter-spacing: 0; }
        `}</style>

        <div className="um-head">
          <div>
            <h2 id="um-title" className="um-title">Message unpaid students</h2>
            <div className="um-sub">{sorted.length} student{sorted.length === 1 ? " hasn't" : "s haven't"} paid for {monthLabel(monthKey)}</div>
          </div>
          <button type="button" className="lc-btn" aria-label="Close" onClick={onClose} disabled={sending}><X size={16} aria-hidden="true" /></button>
        </div>

        {body === null ? (
          <div className="lc-loading-row"><span className="lc-spinner"></span>Loading…</div>
        ) : (
          <>
            <label className="um-label" htmlFor="um-message">
              <span>Your message</span>
              <span className="um-switch" role="group" aria-label="Message language">
                <button type="button" aria-pressed={!dhivehi} onClick={() => setDhivehi(false)}>English</button>
                <button type="button" lang="dv" aria-pressed={dhivehi} onClick={() => setDhivehi(true)} style={{ fontFamily: THAANA_FONT }}>ދިވެހި</button>
              </span>
            </label>
            <textarea
              id="um-message"
              ref={ref}
              className={`lc-input um-text ${dhivehi ? "um-dv" : ""}`}
              dir={dhivehi ? "rtl" : "auto"}
              lang={dhivehi ? "dv" : undefined}
              placeholder={dhivehi ? "" : "Write the message here…"}
              value={text}
              onChange={(e) => thaanaChange(e, text, setBody, dhivehi)}
              autoFocus
            />
            {dhivehi && <div className="um-meta" style={{ fontFamily: THAANA_FONT }}>Phonetic typing — k → ކ, a → ަ, S → ށ</div>}

            <div className="um-label"><span>Add each student's details</span></div>
            <div className="um-chips">
              {PLACEHOLDERS.map((p) => (
                <button key={p} type="button" className="um-chip" onClick={() => insert(p)}>{PLACEHOLDER_LABELS[p]}</button>
              ))}
            </div>

            {text.trim() && (
              <>
                <div className="um-label"><span>Preview{selected[0] ? ` — ${selected[0].name}` : ""}</span></div>
                <div className="um-preview" dir="auto" style={hasThaana(preview) ? { fontFamily: THAANA_FONT, lineHeight: 1.9 } : undefined}>{preview}</div>
                <div className="um-meta">{preview.length} characters · {parts} SMS part{parts === 1 ? "" : "s"}</div>
                {tooLong && (
                  <div className="um-meta" style={{ color: "#b54708", fontWeight: 600 }}>
                    Longer than one SMS ({SMS_MAX_PARTS} parts, {smsMaxChars(longest.text)} characters): {longest.name}'s is {longest.text.length} characters, so it goes as two messages, the second right after the first. Shorten it by {longest.text.length - smsMaxChars(longest.text)} characters to send it as one.
                  </div>
                )}
              </>
            )}

            <div className="um-label">
              <span>To · {selected.length} of {sorted.length}</span>
              <span style={{ display: "inline-flex", gap: "8px" }}>
                <button type="button" className="um-link" onClick={() => setSkip({})}>All</button>
                <button type="button" className="um-link" onClick={() => setSkip(Object.fromEntries(sorted.map((s) => [s.id, true])))}>None</button>
              </span>
            </div>
            <div className="um-people">
              {sorted.map((s) => (
                <label key={s.id} className="um-person" style={!reachable(s) ? { cursor: "default", opacity: 0.55 } : undefined}>
                  <input type="checkbox" disabled={!reachable(s)} checked={!!reachable(s) && !skip[s.id]} onChange={(e) => setSkip((cur) => ({ ...cur, [s.id]: !e.target.checked }))} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    {s.name}
                    <small>{[s.className, s.phone || "no phone", s.userId ? "app" : ""].filter(Boolean).join(" · ")}</small>
                  </span>
                  <span style={{ fontSize: "13px", fontWeight: 600, color: TP.navy, whiteSpace: "nowrap" }}>{fmtMoney(s.fee)}</span>
                </label>
              ))}
            </div>

            <div className="um-label"><span>Send by</span></div>
            <div className="um-ways">
              <label className="um-way">
                <input type="checkbox" checked={bySms} onChange={(e) => setBySms(e.target.checked)} />
                <Smartphone size={18} aria-hidden="true" color={TP.blue} />
                <span>SMS<small>{sorted.filter((s) => s.phone).length} have a phone number</small></span>
              </label>
              <label className="um-way">
                <input type="checkbox" checked={inApp} onChange={(e) => setInApp(e.target.checked)} />
                <Bell size={18} aria-hidden="true" color={TP.blue} />
                <span>Student app<small>{sorted.filter((s) => s.userId).length} have a login</small></span>
              </label>
            </div>

            <button type="button" className="tp-btn-gradient" style={{ width: "100%", justifyContent: "center", marginTop: "16px" }} disabled={!selected.length || !text.trim() || sending} onClick={send}>
              <Send size={16} aria-hidden="true" />{sending ? "Sending…" : !text.trim() ? "Write a message first" : `Send to ${selected.length}`}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
