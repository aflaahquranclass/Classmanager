import { useState, useEffect, useMemo, useCallback, lazy, Suspense } from "react";
import { BookOpen, BookOpenText, Flame, LayoutDashboard, LogOut, ContactRound, Lock, CalendarCheck, Wallet, BookOpenCheck, ListChecks, BookMarked, Presentation, Eye, EyeOff, FileText, Play, PenLine, RotateCw, CheckCircle2, LineChart, Mic, CalendarDays, CalendarCheck2 } from "lucide-react";
import { TP, TP_SHARED_STYLES, TP_LOGO_FULL_WHITE_URL } from "./shared.jsx";
import { supabase } from "./supabaseClient.js";
import CheckMyReading, { hifzReadingTasks } from "./checkReading/CheckMyReading.jsx";
import { describePages, ayahSpan } from "./thilawa/engine.js";
import HifzTracker, { HifzProgress, ACTIVITY_INFO, HIFZ_CSS, useHifz, GoalYearDialog, lastLesson } from "./HifzTracker.jsx";
import { HOME_CSS, NextStepButton, QuickTiles } from "./StudentHome.jsx";
import { createSupabaseHifzRepo, createHifzMemoryStore, createMemoryHifzRepo } from "./hifz/taskRepos.js";
import { pageToUnit, describeRange } from "./hifz/quran.js";
import { addDays } from "./hifz/engine.js";
import { useMotivation, motivationTextProps, MOTIVATION_FONT_CSS } from "./MotivationAdmin.jsx";
import { TOTAL_AYAHS } from "./hifz/ayahs.js";
import { maldivesToday, maldivesMonth } from "./dates.js";
import { hideSplash } from "./splash.jsx";
import AuthShell from "./AuthShell.jsx";
import { StudentExams } from "./exams/ExamUI.jsx";
import { DEMO_EXAM_ROWS, DEMO_EXAM_REPORTS } from "./exams/examDemo.js";
import { useBackNav, useBackLayer } from "./useBackNav.js";
import MobileTabBar from "./MobileTabBar.jsx";
import { NotificationBell } from "./notifications/NotificationBell.jsx";
import { useStudentRecords, StudentAttendance, StudentFinance, RECORDS_CSS } from "./StudentRecords.jsx";
import ThilawaHome from "./thilawa/ThilawaHome.jsx";
import { ThilawaTracker, AssignedReading, FreeReading, THILAWA_HADITH, thilawaCss } from "./thilawa/ThilawaStudent.jsx";
import { loadThilawa } from "./thilawa/service.js";
import { createSupabaseThilawaRepo, createThilawaMemoryStore, createMemoryThilawaRepo, createSupabaseClassRepo, createClassMemoryStore, createMemoryClassRepo } from "./thilawa/repos.js";
import { StudentClassReading, TeacherClassPanel, useClassThilawa } from "./thilawa/ClassThilawa.jsx";
import { hasProgram, classProgram, inBothPrograms } from "./thilawa/programs.jsx";
import { PortalLangProvider, PortalDir, PortalLangSwitch, usePortalLang } from "./portalLang.jsx";
import MyHifzPlan from "./MyHifzPlan.jsx";
import { createSupabasePlanRepo, createMemoryPlanRepo } from "./hifz/myPlanRepo.js";
import { ayahNumberOf, monthDays } from "./hifz/myPlan.js";
import HolidayPlanStudent, { useHolidayPlans, pickPlan } from "./hifz/HolidayPlanStudent.jsx";
import { dashboardPlan } from "./hifz/holidayPlan.js";
import { createSupabaseHolidayRepo, createMemoryHolidayRepo } from "./hifz/holidayRepo.js";
import { demoHolidayStore } from "./hifz/holidayDemo.js";

// The teacher screens are only shown in the demo, so they load when it opens.
const TeacherHifzStudent = lazy(() => import("./hifz/HifzTeacher.jsx").then((m) => ({ default: m.TeacherHifzStudent })));
const TeacherThilawaStudent = lazy(() => import("./thilawa/ThilawaTeacher.jsx").then((m) => ({ default: m.TeacherThilawaStudent })));


// Same Islamic pattern assets as the Teacher/Admin portals.
const PATTERN_MAIN_URL = "/images/tp-pattern-main.png";
const PATTERN_ON_BLUE_URL = "/images/tp-pattern-sidebar.png";

// Shown on the Hifz progress page. Narrated by 'Abdullah ibn 'Amr.
const HADITH = {
  text: "It will be said to the companion of the Qur'an: Recite, and rise in rank, and recite as you used to recite in the world, for your rank will be at the last verse you recite.",
  source: "( Sunan Abi Dawud 1464, Jami' at-Tirmidhi 2914 )",
};

// On localhost, ?portal=student&demo=1 runs the portal on in-browser sample
// storage (no login, nothing saved to the database) for trying the UI.
const DEMO = ["localhost", "127.0.0.1"].includes(window.location.hostname) && new URLSearchParams(window.location.search).get("demo") === "1";
const hifzDemoStore = createHifzMemoryStore();
const thilawaDemoStore = createThilawaMemoryStore();
const classDemoStore = createClassMemoryStore();
const planDemoStore = new Map();
// Sample teacher data for the demo, so every Thilawa screen has something to show.
if (DEMO) {
  const t = createMemoryThilawaRepo(thilawaDemoStore, "demo", { teacherId: "demo-teacher" });
  t.addAssessment({ tajweed: 45, fluency: 55, comment: "" });
  t.addAssessment({ tajweed: 60, fluency: 58, comment: "Good improvement on the madd rules." });
  t.addAssignment({ fromPage: 582, toPage: 583, instructions: "Read Surah An-Naba slowly. Watch the ghunnah on noon and meem.", dueDate: null })
    .then((a) => t.setAssignmentLetters(a.id, ["ن", "م"]));
  // A class lesson the teacher listened to, with words to correct.
  t.addAssignment({ fromPage: 582, toPage: 582, kind: "lesson", instructions: "An-Naba 1–16" }).then(async (l) => {
    for (const [verseKey, position] of [["78:2", 2], ["78:6", 3], ["78:10", 2]]) await t.addMistake({ assignmentId: l.id, page: 582, verseKey, position });
    const [m] = await t.listMistakes();
    await t.setMistakeCategory(m.id, "madd");
    await t.setAssignmentChecked(l.id, true);
  });
  t.addNote({ body: "Practise reading 2 pages every day before class.", visibleToStudent: true });
  // The class's reading (Al-Mulk 1–15, the class stopped on page 563) and Tajweed topics.
  const c = createMemoryClassRepo(classDemoStore, "demo-class", { teacherId: "demo-teacher" });
  c.openReading({ fromPage: 562, toPage: 563, firstAyah: 5242, lastAyah: 5256, label: "Al-Mulk 1–15", page: 563 });
  c.addTopic({ topic: "Noon sakinah and tanween: Ikhfa", note: "15 letters. Practise with Al-Mulk 1–5.", taughtOn: "2026-11-03" });
  c.addTopic({ topic: "Madd tabee'i", note: "", taughtOn: "2026-11-05" });
  // The ayahs the class recited (the last one stays coloured until another is marked), and the next one.
  c.saveRecitation({ ...ayahSpan(5242, 5246), recitedOn: "2026-11-19" });
  c.saveRecitation({ ...ayahSpan(5247, 5251), recitedOn: "2026-11-20" });
  c.setNextRecitation(ayahSpan(5252, 5256));
  t.addNote({ body: "Private: needs help with qalqalah.", visibleToStudent: false });
  const h = createMemoryHifzRepo(hifzDemoStore, "demo", { teacherId: "demo-teacher" });
  const today = maldivesToday();
  // Has Juz 30 and is memorising Juz 29 from Al-Mulk (pages 562–569 done).
  h.saveProfile({
    memorized: [[pageToUnit(562), pageToUnit(570)], [pageToUnit(582), pageToUnit(605)]],
    direction: "juz_reverse", startUnit: pageToUnit(582), newUnits: 30, shortPages: 2, longStartUnit: pageToUnit(582), longMode: "juz",
  });
  h.addTasks([
    { taskDate: today, activity: "new", start: pageToUnit(570), end: pageToUnit(571), notes: "Read it 10 times before memorising." },
    { taskDate: today, activity: "short", start: pageToUnit(568), end: pageToUnit(570), notes: "" },
    { taskDate: today, activity: "long", start: pageToUnit(582), end: pageToUnit(584), notes: "" },
  ]);
  h.addMistake({ page: 582, line: 3, verseKey: "78:2", position: 2, wordText: "ٱلنَّبَإِ", taskId: null });
  // My Hifz Plan: this month from the 1st, Friday off. Target 1 by ayah
  // (Al-Mulk 1–30 in the first week), target 2 by page (pages 564–571 by the
  // 21st). Every day before today is ticked except one day's Muraja'ah
  // (three days ago).
  const month = maldivesMonth();
  const done = {};
  for (const d of monthDays(month).filter((d) => d < today)) done[d] = { new: true, muraja: true };
  if (done[addDays(today, -3)]) done[addDays(today, -3)] = { new: true };
  planDemoStore.set(month, {
    v: 2, startDate: `${month}-01`, restDays: [5],
    targets: [
      { mode: "ayah", from: ayahNumberOf(67, 1), to: ayahNumberOf(67, 30), start: `${month}-01`, by: `${month}-07` },
      { mode: "page", from: 564, to: 571, start: `${month}-08`, by: `${month}-21` },
    ],
    muraja: { fromPage: 582, toPage: 604, perDay: 2, withYesterday: true },
    days: {}, done,
  });
}

