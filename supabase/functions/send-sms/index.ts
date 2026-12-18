// send-sms: sends the pending SMS of one notification through MessageOwl.
// Called from Admin → Notifications. Only admins may call it; the provider's
// API key lives in this function's secrets, never in the browser.
//
// Secrets (Supabase → Edge Functions → Secrets):
//   MESSAGEOWL_API_KEY    the MessageOwl access key
//   MESSAGEOWL_SENDER_ID  the approved sender name (e.g. "Aflaah")
//
// Body: { action: "status" }                      → is SMS set up?
//       { action: "send", notification_id: uuid } → send its pending SMS

import { createClient } from "jsr:@supabase/supabase-js@2";

const API_KEY = Deno.env.get("MESSAGEOWL_API_KEY") ?? "";
const SENDER_ID = Deno.env.get("MESSAGEOWL_SENDER_ID") ?? "";
// MessageOwl REST endpoint — confirm against the API details when they arrive.
const MESSAGEOWL_URL = Deno.env.get("MESSAGEOWL_URL") ?? "https://rest.msgowl.com/messages";
const BATCH_SIZE = 50;
const CLAIM_TIMEOUT_MS = 10 * 60 * 1000;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Maldives numbers are 7 digits; MessageOwl wants them with the 960 country code.
function normalizePhone(raw: string | null): string | null {
  const digits = (raw ?? "").replace(/\D/g, "").replace(/^00/, "");
  if (/^[379]\d{6}$/.test(digits)) return `960${digits}`;
  if (/^960[379]\d{6}$/.test(digits)) return digits;
  if (digits.length >= 8 && digits.length <= 15) return digits; // other international
  return null;
}

// MessageOwl answers 429 "Too many requests" (with retry_after, in seconds)
// when messages come too fast, which happens when every recipient has their
// own text (portal logins, reminders) and is sent on their own. So sends are
// spaced out, a 429 is waited out and tried again, and an empty balance (402)
// stops the run. A run stops after RUN_BUDGET_MS so the function isn't cut
// off; whatever is left goes back to "pending" for the next Send.
const GAP_MS = 700;
const MAX_TRIES = 6;
const MAX_WAIT_MS = 15_000;
const RUN_BUDGET_MS = 110_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type SendResult = { error: string | null; status: number; retryAfterMs: number };

async function sendBatch(numbers: string[], body: string): Promise<SendResult> {
  const res = await fetch(MESSAGEOWL_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `AccessKey ${API_KEY}` },
    body: JSON.stringify({ recipients: numbers.join(","), sender_id: SENDER_ID, body }),
  });
  if (res.ok) return { error: null, status: res.status, retryAfterMs: 0 };
  const text = await res.text().catch(() => "");
  let retryAfter = Number(res.headers.get("Retry-After"));
  if (!retryAfter) { try { retryAfter = Number(JSON.parse(text).retry_after); } catch { /* not JSON */ } }
  return { error: `MessageOwl ${res.status}: ${text.slice(0, 300)}`, status: res.status, retryAfterMs: (retryAfter || 2) * 1000 };
}

// MessageOwl refuses a message over 10 SMS parts (670 characters with any
// Dhivehi or other non-GSM letter, 1530 without). A longer message is cut into
// pieces that fit, at a blank line or line break where it can be, and the
// pieces are sent one after the other: the first 10 parts, then the rest.
const MAX_PARTS = 10;
const isUnicode = (t: string) => /[^\x0A\x0D\x20-\x7E£¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ¡ÄÖÑÜ§¿äöñüà€]/.test(t);
function splitSms(msg: string): string[] {
  const max = MAX_PARTS * (isUnicode(msg) ? 67 : 153);
  const pieces: string[] = [];
  let rest = msg.trim();
  while (rest.length > max) {
    const head = rest.slice(0, max);
    // Break at the last paragraph, then line, then space in the second half
    // of the piece; failing that, cut it where it is.
    let at = -1;
    for (const sep of ["\n\n", "\n", " "]) {
      const i = head.lastIndexOf(sep);
      if (i > max / 2) { at = i; break; }
    }
    if (at < 0) at = max;
    pieces.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) pieces.push(rest);
  return pieces;
}

