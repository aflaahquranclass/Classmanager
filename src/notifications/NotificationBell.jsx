// In-app inbox for teachers and students: a bell with an unread count that
// opens the notifications the admin sent them (Admin → Notifications), and
// the switch for getting them as phone notifications (push.js).
// Row-level security only returns the signed-in user's own rows.

import { useState, useEffect, useRef } from "react";
import { Bell, X, Smartphone } from "lucide-react";
import { supabase } from "../supabaseClient.js";
import { TP } from "../shared.jsx";
import { THAANA_FONT, loadThaanaFont } from "../exams/reportStrings.js";
import { hasThaana } from "./thaanaKeyboard.js";
import { usePortalLang } from "../portalLang.jsx";
import { pushState, enablePush, disablePush, refreshPush, clearAppBadge, INSTALL_GUIDE_URL } from "./push.js";

const PUSH_TEXT = {
  off: "Get these on your phone, even when the app is closed.",
  on: "Phone notifications are on for this device.",
  blocked: "Notifications are blocked. Allow them for this site in your phone's settings, then reopen the app.",
  install: "On iPhone, add this app to your Home Screen first, then turn on notifications here.",
  unsupported: "This browser can't show phone notifications. Install the app to get them.",
};

const REFRESH_MS = 2 * 60 * 1000;

// One inbox for the page. A portal can show the bell twice (the sidebar on
// a computer, the bottom bar on a phone); both read this, so the inbox is
// fetched once per refresh, not once per bell. It is refreshed every
// REFRESH_MS while the app is on screen, and when it comes back on screen.
const inbox = { items: [], listeners: new Set(), running: null, timer: 0 };
const setInbox = (next) => {
  inbox.items = typeof next === "function" ? next(inbox.items) : next;
  for (const fn of inbox.listeners) fn(inbox.items);
};
function fetchInbox() {
  if (inbox.running) return inbox.running;
  inbox.running = (async () => {
    // The signed-in user from this device's saved session: no request to the
    // sign-in server (getUser() would ask it every time).
    const { data: { session } } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    if (!userId) return;
    const { data, error } = await supabase
      .from("notification_recipients")
      .select("id, body, read_at, created_at, notifications!inner(title, body, send_in_app)")
      .eq("user_id", userId)
      .eq("notifications.send_in_app", true)
      .order("created_at", { ascending: false })
      .limit(50);
    if (!error) setInbox(data || []);
  })().catch(() => {}).finally(() => { inbox.running = null; });
  return inbox.running;
}
const onScreen = () => { if (document.visibilityState === "visible") fetchInbox(); };
function useInbox() {
  const [items, setItems] = useState(inbox.items);
  useEffect(() => {
    inbox.listeners.add(setItems);
    if (inbox.listeners.size === 1) {
      fetchInbox();
      inbox.timer = window.setInterval(onScreen, REFRESH_MS);
      document.addEventListener("visibilitychange", onScreen);
    }
    return () => {
      inbox.listeners.delete(setItems);
      if (!inbox.listeners.size) {
        window.clearInterval(inbox.timer);
        document.removeEventListener("visibilitychange", onScreen);
        inbox.items = []; // signed out: don't show the last user's inbox to the next
      }
    };
  }, []);
  return [items, setInbox, fetchInbox];
}

function fmtWhen(iso, t, date) {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d) / 60000);
  if (mins < 1) return t("Just now");
  if (mins < 60) return t("{n} min ago", { n: mins });
  if (mins < 24 * 60) return t("{n} h ago", { n: Math.round(mins / 60) });
  return date(d);
}

