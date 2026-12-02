// The Students Portal's language: English or Dhivehi (ދިވެހި). The student's
// choice is kept in this browser; ?lang=dv or ?lang=en in the address picks one
// directly (Admin → Language's "Open the portal in Dhivehi" link uses it).
//
// Wording: t("English text", vars). The English is the key: every phrase is
// listed in portalStrings.js with its Dhivehi, and the admin's corrections
// (Admin → Language → Student portal) are saved in site_translations under
// "app:" + the English and win over those defaults. A phrase that isn't listed
// shows in English. {name} placeholders are filled in from vars.
//
// Components shared with the teacher screens use usePortalLang() too: outside
// the portal there is no provider, so they get English.

import { createContext, useContext, useState, useEffect, useMemo, useCallback } from "react";
import { supabase } from "./supabaseClient.js";
import { PORTAL_DV } from "./portalStrings.js";

const KEY = "aqc-portal-lang";
const LANGS = ["en", "dv"];
export const PORTAL_KEY_PREFIX = "app:";

function initialLang() {
  const fromUrl = new URLSearchParams(window.location.search).get("lang");
  if (LANGS.includes(fromUrl)) {
    try { localStorage.setItem(KEY, fromUrl); } catch { /* not kept */ }
    return fromUrl;
  }
  try {
    const stored = localStorage.getItem(KEY);
    if (LANGS.includes(stored)) return stored;
  } catch { /* storage blocked: English */ }
  return "en";
}

// The admin's corrections: { english: dhivehi }. {} if they can't be read.
export async function loadPortalOverrides() {
  const { data, error } = await supabase.from("site_translations").select("key, dv").like("key", `${PORTAL_KEY_PREFIX}%`);
  if (error || !data) return {};
  return Object.fromEntries(data.filter((r) => r.dv && r.dv.trim()).map((r) => [r.key.slice(PORTAL_KEY_PREFIX.length), r.dv]));
}

const fill = (text, vars, wrap) => text.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? wrap(String(vars[name])) : m));

export function portalTranslator(lang, overrides = {}) {
  if (lang !== "dv") return (en, vars = {}) => fill(en, vars, (v) => v);
  // Each filled-in value is isolated, so a surah name or "45 – 46" keeps its
  // own order inside the right-to-left sentence.
  return (en, vars = {}) => fill(overrides[en] || PORTAL_DV[en] || en, vars, (v) => `⁨${v}⁩`);
}