// Counts a number up from 0 (eases out). Shows the final value straight away
// when the viewer prefers reduced motion.
export function CountUp({ value, duration = 900 }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !Number.isFinite(value)) { setShown(value); return undefined; }
    let raf;
    const start = performance.now();
    const tick = (t) => {
      const p = Math.min(1, (t - start) / duration);
      setShown(value * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <>{Number.isInteger(value) ? Math.round(shown) : Math.round(shown * 10) / 10}</>;
}

// Mushaf that opens, turns three pages and closes again (animation in the
// .sp-book* styles). Drawn around a spine at x = 32: closed, the book sits on
// the right of the spine and is shifted left to stay centred.
function QuranIcon() {
  const lines = (x) => <path d={`M${x} 11h18M${x} 15h18M${x} 19h18M${x} 23h18M${x} 27h18M${x} 31h12`} stroke="#D9C79C" strokeWidth="0.7" />;
  return (
    <svg viewBox="0 0 64 46" aria-hidden="true">
      <defs>
        <linearGradient id="sp-quran-cover" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={TP.gradStart} />
          <stop offset="0.6" stopColor={TP.blue} />
          <stop offset="1" stopColor={TP.gradEnd} />
        </linearGradient>
        {/* turning page: shaded at the spine, light at the outer edge */}
        <linearGradient id="sp-quran-page" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#E9D9AE" />
          <stop offset="0.35" stopColor="#FFF9EA" />
          <stop offset="1" stopColor="#FFFFFF" />
        </linearGradient>
        <clipPath id="sp-quran-clip"><rect x="32" y="2" width="28" height="38" rx="3" /></clipPath>
      </defs>
      <g className="sp-book">
        <ellipse cx="32" cy="44" rx="16" ry="1.8" fill={TP.navy} opacity="0.25" />
        {/* right-hand pages (always underneath) */}
        <rect x="32" y="4" width="27" height="37" rx="2.5" fill="#FFF8E7" stroke="#E2CFA0" strokeWidth="0.8" />
        {lines(37)}
        {/* cover: blue front, cream inside once it has turned over */}
        <g className="sp-book-turn sp-book-cover">
          <g className="sp-book-front">
            <rect x="32" y="2" width="28" height="38" rx="3" fill="url(#sp-quran-cover)" />
            <rect x="32" y="2" width="4.5" height="38" fill={TP.navy} opacity="0.35" />
            <rect x="39" y="7" width="16.5" height="28" rx="2" fill="none" stroke="#E9C46A" strokeWidth="1.2" />
            <g transform="translate(47.3 21)" fill="none" stroke="#F3D27A" strokeWidth="1.2" strokeLinejoin="round">
              <rect x="-4.2" y="-4.2" width="8.4" height="8.4" />
              <rect x="-4.2" y="-4.2" width="8.4" height="8.4" transform="rotate(45)" />
              <circle r="1.5" fill="#F3D27A" stroke="none" />
            </g>
            <g clipPath="url(#sp-quran-clip)">
              <rect className="sp-quran-shine" x="32" y="0" width="7" height="46" fill="#FFFFFF" opacity="0.35" />
            </g>
          </g>
          <g className="sp-book-inside">
            <rect x="32" y="2" width="28" height="38" rx="3" fill="#FFFDF5" stroke="#E2CFA0" strokeWidth="0.8" />
            {lines(37)}
          </g>
        </g>
        {/* pages that turn from right to left */}
        {[1, 2, 3].map((n) => (
          <g key={n} className={`sp-book-turn sp-book-page sp-book-page-${n}`}>
            <rect x="32" y="4.5" width="26" height="36" rx="2" fill="url(#sp-quran-page)" stroke="#CDB57E" strokeWidth="0.8" />
            {lines(36)}
          </g>
        ))}
        <path d="M32 3v38" stroke="#C9B27E" strokeWidth="0.9" />
      </g>
    </svg>
  );
}

// Student wearing a kufi cap, drawn in the brand blue for the profile tile.
function StudentAvatarIcon({ size = 64 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" stroke={TP.blue} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 22c0-7 5.5-11 12-11s12 4 12 11z" fill={TP.blue} />
      <path d="M21 23v4c0 7 5 12 11 12s11-5 11-12v-4" />
      <path d="M10 58c0-10 8-16 16-17l6 6 6-6c8 1 16 7 16 17" />
      <path d="M26 41l6 6 6-6" />
      <circle cx="32" cy="51" r="1.2" fill={TP.blue} />
      <circle cx="32" cy="56" r="1.2" fill={TP.blue} />
    </svg>
  );
}

// Students sign in with their Student ID (e.g. AQC0001). Their Supabase login
// is the hidden address <id>@students.aflaahqc.com (made by the student-login
// Edge Function); an older login that is a real email still works as typed.
const STUDENT_LOGIN_DOMAIN = "students.aflaahqc.com";
export const studentLoginEmail = (id) => {
  const v = id.trim();
  return v.includes("@") ? v : `${v.toLowerCase()}@${STUDENT_LOGIN_DOMAIN}`;
};

const studentIntro = (t) => ({
  portal: t("Student Portal"),
  tagline: t("Follow your Quran journey with your teacher, every day."),
  features: [t("Hifz and Thilawa tasks in the Madinah Mushaf"), t("Your progress, streaks and teacher's notes"), t("Attendance, fees and exam results")],
  top: <div className="sp-auth-lang"><PortalLangSwitch /></div>,
});

function StudentLogin({ error, onSignIn }) {
  const { t } = usePortalLang();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    await onSignIn(email.trim(), password);
    setBusy(false);
  };
  return (
    <AuthShell {...studentIntro(t)} title={t("Welcome back")} subtitle={t("Sign in with your Student ID and password.")}>
      <form onSubmit={submit} aria-label={t("Student sign in")}>
        <div className="login-field">
          <label htmlFor="sp-login-id">{t("Student ID")}</label>
          <div className="login-input-wrap">
            <ContactRound size={17} className="login-input-icon" aria-hidden="true" />
            <input id="sp-login-id" className="login-input" type="text" autoComplete="username" autoCapitalize="characters" spellCheck={false} autoFocus
              placeholder={t("e.g. AQC0001")} value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
        </div>
        <div className="login-field">
          <label htmlFor="sp-login-password">{t("Password")}</label>
          <div className="login-input-wrap">
            <Lock size={17} className="login-input-icon" aria-hidden="true" />
            <input id="sp-login-password" className="login-input" type={show ? "text" : "password"} autoComplete="current-password"
              placeholder={t("Enter your password")} value={password} onChange={(e) => setPassword(e.target.value)} required />
            <button type="button" className="login-input-toggle" onClick={() => setShow((v) => !v)} aria-label={show ? t("Hide password") : t("Show password")}>
              {show ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </div>
        </div>
        {error && <div className="login-error" role="alert">{error}</div>}
        <button className="login-submit" type="submit" disabled={busy}>{busy ? t("Signing in…") : t("Sign in")}</button>
      </form>
      <p className="auth-help">{t("Forgot your password? Contact the class admin for a new one-time password.")}</p>
      {/* Not yet opened as the installed app: point to the install page. */}
      {!(window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone) && (
        <p className="auth-help" style={{ marginTop: 10 }}><a href={["localhost", "127.0.0.1"].includes(window.location.hostname) ? "/install?portal=student" : "/install"} style={{ color: "#176FD1", fontWeight: 600 }}>{t("Install the app on your phone")}</a></p>
      )}
    </AuthShell>
  );
}

// First sign-in with the one-time password from the admin: the student picks
// their own password, and the must_change_password flag is cleared with it.
function SetPassword({ studentName, onDone, onCancel }) {
  const { t } = usePortalLang();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (password.length < 8) { setError(t("Use at least 8 characters.")); return; }
    if (password !== confirm) { setError(t("The two passwords don't match.")); return; }
    setBusy(true);
    setError("");
    const { error: err } = await supabase.auth.updateUser({ password, data: { must_change_password: false } });
    setBusy(false);
    if (err) { setError(/different from the old/i.test(err.message) ? t("Choose a password different from the one-time password.") : err.message); return; }
    onDone();
  };
  return (
    <AuthShell {...studentIntro(t)} title={t("Set your password")}
      subtitle={studentName ? t("Assalaamu alaikum {name}! Choose your own password. You'll use it with your Student ID from now on.", { name: studentName })
        : t("Assalaamu alaikum! Choose your own password. You'll use it with your Student ID from now on.")}>
      <form onSubmit={submit} aria-label={t("Set your password")}>
        <div className="login-field">
          <label htmlFor="sp-new-password">{t("New password")}</label>
          <div className="login-input-wrap">
            <Lock size={17} className="login-input-icon" aria-hidden="true" />
            <input id="sp-new-password" className="login-input" type="password" autoComplete="new-password" autoFocus placeholder={t("At least 8 characters")}
              value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
        </div>
        <div className="login-field">
          <label htmlFor="sp-confirm-password">{t("Confirm new password")}</label>
          <div className="login-input-wrap">
            <Lock size={17} className="login-input-icon" aria-hidden="true" />
            <input id="sp-confirm-password" className="login-input" type="password" autoComplete="new-password" placeholder={t("Type it again")}
              value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
          </div>
        </div>
        {error && <div className="login-error" role="alert">{error}</div>}
        <button className="login-submit" type="submit" disabled={busy}>{busy ? t("Saving…") : t("Save password")}</button>
        <button className="login-secondary" type="button" onClick={onCancel}>{t("Sign out")}</button>
      </form>
    </AuthShell>
  );
}