// One batch, waiting out "Too many requests" between tries.
async function sendWithRetry(numbers: string[], body: string): Promise<SendResult> {
  let last: SendResult = { error: "Not sent", status: 0, retryAfterMs: 0 };
  for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
    // Only a 429 is tried again: after a network error the SMS may have gone.
    last = await sendBatch(numbers, body).catch((e) => ({ error: String(e), status: 0, retryAfterMs: 0 }));
    if (last.status !== 429) return last;
    if (attempt < MAX_TRIES) await sleep(Math.min(last.retryAfterMs + 500, MAX_WAIT_MS));
  }
  return last;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // Caller must be a signed-in admin.
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: { user } } = await admin.auth.getUser(jwt);
  if (!user) return json({ error: "Not signed in" }, 401);
  const { data: profile } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") return json({ error: "Admins only" }, 403);

  const { action, notification_id } = await req.json().catch(() => ({}));
  const configured = Boolean(API_KEY && SENDER_ID);

  if (action === "status") return json({ configured, provider: "MessageOwl", senderId: SENDER_ID || null });
  if (action !== "send" || !notification_id) return json({ error: "Unknown action" }, 400);
  if (!configured) return json({ configured: false, sent: 0, failed: 0 });

  const { data: note } = await admin.from("notifications").select("title, body").eq("id", notification_id).maybeSingle();
  if (!note) return json({ error: "Notification not found" }, 404);
  const text = note.title ? `${note.title}\n${note.body}` : note.body;

  // Claim the pending / failed rows by marking them "sending" in one update,
  // so a second click (or a second admin) at the same time finds nothing left
  // to send and nobody gets the SMS twice. Rows left "sending" for over 10
  // minutes (a send that was cut off) are claimed again.
  const stale = new Date(Date.now() - CLAIM_TIMEOUT_MS).toISOString();
  const { data: pending } = await admin.from("notification_recipients")
    .update({ sms_status: "sending", sms_error: null, sms_claimed_at: new Date().toISOString() })
    .eq("notification_id", notification_id)
    .or(`sms_status.in.(pending,failed),and(sms_status.eq.sending,sms_claimed_at.lt."${stale}")`)
    .select("id, phone, body");

  // A recipient's own wording (payment reminder, welcome) wins over the
  // shared text; recipients with the same text are sent together.
  const groups = new Map<string, { id: string; phone: string }[]>();
  const noPhone: string[] = [];
  for (const r of pending ?? []) {
    const phone = normalizePhone(r.phone);
    if (!phone) { noPhone.push(r.id); continue; }
    const msg = r.body || text;
    if (!groups.has(msg)) groups.set(msg, []);
    groups.get(msg)!.push({ id: r.id, phone });
  }
  if (noPhone.length) {
    await admin.from("notification_recipients").update({ sms_status: "no_phone", sms_error: "No valid phone number" }).in("id", noPhone);
  }

  const batches: { msg: string; ids: string[]; phones: string[] }[] = [];
  for (const [msg, valid] of groups) for (let i = 0; i < valid.length; i += BATCH_SIZE) {
    const batch = valid.slice(i, i + BATCH_SIZE);
    batches.push({ msg, ids: batch.map((b) => b.id), phones: [...new Set(batch.map((b) => b.phone))] });
  }

  const started = Date.now();
  let sent = 0, failed = 0, left = 0;
  for (let i = 0; i < batches.length; i++) {
    const rest = batches.slice(i).flatMap((b) => b.ids);
    // Out of time: hand the rest back as pending for the next Send.
    if (Date.now() - started > RUN_BUDGET_MS) {
      left = rest.length;
      await admin.from("notification_recipients").update({ sms_status: "pending", sms_claimed_at: null }).in("id", rest);
      break;
    }
    const { msg, ids, phones } = batches[i];
    if (i > 0) await sleep(GAP_MS);
    // A long message goes as more than one SMS, in order.
    const pieces = splitSms(msg);
    let error: string | null = null, status = 0;
    for (let p = 0; p < pieces.length; p++) {
      if (p > 0) await sleep(GAP_MS);
      ({ error, status } = await sendWithRetry(phones, pieces[p]));
      if (error) {
        if (p > 0) error = `Only the first ${p} of ${pieces.length} messages went. ${error}`;
        break;
      }
    }
    if (!error) {
      sent += ids.length;
      await admin.from("notification_recipients").update({ sms_status: "sent", sms_error: null, sms_sent_at: new Date().toISOString() }).in("id", ids);
    } else if (status === 402) {
      // No balance: nothing else will go through either.
      failed += rest.length;
      await admin.from("notification_recipients").update({ sms_status: "failed", sms_error: error }).in("id", rest);
      break;
    } else {
      failed += ids.length;
      await admin.from("notification_recipients").update({ sms_status: "failed", sms_error: error }).in("id", ids);
    }
  }
  return json({ configured: true, sent, failed, left, noPhone: noPhone.length });
});
