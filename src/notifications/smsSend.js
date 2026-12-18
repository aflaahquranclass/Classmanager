// Saving a notification with its recipients and sending its SMS (the
// `send-sms` Edge Function) and emails (the site's Worker at /api/email,
// Cloudflare Email Service). Shared by Admin → Notifications, the automatic
// welcome message when a student is added, and the welcome sent when a
// website registration is accepted.

import { supabase } from "../supabaseClient.js";
import { fillTemplate, welcomeSubject, DEFAULT_TEMPLATE_BODIES } from "./templates.js";

export async function loadTemplates() {
  const { data } = await supabase.from("sms_templates").select("key, body, auto_send");
  return Object.fromEntries((data || []).map((r) => [r.key, r]));
}

// Student names as corrected under Admin → Language: { "Ahmed": "އަޙްމަދު" }.
export async function loadDvNames() {
  const { data } = await supabase.from("report_translations").select("key, dv").like("key", "name:%");
  return Object.fromEntries((data || []).filter((r) => r.dv?.trim()).map((r) => [r.key.slice(5), r.dv]));
}

// Name rows from Admin → Language for checking names before a Dhivehi
// message: { [englishName]: { dv, verified } } — dv is the saved correction
// ("" = the automatic spelling), verified the Dhivehi spelling last confirmed.
export async function loadNameChecks() {
  const { data } = await supabase.from("report_translations").select("key, dv, verified_dv").like("key", "name:%");
  return Object.fromEntries((data || []).map((r) => [r.key.slice(5), { dv: r.dv || "", verified: r.verified_dv || "" }]));
}

// Confirms Dhivehi spellings of names: [{ name, dv, auto }] where auto is the
// automatic spelling (saved as "" when it's kept, like Admin → Language).
export async function confirmNames(rows) {
  const now = new Date().toISOString();
  const { error } = await supabase.from("report_translations").upsert(rows.map((r) => ({
    key: `name:${r.name.trim()}`, en: "", dv: r.dv === r.auto ? "" : r.dv,
    verified_dv: r.dv, verified_at: now, updated_at: now,
  })), { onConflict: "key" });
  return !error;
}

// Sends the notification's pending / failed SMS; returns a line for a toast.
export async function sendPendingSms(notificationId) {
  const { data, error } = await supabase.functions.invoke("send-sms", { body: { action: "send", notification_id: notificationId } });
  if (error) return "SMS couldn't be sent — try again from Notifications.";
  if (!data.configured) return "SMS saved as pending — it will send once MessageOwl is connected.";
  const bits = [`${data.sent} SMS sent`];
  if (data.failed) bits.push(`${data.failed} failed`);
  if (data.noPhone) bits.push(`${data.noPhone} without a number`);
  if (data.left) bits.push(`${data.left} still to send — press again`);
  return bits.join(", ") + ".";
}

// Portal login SMS that didn't go out (failed, e.g. no SMS balance, or still
// pending), for Students → "Resend login SMS". Only each student's newest
// login message counts: an older one holds a password that a newer login
// replaced, so it must never be sent. Returns
// { notificationIds, studentIds: Set, stale: [recipient ids] }.
export async function loadUnsentPortalLogins() {
  const { data, error } = await supabase.from("notifications")
    .select("id, created_at, notification_recipients(id, student_id, sms_status)")
    .eq("audience", "portal_login").eq("send_sms", true)
    .order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error(error.message);
  const seen = new Set(), studentIds = new Set(), notificationIds = new Set(), stale = [];
  for (const n of data || []) {
    for (const r of n.notification_recipients || []) {
      const unsent = r.sms_status === "failed" || r.sms_status === "pending";
      if (!r.student_id) continue;
      if (seen.has(r.student_id)) { if (unsent) stale.push(r.id); continue; }
      seen.add(r.student_id);
      if (unsent) { studentIds.add(r.student_id); notificationIds.add(n.id); }
    }
  }
  return { notificationIds: [...notificationIds], studentIds, stale };
}