// Signed-in student → their own records, through my_students() (only the
// parts the portal shows; students can't read the students table itself).
// A student in two classes (say Hifz and Thilawa) has a record for each, both
// on one login: the main record (whose Student ID they sign in with) comes
// first. Before migration 20261214_one_login_many_classes.sql that function
// doesn't exist, and my_student() (one record) is used.
async function loadStudentForUser() {
  let { data, error } = await supabase.rpc("my_students");
  if (error?.code === "PGRST202") {
    const one = await supabase.rpc("my_student").maybeSingle();
    data = one.data ? [one.data] : [];
    error = one.error;
  }
  if (error) throw new Error(error.message);
  return combineRecords(data || []);
}

// One student made of their records: the main record's name and Student ID,
// every record's programs, and which record each program's pages use.
// A class named for Hifz or Thilawa decides the section, as it does for the
// teacher (inProgramSection): a "Thilawa Class" student saved as Hifz still
// gets the Thilawa pages, so student and teacher see the same thing. One
// marked for both programs gets both.
export function combineRecords(rows) {
  if (!rows.length) return null;
  const records = rows.map(({ is_main: _main, ...r }) => {
    const fromClass = inBothPrograms(r) ? null : classProgram(r.class_name);
    return fromClass ? { ...r, programs: [fromClass] } : r;
  });
  const main = records[0];
  const forProgram = (p) => (hasProgram(main, p) ? main : records.find((r) => hasProgram(r, p))) || null;
  const programs = [...new Set(records.flatMap((r) => r.programs || []))];
  return { ...main, programs: programs.length ? programs : main.programs, records, hifzRecord: forProgram("hifz"), thilawaRecord: forProgram("thilawa") };
}

// Attendance or Finance: one block per class record, headed by the class
// when there is more than one.
function RecordsByClass({ student, view, demo }) {
  const list = student.records?.length ? student.records : [student];
  if (list.length === 1) return <OneClassRecords record={list[0]} view={view} demo={demo} />;
  return list.map((r) => (
    <div key={r.id} className="sp-class-records">
      <h2 className="sp-class-records-title">{r.class_name || r.student_code}</h2>
      <OneClassRecords record={r} view={view} demo={demo} />
    </div>
  ));
}
function OneClassRecords({ record, view, demo }) {
  const records = useStudentRecords(record, demo);
  return view === "attendance" ? <StudentAttendance records={records} /> : <StudentFinance student={record} records={records} demo={demo} />;
}

// Check my Reading is still being built: until this is true, students see a
// "launching soon" card instead of the page.
const CHECK_READING_LIVE = false;

// Hifz and Thilawa pages only show for students enrolled in them.
const NAV = [
  { key: "dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { key: "hifz", label: "Hifz Tracker", Icon: BookOpenText, program: "hifz" },
  { key: "hifz-progress", label: "Hifz progress", Icon: LineChart, program: "hifz" },
  // The student's own plan (not shared with teachers), for every student.
  { key: "my-plan", label: "My Hifz Plan", Icon: CalendarDays },
  // The teacher's plan for a school holiday: only while the student has one.
  { key: "holiday", label: "Holiday Plan", Icon: CalendarCheck2, holiday: true },
  { key: "thilawa-class", label: "Class", Icon: BookOpen, program: "thilawa" },
  { key: "thilawa-assigned", label: "Teacher's Reading", Icon: ListChecks, program: "thilawa" },
  { key: "thilawa-free", label: "Free Reading", Icon: BookMarked, program: "thilawa" },
  { key: "thilawa", label: "Thilawa progress", Icon: BookOpenCheck, program: "thilawa" },
  { key: "check-reading", label: "Check my Reading", Icon: Mic },
  { key: "attendance", label: "Attendance", Icon: CalendarCheck },
  { key: "exams", label: "Exams", Icon: FileText },
  { key: "finance", label: "Finance", Icon: Wallet },
];

// This week, Saturday to Friday, for the header: each day done (a streak
// day), missed, today or still to come.
// In Dhivehi each day is shown by the first letter of its name (with its fili).
const WEEK_DAYS = [["S", "Saturday"], ["S", "Sunday"], ["M", "Monday"], ["T", "Tuesday"], ["W", "Wednesday"], ["T", "Thursday"], ["F", "Friday"]];
const WEEK_STATE = { done: "done", today: "today", future: "still to come", missed: "missed" };
function thisWeek(today, calendar) {
  const active = new Set(calendar.filter((d) => d.active).map((d) => d.date));
  const start = addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 1) % 7));
  return WEEK_DAYS.map(([letter, name], i) => {
    const date = addDays(start, i);
    const state = active.has(date) ? "done" : date === today ? "today" : date > today ? "future" : "missed";
    return { date, letter, name, state };
  });
}