// className styles the trigger button; `onDark` gives it the translucent
// look used on the portal's blue gradient (sidebar / mobile bar). `tab`
// draws it as a tab of the phone's bottom bar ("Alerts"), with the inbox
// opening above it.
export function NotificationBell({ className = "", onDark = false, tab = false }) {
  const { t, date } = usePortalLang();
  const [items, setItems, load] = useInbox();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null); // panel's { top, left }, under the bell
  const panelRef = useRef(null);
  const buttonRef = useRef(null);

  const [push, setPush] = useState(null); // see PUSH_TEXT; null while checking
  const [pushBusy, setPushBusy] = useState(false);
  useEffect(() => {
    pushState().then(setPush).catch(() => setPush("unsupported"));
    refreshPush();
    // Tapping a phone notification while the app is open: show the inbox.
    const onMsg = (e) => { if (e.data?.type === "notification-open") { load(); clearAppBadge(); } };
    navigator.serviceWorker?.addEventListener("message", onMsg);
    return () => navigator.serviceWorker?.removeEventListener("message", onMsg);
  }, [load]);

  const togglePush = async () => {
    setPushBusy(true);
    try { setPush(await (push === "on" ? disablePush() : enablePush())); } catch { setPush(await pushState().catch(() => "unsupported")); }
    setPushBusy(false);
  };

  useEffect(() => { loadThaanaFont(); }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") { setOpen(false); buttonRef.current?.focus(); } };
    const onClick = (e) => {
      if (!panelRef.current?.contains(e.target) && !buttonRef.current?.contains(e.target)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("mousedown", onClick); };
  }, [open]);

  const unread = items.filter((i) => !i.read_at).length;

  const toggle = async () => {
    const next = !open;
    if (next) {
      const r = buttonRef.current.getBoundingClientRect();
      const width = Math.min(380, window.innerWidth - 32);
      const left = Math.max(16, Math.min(r.left, window.innerWidth - width - 16));
      setPos(tab ? { bottom: window.innerHeight - r.top + 8, left } : { top: r.bottom + 8, left });
    }
    setOpen(next);
    if (next) clearAppBadge();
    if (next && unread) {
      // Still highlighted as new while open; marked read in the database now.
      const ids = items.filter((i) => !i.read_at).map((i) => i.id);
      await supabase.rpc("mark_notifications_read", { p_ids: ids });
      setItems((cur) => cur.map((i) => (ids.includes(i.id) ? { ...i, read_at: new Date().toISOString(), wasUnread: true } : i)));
    }
  };

  return (
    <>
      <style>{`
        .nb-trigger { position: relative; }
        .nb-on-dark { flex: none; width: 38px; height: 38px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.32); background: rgba(255,255,255,0.14); color: #FFFFFF; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; }
        .nb-on-dark:hover { background: rgba(255,255,255,0.24); }
        .nb-on-dark:focus-visible { outline: 2px solid #FFFFFF; outline-offset: 2px; }
        .nb-trigger:not(.nb-on-dark):focus-visible { outline: 2px solid ${TP.blue}; outline-offset: 2px; }
        .nb-count { position: absolute; top: -4px; right: -4px; min-width: 18px; height: 18px; padding: 0 5px; box-sizing: border-box; border-radius: 999px; background: #E5484D; color: #FFFFFF; font-size: 11px; font-weight: 700; line-height: 18px; text-align: center; font-variant-numeric: tabular-nums; }
        .nb-panel { position: fixed; z-index: 70; width: 380px; max-width: calc(100vw - 32px); max-height: min(70vh, 560px); display: flex; flex-direction: column; background: #FFFFFF; border: 1px solid ${TP.border}; border-radius: 18px; box-shadow: 0 18px 50px rgba(18,59,103,0.22); overflow: hidden; text-align: left; }
        .nb-head { display: flex; align-items: center; justify-content: space-between; padding: 14px 16px; border-bottom: 1px solid #E3EEF8; font-weight: 700; color: ${TP.navy}; font-size: 15px; }
        .nb-close { border: none; background: none; color: ${TP.secondaryText}; cursor: pointer; padding: 6px; display: flex; border-radius: 8px; }
        .nb-close:focus-visible { outline: 2px solid ${TP.blue}; }
        .nb-list { overflow-y: auto; overscroll-behavior: contain; }
        .nb-item { padding: 12px 16px; border-top: 1px solid #F0F5FA; }
        .nb-item:first-child { border-top: none; }
        .nb-item-new { background: #F3F9FD; }
        .nb-dv { font-family: ${THAANA_FONT}; line-height: 1.8; }
        .nb-item-title { font-weight: 600; font-size: 14px; color: #1B2733; display: flex; align-items: center; gap: 6px; }
        .nb-dot { width: 8px; height: 8px; border-radius: 50%; background: ${TP.blue}; flex: none; }
        .nb-item-body { unicode-bidi: plaintext; text-align: start; font-size: 14px; color: #33475B; white-space: pre-wrap; margin-top: 2px; line-height: 1.45; overflow-wrap: anywhere; }
        .nb-item-when { font-size: 12px; color: ${TP.secondaryText}; margin-top: 4px; }
        .nb-push { display: flex; align-items: center; gap: 10px; padding: 10px 16px; background: #F3F9FD; border-bottom: 1px solid #E3EEF8; font-size: 13px; color: #33475B; line-height: 1.4; }
        .nb-push svg { flex: none; color: ${TP.blue}; }
        .nb-push span { flex: 1; }
        .nb-push-btn { flex: none; border: none; border-radius: 8px; padding: 7px 12px; font: inherit; font-weight: 600; cursor: pointer; background: ${TP.blue}; color: #FFFFFF; text-decoration: none; white-space: nowrap; }
        .nb-push-btn.nb-push-off { background: #FFFFFF; color: ${TP.navy}; border: 1px solid ${TP.border}; }
        .nb-push-btn:disabled { opacity: .6; cursor: default; }
        .nb-push-btn:focus-visible { outline: 2px solid ${TP.blue}; outline-offset: 2px; }
        .nb-empty { padding: 28px 16px; text-align: center; color: ${TP.secondaryText}; font-size: 14px; }
      `}</style>
      <button
        ref={buttonRef}
        type="button"
        className={`nb-trigger no-print ${onDark ? "nb-on-dark" : ""} ${tab ? "mtb-tab" : ""} ${className}`}
        aria-label={unread ? t("Notifications, {n} unread", { n: unread }) : t("Notifications")}
        aria-expanded={open}
        onClick={toggle}
      >
        {tab ? (
          <>
            <span className="mtb-ic"><Bell size={22} aria-hidden="true" />{unread > 0 && <span className="nb-count" aria-hidden="true">{unread > 9 ? "9+" : unread}</span>}</span>
            {t("Alerts")}
          </>
        ) : (
          <>
            <Bell size={18} aria-hidden="true" />
            {unread > 0 && <span className="nb-count" aria-hidden="true">{unread > 9 ? "9+" : unread}</span>}
          </>
        )}
      </button>
      {open && (
        <div ref={panelRef} className="nb-panel" role="dialog" aria-label={t("Notifications")} style={pos || undefined}>
          <div className="nb-head">
            {t("Notifications")}
            <button type="button" className="nb-close" aria-label={t("Close notifications")} onClick={() => setOpen(false)}><X size={18} aria-hidden="true" /></button>
          </div>
          {push && (
            <div className="nb-push">
              <Smartphone size={18} aria-hidden="true" />
              <span>{t(PUSH_TEXT[push])}</span>
              {(push === "off" || push === "on") && (
                <button type="button" className={`nb-push-btn ${push === "on" ? "nb-push-off" : ""}`} disabled={pushBusy} onClick={togglePush}>
                  {push === "on" ? t("Turn off") : t("Turn on")}
                </button>
              )}
              {(push === "install" || push === "unsupported" || push === "blocked") && (
                <a className="nb-push-btn" href={INSTALL_GUIDE_URL} target="_blank" rel="noreferrer">{t("How to")}</a>
              )}
            </div>
          )}
          <div className="nb-list">
            {!items.length ? <div className="nb-empty">{t("No notifications yet.")}</div> : items.map((i) => {
              const isNew = !i.read_at || i.wasUnread;
              const n = { ...i.notifications, body: i.body || i.notifications.body };
              return (
                <div key={i.id} className={`nb-item ${isNew ? "nb-item-new" : ""}`}>
                  {n.title && <div className={`nb-item-title ${hasThaana(n.title) ? "nb-dv" : ""}`} dir="auto">{isNew && <span className="nb-dot" aria-label={t("New")} />}{n.title}</div>}
                  <div className={`nb-item-body ${hasThaana(n.body) ? "nb-dv" : ""}`} dir="auto">{!n.title && isNew && <span className="nb-dot" aria-label={t("New")} style={{ display: "inline-block", marginRight: "6px" }} />}{n.body}</div>
                  <div className="nb-item-when">{fmtWhen(i.created_at, t, date)}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