// Text made by the Quran helpers ("p. 45 – 46", "2 pages 5 lines", "Juz 3",
// "Ayah 197 – 210") with its words in Dhivehi.
function quranWords(t) {
  const swaps = [
    [/\bp\. /g, `${t("page")} `],
    [/\bPages\b|\bpages\b/g, t("pages")],
    [/\bPage\b|\bpage\b/g, t("page")],
    [/\blines\b/g, t("lines")],
    [/\bline\b/g, t("line")],
    [/\bJuz'?(?=\s|$)/g, t("Juz")],
    [/\bAyah\b/g, t("Ayah")],
  ];
  return (s) => (s == null ? s : swaps.reduce((out, [re, to]) => out.replace(re, to), String(s)));
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const STYLES = {
  dmy: { day: "numeric", month: "short", year: "numeric" },
  dm: { day: "numeric", month: "short" },
  wdm: { weekday: "short", day: "numeric", month: "short" },
  wdmy: { weekday: "short", day: "numeric", month: "short", year: "numeric" },
  w: { weekday: "long" },
};
// date("2026-12-02" | Date | ISO time, style). A plain day ("2026-12-02") is
// that day wherever the phone is; a time is shown in the phone's own day.
function dateFormatter(lang, t) {
  return (d, style = "dmy") => {
    if (!d) return "";
    const dayOnly = typeof d === "string" && d.length === 10;
    const when = dayOnly ? new Date(`${d}T00:00:00Z`) : new Date(d);
    const opts = STYLES[style] || STYLES.dmy;
    if (lang !== "dv") return when.toLocaleDateString("en-GB", { ...opts, ...(dayOnly ? { timeZone: "UTC" } : {}) });
    const get = (utc, local) => (dayOnly ? when[utc]() : when[local]());
    const parts = [];
    if (opts.weekday) parts.push(t(DAYS[get("getUTCDay", "getDay")]));
    if (opts.day) parts.push(get("getUTCDate", "getDate"));
    if (opts.month) parts.push(t(MONTHS[get("getUTCMonth", "getMonth")]));
    if (opts.year) parts.push(get("getUTCFullYear", "getFullYear"));
    return opts.weekday && opts.day ? `${parts[0]}، ${parts.slice(1).join(" ")}` : parts.join(" ");
  };
}

function makeValue(lang, setLang, overrides) {
  const t = portalTranslator(lang, overrides);
  const date = dateFormatter(lang, t);
  return {
    lang,
    setLang,
    dv: lang === "dv",
    t,
    // Quran helper text ("p. 45 – 46") in the portal's language.
    q: lang === "dv" ? quranWords(t) : (s) => s,
    date,
    // "2026-11" → "November 2026"
    month: (key) => { const [y, m] = key.split("-").map(Number); return `${t(MONTHS[m - 1])} ${y}`; },
  };
}

const PortalLangContext = createContext(makeValue("en", () => {}, {}));
export const usePortalLang = () => useContext(PortalLangContext);

let overridesCache = null;

export function PortalLangProvider({ children }) {
  const [lang, setLangState] = useState(initialLang);
  const [overrides, setOverrides] = useState(overridesCache || {});
  const setLang = useCallback((next) => {
    setLangState(next);
    try { localStorage.setItem(KEY, next); } catch { /* not kept */ }
  }, []);
  useEffect(() => {
    if (lang !== "dv" || overridesCache) return;
    loadPortalOverrides().then((o) => { overridesCache = o; setOverrides(o); });
  }, [lang]);
  useEffect(() => {
    document.documentElement.lang = lang;
    return () => { document.documentElement.lang = "en"; };
  }, [lang]);
  const value = useMemo(() => makeValue(lang, setLang, overrides), [lang, setLang, overrides]);
  return <PortalLangContext.Provider value={value}>{children}</PortalLangContext.Provider>;
}

// Wraps a part of the portal: right to left with the Dhivehi fonts in Dhivehi.
export function PortalDir({ children, className = "" }) {
  const { dv } = usePortalLang();
  return (
    <div className={`${dv ? "pl-dv" : "pl-en"} ${className}`} lang={dv ? "dv" : "en"} dir={dv ? "rtl" : "ltr"}>
      <style>{SWITCH_CSS}</style>
      {dv && <style>{DV_CSS}</style>}
      {children}
    </div>
  );
}

// "ދިވެހި" in English, "English" in Dhivehi.
export function PortalLangSwitch({ className = "", onDark = false }) {
  const { lang, setLang } = usePortalLang();
  const next = lang === "dv" ? "en" : "dv";
  return (
    <button type="button" className={`pl-switch ${onDark ? "pl-switch-dark" : ""} ${className}`} lang={next} dir={next === "dv" ? "rtl" : "ltr"}
      onClick={() => setLang(next)} aria-label={next === "dv" ? "ދިވެހިން ބައްލަވާ (View in Dhivehi)" : "View in English"}>
      {next === "dv" ? "ދިވެހި" : "English"}
    </button>
  );
}

const SWITCH_CSS = `
  @font-face { font-family: "Faruma"; src: url("/fonts/A_Faruma.ttf"); font-display: swap; unicode-range: U+0780-07BF, U+060C, U+061B, U+061F, U+FDF2; }
  .pl-switch { display: inline-flex; align-items: center; justify-content: center; min-height: 38px; padding: 0 16px; border-radius: 999px; border: 1px solid #C7DDF4;
    background: #FFFFFF; color: #123B67; font: 600 15px/1 Faruma, Inter, system-ui, sans-serif; cursor: pointer; white-space: nowrap; }
  .pl-switch:hover { background: #F3F8FD; }
  .pl-switch:focus-visible { outline: 2px solid #176FD1; outline-offset: 2px; }
  .pl-switch-dark { background: rgba(255,255,255,0.12); border-color: rgba(255,255,255,0.35); color: #FFFFFF; }
  .pl-switch-dark:hover { background: rgba(255,255,255,0.2); }
`;

// Dhivehi: Faruma for text (Thaana letters only, so English and Arabic keep
// their own fonts), MV Aammu FK for the big headings, and the layout mirrored.
// The Mushaf and its page controls stay as printed (next page on the left).
const DV_CSS = `
  @font-face { font-family: "Faruma"; src: url("/fonts/A_Faruma.ttf"); font-display: swap; unicode-range: U+0780-07BF, U+060C, U+061B, U+061F, U+FDF2; }
  @font-face { font-family: "Aammu"; src: url("/fonts/MV_AammuFK_Regular.ttf"); font-display: swap; unicode-range: U+0780-07BF, U+060C, U+061B, U+061F, U+FDF2; }
  html[lang="dv"] .mf-full, .pl-dv, .pl-dv .sp-page, .pl-dv .sp-shell, .pl-dv .tp-shell, .pl-dv .auth, .pl-dv .mc-pop, .pl-dv .tp-title { font-family: Faruma, Inter, ui-sans-serif, system-ui, sans-serif; }
  .pl-dv :is(.auth-brand-main h1, .auth-card h2, .sp-name, .hz-h2, .sr-head h2, .sr-card-title, .hz-q, .ct-head-text h2, .thh-today-head b, .sh-next-text b) { font-family: Aammu, Faruma, Inter, system-ui, sans-serif; font-weight: 400; letter-spacing: 0; }
  .pl-dv :is(.sh-label, .sh-next-text small, .thh-today-head small, .thh-row small, .sp-hadith h3, .sr-table th, .hz-pos-label, .sp-id) { letter-spacing: 0; text-transform: none; }
  .pl-dv { line-height: 1.6; }
  .pl-dv :is(.hz-muted, .hz-portion small, .hzs-text span, .th-meta, .sr-note, .sr-tile-sub, .sr-tile-label) { line-height: 1.7; }

  /* Mirrored layout */
  .pl-dv :is(.sh-next, .sp-tracker, .thh-row-link, .tp-nav-item) { text-align: right; }
  .pl-dv .sh-dot { right: auto; left: 10px; }
  .pl-dv .mtb-ic .nb-count, .pl-dv .mtb-dot { right: auto; left: 6px; }
  .pl-dv .login-input-wrap .login-input-icon { left: auto; right: 15px; }
  .pl-dv .login-input-toggle { right: auto; left: 10px; }
  .pl-dv .sp-accent { left: auto; right: 18px; }
  .pl-dv .sp-motivation { padding: 22px 40px 22px 24px; }
  .pl-dv .sp-hadith { padding: 18px 34px 18px 20px; }
  .pl-dv .sp-bar-wrap { direction: ltr; transform: scaleX(-1); }
  .pl-dv .hz-bar > div { transform-origin: right center; }
  .pl-dv .hzs-extra { margin: 8px 48px 0 0; }
  .pl-dv .hzs-finish-next { margin-left: 0; margin-right: 6px; }
  .pl-dv .hz-carry, .pl-dv .mc-tag { margin-left: 0; margin-right: 8px; }
  .pl-dv .hz-legend i { margin-right: 0; margin-left: 5px; }
  .pl-dv .sr-table th { text-align: right; }
  .pl-dv .hz-kv strong[dir="ltr"] { text-align: right; }
  .pl-dv .sr-table th:first-child { border-top-left-radius: 0; border-top-right-radius: 10px; }
  .pl-dv .sr-table th:last-child { border-top-right-radius: 0; border-top-left-radius: 10px; }
  .pl-dv .hz-modal ul { padding-left: 0; padding-right: 18px; }
  .pl-dv :is(.lucide-chevron-right, .lucide-chevron-left, .lucide-arrow-right) { transform: scaleX(-1); }
  @media (max-width: 520px) { .pl-dv .th-tick ~ .hz-btn { margin-left: 0; margin-right: 56px; } }
  @media (max-width: 640px) { .pl-dv .hzs-extra { margin-left: 0; margin-right: 42px; } }
  @media (max-width: 900px) {
    .pl-dv .tp-sidebar { left: auto; right: 0; transform: translateX(100%); box-shadow: -6px 0 28px rgba(0,0,0,0.25); }
    .pl-dv .tp-sidebar-wrap-open .tp-sidebar { transform: translateX(0); }
  }

  /* The Mushaf reads as printed: its page controls are not mirrored. */
  .pl-dv .mf { direction: ltr; }
  .pl-dv .mf :is(.lucide-chevron-right, .lucide-chevron-left, .lucide-arrow-right) { transform: none; }
  .pl-dv .mf :is(.hz-reader-title, .th-reader-title, .hz-legend, .hz-tabs, .hz-jump, .mf-head, .hzs-finish, .th-read-btn, .ct-key, .hz-row) { direction: rtl; }
`;