// After a live change from the teacher, how long to wait for more before reloading.
const LIVE_WAIT_MS = 1000;

// Remembers which dashboard (Hifz or Thilawa) a student enrolled in both last looked at.
const DASH_KEY = "aqc_student_dashboard";
const readDash = () => { try { return localStorage.getItem(DASH_KEY); } catch { return null; } };
const writeDash = (v) => { try { localStorage.setItem(DASH_KEY, v); } catch { /* private mode */ } };

export default function StudentPortal() {
  return <PortalLangProvider><PortalDir><StudentPortalScreens /></PortalDir></PortalLangProvider>;
}

function StudentPortalScreens() {
  const { t, dv, date } = usePortalLang();
  const [auth, setAuth] = useState(DEMO ? { status: "ready", student: { id: "demo", name: "Demo Student", student_code: "Demo mode", class_id: "demo-class", class_name: "Demo class", fee: 375, joined_month: "2026-08", programs: ["hifz", "thilawa"] } } : { status: "loading" });
  const [loginError, setLoginError] = useState("");
  useEffect(() => { if (auth.status !== "loading") hideSplash(); }, [auth.status]);
  const [view, setView] = useState("dashboard");
  useBackNav(view, setView, "aqcStudentView"); // phone Back goes to the previous page
  const [thilawa, setThilawa] = useState(null);
  const [dashPick, setDashPick] = useState(readDash);
  const [navOpen, setNavOpen] = useState(false);
  useBackLayer(navOpen, () => setNavOpen(false), "student-menu");

  useEffect(() => {
    if (!navOpen) return undefined;
    const onKeyDown = (e) => { if (e.key === "Escape") setNavOpen(false); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navOpen]);

  const routeUser = useCallback(async (user) => {
    try {
      const student = await loadStudentForUser();
      if (!student) {
        // This browser only: a teacher or admin opening the student address
        // must not be signed out on their other devices.
        await supabase.auth.signOut({ scope: "local" });
        setLoginError("not-linked");
        setAuth({ status: "login" });
        return;
      }
      setAuth({ status: user.user_metadata?.must_change_password ? "set-password" : "ready", student });
    } catch (e) {
      setLoginError(e.message);
      setAuth({ status: "login" });
    }
  }, []);

  useEffect(() => {
    if (DEMO) return undefined;
    let cancelled = false;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (cancelled) return;
      if (session) routeUser(session.user);
      else setAuth({ status: "login" });
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") { setAuth({ status: "login" }); setThilawa(null); setView("dashboard"); }
    });
    return () => { cancelled = true; sub.subscription.unsubscribe(); };
  }, [routeUser]);

  const signIn = async (email, password) => {
    setLoginError("");
    const { data, error } = await supabase.auth.signInWithPassword({ email: studentLoginEmail(email), password });
    // Only a wrong ID/password says so; no internet or a server hiccup shouldn't make a student think their password is wrong.
    if (error) { setLoginError(/invalid login credentials/i.test(error.message) ? "wrong" : "offline"); return; }
    await routeUser(data.user);
  };

  const student = auth.student;
  // Each program's pages use that program's class record (a student in two
  // classes has one of each; otherwise both are the one record).
  const hifzId = (student?.hifzRecord || student)?.id;
  const thilawaRecord = student?.thilawaRecord || student;
  const repo = useMemo(() => {
    if (!student || !hasProgram(student, "hifz")) return null;
    return DEMO ? createMemoryHifzRepo(hifzDemoStore, hifzId, { asStudent: true }) : createSupabaseHifzRepo(supabase, hifzId);
  }, [student, hifzId]);
  // My Hifz Plan: the student's own month plans.
  const planRepo = useMemo(() => (!student ? null : DEMO ? createMemoryPlanRepo(planDemoStore) : createSupabasePlanRepo(supabase, hifzId)), [student, hifzId]);
  // Kept fresh live (teacher's changes) for the dashboard and header streak.
  const { state: summary, refresh: refreshHifz } = useHifz(repo);

  const doesHifz = hasProgram(student, "hifz");
  const doesThilawa = hasProgram(student, "thilawa");
  const thilawaRepo = useMemo(() => {
    if (!student || !doesThilawa) return null;
    return DEMO ? createMemoryThilawaRepo(thilawaDemoStore, thilawaRecord.id, { asStudent: true }) : createSupabaseThilawaRepo(supabase, thilawaRecord.id);
  }, [student, doesThilawa, thilawaRecord]);
  // The student's Thilawa class: its open reading and Tajweed topics.
  const classRepo = useMemo(() => {
    if (!thilawaRecord?.class_id || !doesThilawa) return null;
    return DEMO ? createMemoryClassRepo(classDemoStore, thilawaRecord.class_id, { asStudent: true }) : createSupabaseClassRepo(supabase, thilawaRecord.class_id);
  }, [thilawaRecord, doesThilawa]);
  const { state: classState } = useClassThilawa(classRepo);
  const refreshThilawa = useCallback(async () => {
    if (!thilawaRepo) return;
    try { setThilawa(await loadThilawa(thilawaRepo)); } catch { setThilawa(null); }
  }, [thilawaRepo]);

  useEffect(() => {
    refreshThilawa();
    // A teacher marking words sends one live change per word: wait until they
    // pause, then load once (each load is six requests).
    let timer = 0;
    const stop = thilawaRepo?.subscribe?.(() => { clearTimeout(timer); timer = setTimeout(refreshThilawa, LIVE_WAIT_MS); });
    const onShow = () => { if (document.visibilityState === "visible") refreshThilawa(); };
    document.addEventListener("visibilitychange", onShow);
    return () => { clearTimeout(timer); stop?.(); document.removeEventListener("visibilitychange", onShow); };
  }, [refreshThilawa, thilawaRepo]);

  // Dashboard shown: the only program, or the one picked (both enrolled).
  const dash = doesHifz && doesThilawa ? (dashPick === "thilawa" ? "thilawa" : "hifz") : doesThilawa ? "thilawa" : "hifz";
  const pickDash = (v) => { setDashPick(v); writeDash(v); };
  const demoTeacherRepo = useMemo(() => (DEMO && student ? createMemoryThilawaRepo(thilawaDemoStore, student.id, { teacherId: "demo-teacher" }) : null), [student]);
  const demoClassTeacherRepo = useMemo(() => (DEMO && student ? createMemoryClassRepo(classDemoStore, student.class_id, { teacherId: "demo-teacher" }) : null), [student]);
  const demoMakeStudentRepo = useCallback((id) => createMemoryThilawaRepo(thilawaDemoStore, id, { teacherId: "demo-teacher" }), []);
  const demoHifzTeacherRepo = useMemo(() => (DEMO && student ? createMemoryHifzRepo(hifzDemoStore, student.id, { teacherId: "demo-teacher" }) : null), [student]);
  // Holiday plans from the teacher (on now, coming up or just ended).
  const holidayRepo = useMemo(() => (DEMO ? createMemoryHolidayRepo(demoHolidayStore(student?.id)) : createSupabaseHolidayRepo(supabase)), [student?.id]);
  const [holidayPlans, , setHolidayPlans] = useHolidayPlans(student ? holidayRepo : null, student ? [student.id, student.hifzRecord?.id, student.thilawaRecord?.id] : []);
  const holidayNow = pickPlan(holidayPlans, maldivesToday());
  // On the dashboard until the school holiday ends (HOLIDAY_ENDS).
  const holidayStep = (() => {
    const d = dashboardPlan(holidayNow, maldivesToday());
    if (!d) return null;
    const title = d.state === "upcoming" ? t("Your holiday plan starts on {date}.", { date: date(holidayNow.start_date, "wdm") })
      : d.state === "left" ? t(d.left === 1 ? "{n} holiday lesson for today" : "{n} holiday lessons for today", { n: d.left })
      : d.state === "all-done" ? t("Every lesson is done. MashaAllah!")
      : d.state === "rest" ? t("Rest day")
      : t("Today's holiday lessons are done. MashaAllah!");
    return { Icon: CalendarCheck2, kicker: t("Holiday Plan"), title, go: t("Open"), onClick: () => setView("holiday") };
  })();
  const nav = NAV.filter((n) => (!n.program || hasProgram(student, n.program)) && (!n.holiday || holidayPlans?.length)).map((n) => ({ ...n, label: t(n.label) }));
  if (DEMO) {
    nav.push({ key: "demo-teacher-hifz", label: "Teacher: Hifz (demo)", Icon: Presentation });
    nav.push({ key: "demo-teacher", label: "Teacher: Thilawa (demo)", Icon: Presentation });
  }

  const ready = auth.status === "ready";
  const hasPlan = !!summary;
  // Dashboard progress is measured in ayahs (out of 6236), not pages.
  const ayahsMemorized = hasPlan ? summary.stats.ayahs : 0;
  const percent = hasPlan ? summary.stats.percent : 0;
  const todayHifz = summary?.todayTasks || [];
  // Hifz dashboard: the "do this next" button and the quick-access buttons.
  // Buttons for parts of the Hifz Tracker open it and scroll to that part
  // (it loads its own data, so wait until it has loaded — "Today's Hifz" is
  // always there then). A part that isn't shown (no mistakes section before
  // the first lesson) falls back to Today's Hifz. Scrolled again once the
  // cards have settled, so the part ends up at the top.
  const goHifz = (id) => {
    setView("hifz");
    let tries = 0;
    const find = () => {
      if (!document.getElementById("hz-today")) { if (++tries < 40) setTimeout(find, 100); return; }
      const go = () => (document.getElementById(id) || document.getElementById("hz-today"))?.scrollIntoView({ block: "start" });
      go();
      setTimeout(go, 450);
    };
    setTimeout(find, 50);
  };
  const notDone = (t) => !t.completedAt && !t.studentDoneAt;
  const hifzDue = summary ? [...summary.overdue, ...summary.todayTasks].filter(notDone) : [];
  const hifzLate = summary ? summary.overdue.filter(notDone).length : 0;
  const hifzMistakes = summary ? lastLesson(summary).lessonMistakes.length : 0;
  const hifzStep = !summary ? null
    : hifzDue.length ? { Icon: Play, kicker: hifzLate ? t("Still to finish") : t("Today's Hifz"), title: t(hifzDue.length === 1 ? "{n} task waiting for you" : "{n} tasks waiting for you", { n: hifzDue.length }), go: t("Start"), onClick: () => goHifz("hz-today") }
    : hifzMistakes ? { Icon: PenLine, kicker: t("Practise"), title: t(hifzMistakes === 1 ? "{n} mistake to fix from your last lesson" : "{n} mistakes to fix from your last lesson", { n: hifzMistakes }), go: t("Open"), onClick: () => goHifz("hz-mistakes") }
    : todayHifz.length ? { Icon: CheckCircle2, kicker: t("Today's Hifz"), title: t("All done. MashaAllah!"), go: t("View"), onClick: () => goHifz("hz-today") }
    : { Icon: RotateCw, kicker: t("Hifz"), title: t("No tasks today. Keep revising what you know"), go: t("Open"), onClick: () => goHifz("hz-revision") };
  const hifzTiles = [
    { key: "today", label: t("Today's Hifz"), Icon: ListChecks, dot: hifzDue.length, onClick: () => goHifz("hz-today") },
    { key: "mistakes", label: t("Mistakes"), Icon: PenLine, dot: hifzMistakes, onClick: () => goHifz("hz-mistakes") },
    { key: "revision", label: t("Revision"), Icon: RotateCw, onClick: () => goHifz("hz-revision") },
    { key: "check-reading", label: t("Check my Reading"), Icon: Mic, onClick: () => setView("check-reading") },
    { key: "exams", label: t("Exams"), Icon: FileText, onClick: () => setView("exams") },
    { key: "finance", label: t("Fees"), Icon: Wallet, onClick: () => setView("finance") },
  ];
  // Phone bottom bar (in place of the top bar): Home, each program's main page
  // and Fees; Alerts and More are added by the bar. Attendance is under More.
  const studentTabs = [
    { key: "dashboard", label: t("Home"), Icon: LayoutDashboard },
    ...(doesHifz ? [{ key: "hifz", label: t("Hifz"), Icon: BookOpenText, dot: hifzDue.length }] : []),
    ...(doesThilawa ? [{ key: "thilawa-class", label: t("Class"), Icon: BookOpen }, { key: "thilawa-assigned", label: t("Reading"), Icon: ListChecks, dot: thilawa?.openAssignments || 0 }] : []),
    ...(doesHifz && doesThilawa ? [] : [{ key: "finance", label: t("Fees"), Icon: Wallet }]),
  ].map((t) => ({ ...t, active: view === t.key, onClick: () => setView(t.key) }));
  const th = thilawa;
  // The streak of the program on screen: a Thilawa page shows the Thilawa streak, a Hifz page the Hifz one.
  const streakOf = view.startsWith("thilawa") ? "thilawa" : view.startsWith("hifz") ? "hifz" : dash;
  const streakNow = streakOf === "thilawa" ? th?.streak.current ?? 0 : hasPlan ? summary.streak.current : 0;
  const week = thisWeek(maldivesToday(), (streakOf === "thilawa" ? th?.streak.calendar : summary?.streak.calendar) || []);
  const quotes = useMotivation(ready && !DEMO);

  // Signing in uses the shared full-screen sign-in layout.
  const LOGIN_ERRORS = {
    "not-linked": t("This login isn't linked to a student yet. Ask the admin to link it."),
    wrong: t("Incorrect Student ID or password."),
    offline: t("Couldn't sign in. Check your internet and try again."),
  };
  if (auth.status === "login") return <StudentLogin error={LOGIN_ERRORS[loginError] || loginError} onSignIn={signIn} />;
  if (auth.status === "set-password") {
    return <SetPassword studentName={auth.student?.name} onDone={() => setAuth((a) => ({ ...a, status: "ready" }))} onCancel={() => supabase.auth.signOut()} />;
  }

  return (
    <div className={`sp-page ${ready ? "sp-page-shell" : ""}`}>
      <style>{`
        .sp-page { position: relative; overflow: hidden; min-height: 100vh; box-sizing: border-box; padding: 24px 16px 40px; font-family: Inter, system-ui, sans-serif; color: ${TP.navy};
          background: #F3F7FB; }
        .sp-page-pattern { position: absolute; width: 320px; max-width: 70%; height: auto; opacity: 0.18; pointer-events: none; user-select: none; z-index: 0; }
        .sp-page-pattern-top { top: 0; right: 0; }
        .sp-page-pattern-bottom { bottom: 0; left: 0; transform: rotate(180deg); }
        .sp-header > * { position: relative; z-index: 1; }
        .sp-wrap { position: relative; z-index: 1; max-width: 640px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; }

        /* Signed in: Teacher/Admin-style shell (sidebar on desktop, drawer on
           phones) with the page using the full width of the screen. */
        .sp-page-shell { padding: 0; overflow: visible; }
        .sp-shell { min-height: 100vh; font-family: Inter, system-ui, sans-serif; }
        .sp-content { padding: clamp(16px, 3vw, 36px); box-sizing: border-box; }
        .sp-content .sp-wrap { max-width: 1280px; width: 100%; }
        @media (min-width: 1100px) {
          .sp-content .sp-name { font-size: 30px; }
          .sp-content .sp-tracker-foot { font-size: 18px; }
        }
        @media (min-width: 901px) {
          .sp-shell .tp-sidebar { position: sticky; top: 0; height: 100vh; overflow-y: auto; }
        }
        .sp-shell .tp-avatar svg { width: 30px; height: 30px; }
        ${RECORDS_CSS}
        .sp-card { position: relative; background: #FFFFFF; border: 1px solid #E3ECF5; border-radius: 16px; box-shadow: 0 1px 2px rgba(16,40,70,0.04), 0 4px 16px rgba(16,40,70,0.05); }
        .sp-grad { background: linear-gradient(135deg, ${TP.gradStart} 0%, ${TP.blue} 100%); color: #FFFFFF; border: none; box-shadow: 0 1px 2px rgba(13,79,133,0.10), 0 8px 24px rgba(13,79,133,0.16); }

        .sp-header { display: flex; flex-direction: column; gap: 16px; padding: 20px 20px 16px; overflow: hidden; border-radius: 18px; }
        .sp-header-top { display: flex; align-items: center; gap: 18px; }
        .sp-ident { flex: 1 1 auto; min-width: 0; }
        .sp-name { font-size: clamp(22px, 5.6vw, 28px); font-weight: 700; line-height: 1.2; letter-spacing: -0.01em; overflow-wrap: break-word; hyphens: auto; }
        .sp-id { font-size: 13px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; opacity: 0.75; margin-top: 6px; }
        .sp-streak-box { flex-shrink: 0; display: flex; align-items: center; gap: 6px; background: rgba(255,255,255,0.14); border: 1px solid rgba(255,255,255,0.28); border-radius: 999px; padding: 6px 14px 6px 10px; }
        .sp-streak-box strong { font-size: clamp(18px, 4.4vw, 22px); line-height: 1.15; }
        .sp-flame { width: clamp(20px, 4.6vw, 26px); height: auto; color: #F5B942; }
        .sp-week { display: flex; justify-content: space-between; gap: 6px; margin: 0; padding: 14px 0 0; list-style: none; border-top: 1px solid rgba(255,255,255,0.18); }
        .sp-day { width: clamp(22px, 5.4vw, 28px); aspect-ratio: 1; border-radius: 50%; box-sizing: border-box; display: flex; align-items: center; justify-content: center; font-size: clamp(11px, 2.8vw, 13px); font-weight: 700; }
        .sp-day-done { background: #FFFFFF; color: ${TP.gradStart}; }
        .sp-day-today { border: 2px solid #FFFFFF; }
        .sp-day-missed { border: 1px solid rgba(255,255,255,0.3); color: rgba(255,255,255,0.6); }
        .sp-day-future { border: 1px dashed rgba(255,255,255,0.5); color: rgba(255,255,255,0.85); }
        .sp-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

        .sp-tracker { display: block; width: 100%; padding: 18px 20px 16px; font: inherit; text-align: left; color: inherit; cursor: pointer; }
        .sp-tracker:focus-visible { outline: 3px solid ${TP.blue}; outline-offset: 2px; }
        .sp-tracker-head { display: flex; align-items: center; gap: 12px; }
        .sp-tracker-icon { flex-shrink: 0; width: 40px; height: 40px; border-radius: 12px; display: flex; align-items: center; justify-content: center; background: #EEF4FB; color: ${TP.blue}; }
        .sp-tracker-head h2 { flex: 1; margin: 0; font-size: 16px; font-weight: 600; color: #1F3A5A; }
        .sp-tracker-head .sp-pct { font-size: clamp(22px, 5vw, 28px); font-weight: 700; color: ${TP.navy}; letter-spacing: -0.01em; }
        .sp-bar-wrap { position: relative; margin: 26px 0 20px; }
        .sp-bar { height: 22px; border-radius: 999px; background: #E8EFF6; overflow: hidden; }
        .sp-bar-icon { position: absolute; top: 50%; width: 76px; height: 56px; display: block; transform: translate(-50%, -50%); z-index: 1; pointer-events: none; }
        .sp-bar-icon svg { display: block; width: 100%; height: 100%; overflow: visible; }
        .sp-bar-fill { height: 100%; border-radius: inherit; background: linear-gradient(90deg, ${TP.gradStart} 0%, ${TP.blue} 45%, #22D3E0 100%); transition: width 0.8s ease; }
        .sp-tracker-foot { display: flex; justify-content: space-between; gap: 12px; font-size: 13px; color: #6B819A; }

        .sp-accent { position: absolute; left: 20px; top: 18px; bottom: 18px; width: 9px; border-radius: 999px; background: linear-gradient(180deg, ${TP.teal}, ${TP.gradStart}); }
        .sp-motivation { min-height: 120px; display: flex; align-items: center; justify-content: center; padding: 22px 24px 22px 40px; }
        .sp-motivation .sp-accent { left: 18px; top: 18px; bottom: 18px; width: 3px; }
        .sp-motivation p { margin: 0; text-align: center; font-family: Georgia, "Times New Roman", serif; font-weight: 700; letter-spacing: -0.01em;
          font-size: clamp(28px, 7.4vw, 48px); line-height: 1.15;
          background: linear-gradient(90deg, #0F2FA8, ${TP.blue} 50%, #0F2FA8); -webkit-background-clip: text; background-clip: text; color: transparent; }


        .sp-hadith { padding: 18px 20px 18px 34px; }
        .sp-hadith h3 { margin: 0 0 8px; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #6B819A; }
        .sp-hadith p { margin: 0; font-size: clamp(15px, 3.6vw, 17px); line-height: 1.65; color: #1F3A5A; }
        .sp-hadith .sp-hadith-src { margin-top: 10px; font-size: 13px; font-weight: 600; color: #6B819A; }
        .sp-hadith .sp-accent { left: 18px; top: 18px; bottom: 18px; width: 3px; }

        ${HIFZ_CSS}
        ${thilawaCss()}
        ${MOTIVATION_FONT_CSS}
        .sp-class-records + .sp-class-records { margin-top: 28px; }
        .sp-class-records-title { margin: 0 0 12px; font-size: 17px; font-weight: 700; color: #1d3f7a; }
        .sp-switch { display: flex; gap: 4px; padding: 4px; border-radius: 14px; background: #FFFFFF; border: 1px solid #E3ECF5; box-shadow: 0 1px 2px rgba(16,40,70,0.04); }
        .sp-switch button { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; border: none; border-radius: 12px; background: transparent; color: ${TP.navy}; font: inherit; font-weight: 700; font-size: 15px; cursor: pointer; }
        .sp-switch button[aria-selected="true"] { background: ${TP.gradStart}; color: #FFFFFF; box-shadow: none; }
        .sp-switch button:focus-visible { outline: 2px solid ${TP.blue}; outline-offset: 2px; }
        .sp-goal-line { margin: 12px 0 0; font-size: 15px; color: #1452A8; }
        .sp-lang-row { position: relative; display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 0 0 10px; padding: 0 6px; color: rgba(255,255,255,0.85); font-size: 13px; font-weight: 600; }
        /* Dashboard buttons scroll to these parts of the Hifz Tracker; keep them clear of the phone's top bar. */
        #hz-today, #hz-mistakes, #hz-revision { scroll-margin-top: 16px; }
        /* ---------- animations ---------- */
        @keyframes sp-rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
        @keyframes sp-accent { from { transform: scaleY(0); } to { transform: scaleY(1); } }

        /* The profile header stays still: no animations on it. */
        .sp-wrap > *:not(.sp-header) { animation: sp-rise 0.4s cubic-bezier(0.2, 0.8, 0.2, 1) backwards; }
        .sp-wrap > *:nth-child(2) { animation-delay: 0.07s; }
        .sp-wrap > *:nth-child(3) { animation-delay: 0.14s; }
        .sp-wrap > *:nth-child(4) { animation-delay: 0.21s; }
        .sp-wrap > *:nth-child(5) { animation-delay: 0.28s; }
        .sp-wrap > *:nth-child(6) { animation-delay: 0.35s; }
        .sp-wrap > *:nth-child(7) { animation-delay: 0.42s; }

        .sp-card { transition: border-color 0.2s ease, box-shadow 0.2s ease; }
        button.sp-card:hover { border-color: #C9DAEC; box-shadow: 0 1px 2px rgba(16,40,70,0.05), 0 8px 24px rgba(16,40,70,0.08); }

        .sp-flame { filter: drop-shadow(0 0 6px rgba(255,200,120,0.55)); }

        /* Quran icon riding at the end of the progress bar */
        /* Book icon: closed → cover opens → three pages turn → rests open → closes. 6s loop.
           Cover and pages turn around the spine (x = 32) by flipping scaleX through 0. */
        @keyframes sp-quran-float { 0%, 100% { transform: translate(-50%, -50%); } 50% { transform: translate(-50%, calc(-50% - 3px)); } }
        @keyframes sp-book-shift { 0%, 12% { transform: translateX(-14px); } 24%, 66% { transform: translateX(0); } 78%, 100% { transform: translateX(-14px); } }
        @keyframes sp-book-cover { 0%, 12% { transform: scaleX(1); } 24%, 66% { transform: scaleX(-1); } 78%, 100% { transform: scaleX(1); } }
        @keyframes sp-book-front { 0%, 17.9% { opacity: 1; } 18%, 71.9% { opacity: 0; } 72%, 100% { opacity: 1; } }
        @keyframes sp-book-inside { 0%, 17.9% { opacity: 0; } 18%, 71.9% { opacity: 1; } 72%, 100% { opacity: 0; } }
        @keyframes sp-book-page-1 { 0%, 23.9% { transform: scaleX(1); opacity: 0; } 24% { transform: scaleX(1); opacity: 1; } 34%, 66% { transform: scaleX(-1); opacity: 1; } 71.9% { transform: scaleX(-0.05); opacity: 1; } 72%, 100% { transform: scaleX(1); opacity: 0; } }
        @keyframes sp-book-page-2 { 0%, 33.9% { transform: scaleX(1); opacity: 0; } 34% { transform: scaleX(1); opacity: 1; } 44%, 66% { transform: scaleX(-1); opacity: 1; } 71.9% { transform: scaleX(-0.05); opacity: 1; } 72%, 100% { transform: scaleX(1); opacity: 0; } }
        @keyframes sp-book-page-3 { 0%, 43.9% { transform: scaleX(1); opacity: 0; } 44% { transform: scaleX(1); opacity: 1; } 54%, 66% { transform: scaleX(-1); opacity: 1; } 71.9% { transform: scaleX(-0.05); opacity: 1; } 72%, 100% { transform: scaleX(1); opacity: 0; } }
        @keyframes sp-quran-shine { 0%, 80% { transform: translateX(-12px) skewX(-20deg); } 100% { transform: translateX(34px) skewX(-20deg); } }
        .sp-bar-icon { animation: sp-quran-float 3s ease-in-out infinite; filter: drop-shadow(0 4px 6px rgba(13,79,133,0.35)); }
        .sp-book { transform: translateX(-14px); animation: sp-book-shift 6s ease-in-out infinite; }
        .sp-book-turn { transform-box: view-box; transform-origin: 32px 0; }
        .sp-book-cover { animation: sp-book-cover 6s ease-in-out infinite; }
        .sp-book-front { animation: sp-book-front 6s linear infinite; }
        .sp-book-inside { opacity: 0; animation: sp-book-inside 6s linear infinite; }
        .sp-book-page { opacity: 0; }
        .sp-book-page-1 { animation: sp-book-page-1 6s ease-in-out infinite; }
        .sp-book-page-2 { animation: sp-book-page-2 6s ease-in-out infinite; }
        .sp-book-page-3 { animation: sp-book-page-3 6s ease-in-out infinite; }
        .sp-quran-shine { animation: sp-quran-shine 6s ease-in-out infinite; }
        .sp-accent { transform-origin: top; animation: sp-accent 0.8s cubic-bezier(0.2, 0.8, 0.2, 1) 0.4s both; }

        @media (prefers-reduced-motion: reduce) {
          .sp-page *, .sp-page *::before, .sp-page *::after { animation: none !important; transition: none !important; }
        }


        @media (max-width: 520px) {
          .sp-header { gap: 12px; padding: 12px; }
          .sp-header-top { gap: 12px; }
        }
        @media (max-width: 420px) {
          .sp-streak-box { padding: 6px 10px; }
          .sp-motivation { padding-left: 44px; }
          .sp-hadith { padding-left: 48px; }
          .sp-accent { left: 16px; width: 7px; }
        }
      `}</style>

      {!ready && <>
        <img src={PATTERN_MAIN_URL} className="sp-page-pattern sp-page-pattern-top" alt="" aria-hidden="true" />
        <img src={PATTERN_MAIN_URL} className="sp-page-pattern sp-page-pattern-bottom" alt="" aria-hidden="true" />
      </>}
      {auth.status === "loading" && <main className="sp-wrap"><div className="hz-card hz-muted">{t("Loading…")}</div></main>}
      {/* Hifz students choose their target year the first time they open the portal. */}
      {ready && doesHifz && summary && !summary.hasGoal && (
        <GoalYearDialog required onSave={async (y) => { await repo.saveGoal(y); await refreshHifz(); }} />
      )}
      {ready && (
      <div className="tp-shell sp-shell tp-has-tabs">
        <style>{TP_SHARED_STYLES}</style>
        {navOpen && <div className="tp-backdrop" onClick={() => setNavOpen(false)} />}
        <div className={`tp-sidebar-wrap ${navOpen ? "tp-sidebar-wrap-open" : ""}`}>
          <nav className="tp-sidebar" aria-label={t("Student portal navigation")}>
            <img src={PATTERN_ON_BLUE_URL} className="tp-sidebar-pattern" alt="" aria-hidden="true" />
            <div className="tp-sidebar-logo"><img src={TP_LOGO_FULL_WHITE_URL} alt="Aflaah Quran Class" /></div>
            <div className="tp-sidebar-role">{t("Student Portal")}</div>
            <div className="tp-avatar-row">
              <span className="tp-avatar" aria-hidden="true"><StudentAvatarIcon size={30} /></span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="tp-avatar-name">{student.name}</div>
                <div className="tp-avatar-role">{student.student_code}</div>
              </div>
              {!DEMO && <span className="tp-bell-desktop"><NotificationBell onDark /></span>}
            </div>
            <div className="tp-nav">
              {nav.map(({ key, label, Icon }) => (
                <button
                  key={key}
                  type="button"
                  className={`tp-nav-item ${view === key ? "tp-nav-item-active" : ""}`}
                  aria-current={view === key ? "page" : undefined}
                  onClick={() => { setView(key); setNavOpen(false); }}
                >
                  <Icon size={18} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
            <div className="tp-sidebar-spacer" />
            <div className="sp-lang-row"><span>{t("Language")}</span><PortalLangSwitch onDark /></div>
            {!DEMO && (
              <button type="button" className="tp-logout" onClick={() => supabase.auth.signOut()}>
                <LogOut size={16} aria-hidden="true" />
                {t("Log out")}
              </button>
            )}
          </nav>
        </div>

      <div className="tp-content sp-content">
      <main key={view} className="sp-wrap">
        <section className="sp-card sp-grad sp-header" aria-label={t("Student profile")}>
          <div className="sp-header-top">
            <div className="sp-ident">
              <div className="sp-name">{student.name}</div>
              <div className="sp-id">{student.student_code}</div>
            </div>
            <div className="sp-streak-box" title={t("Streak")}>
              <Flame className="sp-flame" strokeWidth={2} aria-hidden="true" />
              <span className="sp-sr">{t("Streak")}:</span>
              <strong>{streakNow}</strong>
              <span className="sp-sr">{streakNow === 1 ? t("day") : t("days")}</span>
            </div>
          </div>
          <ol className="sp-week" aria-label={t("This week")}>
            {week.map((d) => (
              <li key={d.date} className={`sp-day sp-day-${d.state}`} title={`${t(d.name)}: ${t(WEEK_STATE[d.state])}`}>
                <span aria-hidden="true">{dv ? t(d.name).slice(0, 2) : d.letter}</span>
                <span className="sp-sr">{t(d.name)}: {t(WEEK_STATE[d.state])}</span>
              </li>
            ))}
          </ol>
        </section>

        {view === "hifz" && doesHifz && <HifzTracker repo={repo} />}
        {view === "hifz-progress" && doesHifz && (
          <HifzProgress repo={repo}>
            <section className="sp-card sp-motivation" aria-label={t("My motivation")}>
              <span className="sp-accent" aria-hidden="true" />
              <p {...motivationTextProps(quotes.hifz)}>{quotes.hifz.body}</p>
            </section>
            <section className="sp-card sp-hadith" aria-label={t("Hadith")}>
              <span className="sp-accent" aria-hidden="true" />
              <h3>{t("Hadith")}</h3>
              <p>{t(HADITH.text)}</p>
              <p className="sp-hadith-src">{t(HADITH.source)}</p>
            </section>
          </HifzProgress>
        )}
        {view === "my-plan" && planRepo && <MyHifzPlan repo={planRepo} memorised={summary?.memorized} />}
        {view === "holiday" && <HolidayPlanStudent repo={holidayRepo} plans={holidayPlans} setPlans={setHolidayPlans} studentName={student.name} studentCode={student.student_code} />}
        {view === "thilawa-class" && doesThilawa && <StudentClassReading classRepo={classRepo} data={thilawa} onGo={setView} />}
        {view === "thilawa" && doesThilawa && <ThilawaTracker data={thilawa} />}
        {view === "thilawa-assigned" && doesThilawa && <AssignedReading repo={thilawaRepo} data={thilawa} refresh={refreshThilawa} />}
        {view === "thilawa-free" && doesThilawa && <FreeReading repo={thilawaRepo} data={thilawa} refresh={refreshThilawa} />}
        {view === "demo-teacher-hifz" && DEMO && (
          <Suspense fallback={null}><TeacherHifzStudent student={{ id: student.id, name: student.name, studentCode: student.student_code }} repo={demoHifzTeacherRepo} /></Suspense>
        )}
        {view === "demo-teacher" && DEMO && (
          <>
            <TeacherClassPanel className={student.class_name} classRepo={demoClassTeacherRepo} teacherId="demo-teacher"
              students={[{ id: student.id, name: student.name, studentCode: student.student_code }]} makeStudentRepo={demoMakeStudentRepo} onClosed={refreshThilawa} />
            <Suspense fallback={null}><TeacherThilawaStudent student={{ id: student.id, name: student.name, studentCode: student.student_code }}
              repo={demoTeacherRepo} onChanged={refreshThilawa} /></Suspense>
          </>
        )}
        {(view === "attendance" || view === "finance") && <RecordsByClass student={student} view={view} demo={DEMO} />}
        {view === "check-reading" && !CHECK_READING_LIVE && (
          <section className="sp-card" aria-label={t("Check my Reading")} style={{ padding: "40px 24px", textAlign: "center" }}>
            <span aria-hidden="true" style={{ display: "inline-grid", placeItems: "center", width: 64, height: 64, borderRadius: 20, background: "#eaf1fb", color: "#2a5ea8", marginBottom: 14 }}><Mic size={30} /></span>
            <h2 style={{ margin: "0 0 6px", fontSize: 22, color: "#1d3f7a" }}>{t("Check my Reading")}</h2>
            <p style={{ margin: "0 0 14px", fontSize: 17, fontWeight: 700, color: "#2a5ea8" }}>{t("Developing… Launching soon")}</p>
            <p style={{ margin: 0, color: "#5b6b82" }}>{t("InshaAllah, you will soon be able to recite here and get your reading checked.")}</p>
          </section>
        )}
        {view === "check-reading" && CHECK_READING_LIVE && (
          <CheckMyReading studentId={student.id} demo={DEMO} tasks={[
            ...(doesHifz && summary ? hifzReadingTasks([...summary.overdue, ...summary.todayTasks].filter((t) => !t.completedAt), ACTIVITY_INFO, describeRange) : []),
            ...(doesThilawa && th ? th.assignments.filter((a) => !a.completedAt).map((a) => ({
              id: a.id, title: "Teacher's reading", sub: describePages(a.fromPage, a.toPage).split(" · ")[0], Icon: ListChecks, first: a.fromPage, last: a.toPage,
            })) : []),
          ]} />
        )}
        {view === "exams" && <StudentExams emptyText={t("No exams scheduled for you yet.")} demo={DEMO ? { rows: DEMO_EXAM_ROWS, reports: DEMO_EXAM_REPORTS } : null} />}

        {/* First on every dashboard, Hifz and Thilawa. */}
        {view === "dashboard" && holidayStep && <><style>{HOME_CSS}</style><NextStepButton step={holidayStep} /></>}

        {view === "dashboard" && doesHifz && doesThilawa && (
          <div className="sp-switch" role="tablist" aria-label={t("Dashboard")}>
            {[["hifz", "Hifz", BookOpenText], ["thilawa", "Thilawa", BookOpenCheck]].map(([key, label, Icon]) => (
              <button key={key} type="button" role="tab" aria-selected={dash === key} onClick={() => pickDash(key)}><Icon size={18} aria-hidden="true" />{t(label)}</button>
            ))}
          </div>
        )}

        {view === "dashboard" && dash === "thilawa" && (
          <ThilawaHome data={th} classReading={classState ? classState.reading : undefined} recitations={classState?.recitations} onGo={setView}>
            <section className="sp-card sp-hadith" aria-label={t("Hadith")}>
              <span className="sp-accent" aria-hidden="true" />
              <h3>{t("Hadith")}</h3>
              <p>{t(THILAWA_HADITH.text)}</p>
              <p className="sp-hadith-src">{t(THILAWA_HADITH.source)}</p>
            </section>
          </ThilawaHome>
        )}

        {view === "dashboard" && dash === "hifz" && (
        <div className="sh">
        <style>{HOME_CSS}</style>
        <NextStepButton step={hifzStep} loading={t("Loading your Hifz…")} />
        <QuickTiles tiles={hifzTiles} />

        <h2 className="sh-label">{t("My progress")}</h2>
        <button type="button" className="sp-card sp-tracker" aria-label={t("Hifz progress: {n}% memorised. Open Hifz progress", { n: percent })} onClick={() => setView("hifz-progress")}>
          <div className="sp-tracker-head">
            <span className="sp-tracker-icon" aria-hidden="true"><BookOpenText size={22} strokeWidth={1.9} /></span>
            <h2>{t("Hifz progress")}</h2>
            <span className="sp-pct"><CountUp value={percent} />%</span>
          </div>
          <div className="sp-bar-wrap">
            <div className="sp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
              <div className="sp-bar-fill" style={{ width: `${percent}%` }} />
            </div>
            {/* Kept inside the bar's ends so it never spills off the card at 0% or 100%. */}
            <span className="sp-bar-icon" style={{ left: `clamp(16px, ${percent}%, calc(100% - 16px))` }} aria-hidden="true">
              <QuranIcon />
            </span>
          </div>
          <div className="sp-tracker-foot">
            <span><span dir="ltr"><CountUp value={ayahsMemorized} /> / {TOTAL_AYAHS}</span> {t("ayaat")}</span>
            <span><CountUp value={percent} />% {t("completed")}</span>
          </div>
        </button>
        </div>
        )}
      </main>
      </div>
      <MobileTabBar tabs={studentTabs} onMore={() => setNavOpen(true)} moreActive={!studentTabs.some((t) => t.active)} showAlerts={!DEMO} />
      </div>
      )}
    </div>
  );
}