// Sends those login SMS again, with the password each was made with (it still
// works: the login was made when the message was). Older messages whose
// password was replaced are set aside first so they never go out.
export async function resendUnsentPortalLogins(unsent) {
  if (unsent.stale.length) {
    await supabase.from("notification_recipients")
      .update({ sms_status: "none", sms_error: "A newer login was sent" }).in("id", unsent.stale);
  }
  let sent = 0, failed = 0, left = 0;
  for (const id of unsent.notificationIds) {
    const { data, error } = await supabase.functions.invoke("send-sms", { body: { action: "send", notification_id: id } });
    if (error || !data?.configured) return { ok: false, message: "SMS couldn't be sent. Please try again.", sent, failed };
    sent += data.sent || 0; failed += data.failed || 0; left += data.left || 0;
  }
  const bits = [`${sent} login SMS sent`];
  if (failed) bits.push(`${failed} failed (check the SMS balance)`);
  if (left) bits.push(`${left} still to send — press again`);
  return { ok: true, message: bits.join(", ") + ".", sent, failed, left };
}

async function callEmailWorker(payload) {
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch("/api/email", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token || ""}` },
    body: JSON.stringify(payload),
  });
  if (!res.ok || !(res.headers.get("Content-Type") || "").includes("json")) throw new Error(`Email service ${res.status}`);
  return res.json();
}

// { configured, from } | { error: true } (e.g. the local dev server, which has no Worker).
export async function loadEmailStatus() {
  try { return await callEmailWorker({ action: "status" }); } catch { return { error: true }; }
}

// Sends the notification's pending / failed emails; returns a line for a toast.
export async function sendPendingEmail(notificationId) {
  try {
    const data = await callEmailWorker({ action: "send", notification_id: notificationId });
    if (!data.configured) return "Email saved as pending — it will send once Cloudflare email is set up.";
    const bits = [`${data.sent} email${data.sent === 1 ? "" : "s"} sent`];
    if (data.failed) bits.push(`${data.failed} failed`);
    if (data.noEmail) bits.push(`${data.noEmail} without an email`);
    return bits.join(", ") + ".";
  } catch {
    return "Email saved as pending — the email service couldn't be reached.";
  }
}

// recipients: [{ student_id?, teacher_id?, user_id?, name, phone, email, body? }]
// Returns { ok, message }.
export async function createNotification({ title = "", body, audience, audienceLabel, inApp, sms, email = false, recipients }) {
  const { data: note, error } = await supabase.from("notifications").insert({
    title, body, audience, audience_label: audienceLabel, send_in_app: inApp, send_sms: sms, send_email: email,
  }).select("id").single();
  if (error) return { ok: false, message: "Couldn't send. Please try again." };

  const rows = recipients.map((r) => ({
    notification_id: note.id,
    student_id: r.student_id || null, teacher_id: r.teacher_id || null,
    user_id: inApp ? r.user_id || null : null, name: r.name, phone: r.phone || null,
    body: r.body || null, sms_status: sms ? "pending" : "none",
    email: r.email || null, email_status: email ? "pending" : "none",
  }));
  const { error: recErr } = await supabase.from("notification_recipients").insert(rows);
  if (recErr) {
    await supabase.from("notifications").delete().eq("id", note.id);
    return { ok: false, message: "Couldn't send. Please try again." };
  }
  // Phone notifications for in-app ones are sent by the database itself
  // (trigger push_new_notifications), so they go out from any screen.
  const [smsMsg, emailMsg] = await Promise.all([sms ? sendPendingSms(note.id) : "", email ? sendPendingEmail(note.id) : ""]);
  return { ok: true, id: note.id, message: [smsMsg, emailMsg].filter(Boolean).join(" ") };
}

// Once a message with a one-time password has gone out by SMS or email (and
// nothing is left to send), the password is masked in the saved copy so it
// isn't kept in the notification history. Still-pending messages keep it,
// since they need it when they're sent. passwords: one, or a list (Send).
const UNSENT = ["pending", "failed", "sending"];
export async function forgetPassword(notificationId, passwords) {
  const list = [].concat(passwords || []).filter(Boolean);
  if (!notificationId || !list.length) return;
  const { data: recs } = await supabase.from("notification_recipients")
    .select("id, body, sms_status, email_status").eq("notification_id", notificationId);
  if (!recs?.length) return;
  const done = recs.every((r) => !UNSENT.includes(r.sms_status) && !UNSENT.includes(r.email_status));
  const delivered = recs.some((r) => r.sms_status === "sent" || r.email_status === "sent");
  if (!done || !delivered) return;
  const has = (text) => list.some((p) => text?.includes(p));
  const mask = (text) => list.reduce((t, p) => t.split(p).join("••••••••"), text || "");
  await Promise.all(recs.filter((r) => has(r.body))
    .map((r) => supabase.from("notification_recipients").update({ body: mask(r.body) }).eq("id", r.id)));
  const { data: note } = await supabase.from("notifications").select("body").eq("id", notificationId).maybeSingle();
  if (has(note?.body)) await supabase.from("notifications").update({ body: mask(note.body) }).eq("id", notificationId);
}

// Welcome message for one student: SMS to their phone and email to their
// address, whichever they have. Returns { ok, message }.
export async function sendWelcome(student, teacherName, templateBody, dvNames) {
  const body = fillTemplate(templateBody, student, { teacherName, dvNames });
  return createNotification({
    title: welcomeSubject(templateBody), body, audience: "welcome", audienceLabel: `Welcome — ${student.name}`,
    inApp: false, sms: !!student.phone, email: !!student.email,
    recipients: [{ student_id: student.id, name: student.name, phone: student.phone, email: student.email, body }],
  });
}

// Student portal login details (Student ID + one-time password) for one
// student, by SMS and email if they have them. Returns { ok, message }.
export async function sendPortalLogin(student, password) {
  return sendPortalLoginTexts([{ student, password }]);
}

// The login message for one student with their one-time password, in the
// wording under Notifications → Templates → Student portal login.
export async function portalLoginText(student, password) {
  const tpl = (await loadTemplates()).portal_login?.body?.trim() || DEFAULT_TEMPLATE_BODIES.portal_login;
  return fillTemplate(tpl, student, { password, dvNames: await loadDvNames() });
}

// items: [{ student, password }] → one notification, SMS / email to each.
async function sendPortalLoginTexts(items) {
  const tpl = (await loadTemplates()).portal_login?.body?.trim() || DEFAULT_TEMPLATE_BODIES.portal_login;
  const dvNames = await loadDvNames();
  const recipients = items.map(({ student: s, password }) => ({
    student_id: s.id, name: s.name, phone: s.phone, email: s.email,
    body: fillTemplate(tpl, s, { password, dvNames }),
  }));
  const one = items.length === 1 ? items[0].student : null;
  const result = await createNotification({
    title: "Aflaah Student Portal login", body: tpl, audience: "portal_login",
    audienceLabel: one ? `Portal login — ${one.name}` : `Portal login — ${items.length} students`,
    inApp: false, sms: recipients.some((r) => r.phone), email: recipients.some((r) => r.email),
    recipients,
  });
  if (result.ok) await forgetPassword(result.id, items.map((i) => i.password));
  return result;
}

// One click from Students: gives each student a new one-time password (making
// their portal login if they have none — a student who already signs in gets
// their password replaced) and sends it by SMS / email.
// onProgress(done, total) while the logins are made.
// Returns { ok, message, sent: [student ids], failed: [names] }.
export async function issueAndSendPortalLogins(students, onProgress = () => {}) {
  const items = [], failed = [];
  let done = 0;
  const queue = [...students];
  const worker = async () => {
    for (let s = queue.shift(); s; s = queue.shift()) {
      const { data } = await supabase.functions.invoke("student-login", { body: { student_id: s.id } });
      // data.login: the Student ID they sign in with (another record's, for a
      // student in two classes).
      if (data?.password) items.push({ student: { ...s, studentCode: data.login || s.studentCode }, password: data.password });
      else failed.push(s.name);
      onProgress(++done, students.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, students.length) }, worker));
  if (!items.length) return { ok: false, message: "Couldn't make the logins. Nothing was sent.", failed };
  const res = await sendPortalLoginTexts(items);
  return { ...res, sent: items.map((i) => i.student.id), failed };
}

// Automatic welcome when a student is added, if the admin turned it on.
// Returns a toast line, or "" when nothing was sent.
export async function sendWelcomeOnAdd(student, teacherName) {
  if (!student.phone && !student.email) return "";
  const t = (await loadTemplates()).welcome;
  if (!t?.auto_send || !t.body.trim()) return "";
  const { ok, message } = await sendWelcome(student, teacherName, t.body, await loadDvNames());
  return ok ? `Welcome message: ${message}` : "Welcome message couldn't be sent.";
}

// Welcome for a student accepted from a website registration
// (Notifications → Message templates → Registration welcome, English or
// Dhivehi): the class they chose and its days, time and fee, and their
// student portal login if the message has {password}. The Student ID and
// one-time password only exist
// once the student is added, so the text keeps {student_id} and {password}
// for them; the admin can read and change the rest before accepting.
export const PASSWORD_TAG = "{password}";
export const STUDENT_ID_TAG = "{student_id}";
// lang: "en" or "dv" — which of the two Registration welcome templates.
export async function registrationWelcomeText(student, teacherName, lang = "en") {
  const key = lang === "dv" ? "registration_welcome_dv" : "registration_welcome";
  const [templates, dvNames] = await Promise.all([loadTemplates(), loadDvNames()]);
  const tpl = templates[key]?.body?.trim() || DEFAULT_TEMPLATE_BODIES[key];
  return fillTemplate(tpl, { ...student, studentCode: STUDENT_ID_TAG }, { teacherName, dvNames, password: PASSWORD_TAG, classType: student.classType });
}

// Sends the (possibly edited) welcome text to the accepted student — in the
// app, by SMS and by email, whichever they have. Returns { ok, message }.
export async function sendRegistrationWelcome(student, text, password) {
  const body = text.split(STUDENT_ID_TAG).join(student.studentCode || "").split(PASSWORD_TAG).join(password || "(ask the class office)");
  const title = /[\u0780-\u07BF]/.test(body) ? "އަފްލާޙް ޤުރްއާން ކްލާހަށް މަރުޙަބާ" : "Welcome to Aflaah Quran Class";
  const result = await createNotification({
    title, body, audience: "welcome", audienceLabel: `Welcome — ${student.name}`,
    inApp: !!student.userId, sms: !!student.phone, email: !!student.email,
    recipients: [{ student_id: student.id, user_id: student.userId, name: student.name, phone: student.phone, email: student.email, body }],
  });
  if (result.ok) await forgetPassword(result.id, password);
  return result;
}

// Exam message: each student in a scheduled exam gets their own date, time,
// examiner and part(s) (Notifications → Templates → Exam schedule), by SMS,
// email and in the student portal, whichever they have.
// items: [{ student, exam: { title, date, start, end, examiner, parts } }] — one per student.
// Returns { ok, message, sent: [student ids] }.
export async function sendExamMessages(items, examTitle) {
  const [templates, dvNames] = await Promise.all([loadTemplates(), loadDvNames()]);
  const tpl = templates.exam_schedule?.body?.trim() || DEFAULT_TEMPLATE_BODIES.exam_schedule;
  const reachable = items.filter(({ student: s }) => s.phone || s.email || s.userId);
  if (!reachable.length) return { ok: false, message: "None of these students has a phone, email or portal login.", sent: [] };
  const recipients = reachable.map(({ student: s, exam }) => ({
    student_id: s.id, user_id: s.userId, name: s.name, phone: s.phone, email: s.email,
    body: fillTemplate(tpl, s, { dvNames, exam: { ...exam, examinerDv: dvNames[exam.examiner] } }),
  }));
  const dv = /[ހ-޿]/.test(tpl);
  const result = await createNotification({
    title: dv ? "އިމްތިޙާނުގެ ތާވަލު" : `Exam schedule — ${examTitle}`, body: tpl, audience: "exam_schedule",
    audienceLabel: reachable.length === 1 ? `Exam — ${reachable[0].student.name}` : `Exam — ${examTitle} (${reachable.length} students)`,
    inApp: recipients.some((r) => r.user_id), sms: recipients.some((r) => r.phone), email: recipients.some((r) => r.email),
    recipients,
  });
  return { ...result, sent: result.ok ? reachable.map((i) => i.student.id) : [] };
}
