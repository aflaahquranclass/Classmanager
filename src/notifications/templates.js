// Message templates: the fixed wording for the payment reminder and the
// welcome message (sent by SMS and email), with {placeholders} filled in per
// student. A template written in
// Dhivehi gets the student's name, days, month and fee in Dhivehi too.

import { nameToThaana } from "../exams/thaanaNames.js";
import { hasThaana } from "./thaanaKeyboard.js";

export const TEMPLATES = [
  {
    key: "welcome",
    label: "Welcome message",
    hint: "Sent to a newly registered student with their class details.",
    placeholders: ["name", "student_id", "class", "teacher", "days", "time", "fee"],
  },
  {
    key: "payment_reminder",
    label: "Payment reminder",
    hint: "Sent to students who haven't paid the month's fee.",
    placeholders: ["name", "student_id", "month", "fee", "class"],
  },
  {
    key: "registration_welcome",
    label: "Registration welcome — English",
    hint: "Sent when you accept a student who registered on the website and choose English. Add Student ID, Portal link and One-time password to send their student portal login too. You can change it for one student in the Accept box.",
    placeholders: ["class_type", "days", "time", "fee", "name", "class", "teacher", "student_id", "link", "password"],
  },
  {
    key: "registration_welcome_dv",
    label: "Registration welcome — Dhivehi",
    hint: "The same message in Dhivehi, sent when you choose ދިވެހި in the Accept box.",
    placeholders: ["class_type", "days", "time", "fee", "name", "class", "teacher", "student_id", "link", "password"],
  },
  {
    key: "portal_login",
    label: "Student portal login",
    hint: "Sent from Students → All students (Send login) or Students → Edit, with the student's Student ID and a new one-time password.",
    placeholders: ["name", "student_id", "password", "link"],
  },
  {
    key: "exam_schedule",
    label: "Exam schedule",
    hint: "Sent from Exams → Schedule Exams (Send exam message) to every student in an exam, with their own date, time, examiner and part. Write it in Dhivehi and the details come out in Dhivehi.",
    placeholders: ["name", "student_id", "exam", "exam_parts", "exam_date", "exam_time", "examiner"],
  },
];

// Student details that can go into a message written under Send or a saved
// template, filled in for each student.
export const MESSAGE_PLACEHOLDERS = ["name", "student_id", "class", "teacher", "days", "time", "fee", "month", "login", "link", "password"];

// The text of a message in the chosen language — "en", "dv" or "both"
// (Dhivehi first, then English) — each part filled in separately so the
// Dhivehi part gets Dhivehi details and the English part English ones.
// fill(text, "en" | "dv").
export function messageText(lang, en, dv, fill = (t) => t) {
  const parts = lang === "en" ? [["en", en]] : lang === "dv" ? [["dv", dv]] : [["dv", dv], ["en", en]];
  return parts.map(([l, t]) => [l, (t || "").trim()]).filter(([, t]) => t).map(([l, t]) => fill(t, l)).join("\n\n");
}

// Where students sign in; filled in as {link}.
export const STUDENT_PORTAL_LINK = "https://students.aflaahqc.com";

// Used until the admin saves their own wording under Templates.
export const DEFAULT_TEMPLATE_BODIES = {
  payment_reminder: "އައްސަލާމް ޢަލައިކުމް،\n\nމިމަހުގެ ފީ ބަލައިގަތުމުގެ އެންމެ ފަހު ދުވަހަކީ 15 ވާ އަންގާރަ ދުވަސްކަމުން، ދަރިވަރުގެ ފީ ދެއްކެވުމަށް ހަދާންކޮށްލަދެމެވެ.\n\nދަރިވަރުގެ ނަން: {name}\nކުލާސް : {class}\nފީ ދަށްކަންޖެހޭ މަސް: {month}\nމަހުފީ : {fee}\nފައިން : 0\n\nޖުމުލަ: {fee}\nއެކައުންޓް ނަންބަރު:\n 7770000229485\nއެކައުންޓް ނަން:\nAFLAAH QURAN CLASS\n\nއިދާރާ ވައިބަރ: 9715441\n\n\nނޯޓް: މި މަހުގެ 15 ވަނަ ދުވަހަށްފަހު ފީ ބައިގަނެވޭނީ 100 ރ ގެ ޖޫރިމަނާ އަކާ އެކުގަކަމުގަ ދަންނަވަމެވެ. ފީ ޖަމާކުރެއްވުމަށްފަހު އިދާރާ ވައިބަރ: 9715441 ސްލިޕް ފޮނުވާލަދެއްވުން އެދެމެވެ. ފިދައްކަވާފައި ވާނަމަ އަލުން ސްލިޕް ފޮނުވާލަ ދެއްވުން އެދެމެވެ.\n\nޝުކުރިއްޔާ!\n\n- ފައިނޭންސް | އަފްލާޙް ޤުރްއާން ކުލާސް",
  registration_welcome_dv: "އައްސަލާމް ޢަލައިކުމް.\n\nއަފްލާޙް ޤުރްއާން ކްލާހަށް ތިޔަ ދަރިވަރަށް މަރުޙަބާ ދަންނަވަމެވެ. ތިރީގައި ބަޔާންކުރެވިފައިވާ ކުލާހަށް ދަރިވަރު މިހާރު ވަނީ ރަޖިސްޓްރީ ކުރެވިފައެވެ. ކުލާސް ފެށުމުގެ ކުރިން، ކްލާހުގެ ވައިބަރ ގްރޫޕަށް ދަރިވަރު އެޑްކުރެވޭނެ ވާހަކަ ދަންނަވަމެވެ.\n\nކްލާހުގެ ތަފްޞީލު:\n• ކްލާސް: {class_type}\n• ކިޔަވައިދޭ ދުވަސްތައް: {days}\n• ގަޑި: {time}\n• މަހު ފީ: {fee}\n\nއިތުރު މަޢުލޫމާތެއް ސާފުކުރެއްވުމަށް 9715441 މި ނަންބަރުގެ ވައިބަރ މެދުވެރިކޮށް މެސެޖް ކުރެއްވުން އެދެމެވެ.\n\nމާތް ﷲ ތިޔަ ދަރިވަރުގެ ކިޔެވުމުގައި ބަރަކާތް ލައްވައި، ފުރިހަމަ ކާމިޔާބީ މިންވަރުކުރައްވާށިއެވެ! އާމީން.",
  registration_welcome: "Assalaamu alaikum.\n\nWelcome to Aflaah Quran Class. The student is now registered in the class below. Before the class starts, they will be added to the class Viber group.\n\nClass details:\n• Class: {class_type}\n• Days: {days}\n• Time: {time}\n• Monthly fee: {fee}\n\nFor more information, please message us on Viber at 9715441.\n\nMay Allah bless the student's studies and grant them full success. Ameen.",
  exam_schedule: "ޢައްސަލާމް ޢަލައިކުމް !\n\nތިރީގައި މިވަނީ ތިޔަ ދަރިވަރުގެ ހިފްޡު އިމްތިހާނުގެ ތާވަލެވެ.\n\nދަރިވަރުގެ ނަން: {name}\nއިމްތިހާން އޮތް ދުވަސް: {exam_date}\nއިމްތިހާން އޮތް ވަގުތު: {exam_time}\n\nނޯޓް:\nއިމްތިހާން ލިންކަށް ޖޮއިން ކުރާނީ އެދަރިވަރަކަށް ދީފައިވާ ވަގުތުގައެވެ. 5 މިނެޓް ލަސްވެއްޖެ ނަމަ މި މަހުގެ އިމްތިހާން ނުލިބުމަކީ އެކަށީގެންވާ ކަމެކެވެ. ދެވިފައިވާ ވަގުތަށް ދަރިވަރުންނަށް ޖޮއިން ވުމަށް އުޒުރުވެރިވާނަމަ އިދާރާޔަށް (އިދާރާ ވައިބަރ 9715441) 3 ގަޑިއިރު ކުރިން އެކަން އަންގަންވާނެއެވެ. ހުރިހާ ދަރިވަރުންވެސް އިމްތިހާނުގައި ކެމެރާ އޮންކުރަންވާނެއެވެ.\n\nއިމްތިހާނުގެ ލިންކު ދަރިވަރުންނަށް އިދާރާ އިން ވައިބަރ މެދުވެރިކޮށް ފޮނުވާނެއެވެ.\n\n- އަފްލާޙް ޤުރްއާން ކުލާހުގެ އިމްތިހާން ކޮމެޓީ",
  portal_login: "Assalaamu Alaikum,\n\nStudent Login Information\n\nPlease find the student's login details below:\n\nStudent ID: {student_id}\nOnline Password: {password}\nWebsite: {link}\n\nJazaakAllahu Khairan.\n\nAflaah Quran Class Office Administration",
};

export const PLACEHOLDER_LABELS = {
  name: "Student name", student_id: "Student ID", class: "Class", class_type: "Class type chosen", teacher: "Teacher",
  days: "Class days", time: "Class time", fee: "Monthly fee", month: "Month",
  password: "One-time password", link: "Portal link", login: "Login details",
  exam: "Exam name", exam_parts: "Exam part (juz / pages)", exam_date: "Exam date", exam_time: "Exam time", examiner: "Examiner",
};

// Email subject lines, in the template's language.
export const welcomeSubject = (body) => (hasThaana(body) ? "އަފްލާޙް ޤުރްއާން ކްލާހަށް މަރުޙަބާ" : "Welcome to Aflaah Quran Class");
export const reminderSubject = (body, month) => (hasThaana(body) ? `ފީ ދެއްކުމަށް ހަނދާންކޮށްދިނުން` : `Fee reminder — ${month}`);

// An SMS segment is 160 GSM characters, or 70 when the text has anything
// outside GSM (e.g. Thaana); long messages are split into 153 / 67 per part.
// MessageOwl refuses a message longer than this many parts (10 parts is 670
// characters of Dhivehi, 1530 of English), so every recipient fails.
export const SMS_MAX_PARTS = 10;

const isUnicodeSms = (text) => /[^\x0A\x0D\x20-\x7E£¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ¡ÄÖÑÜ§¿äöñüà€]/.test(text);

export function smsParts(text) {
  if (!text) return 0;
  const unicode = isUnicodeSms(text);
  const single = unicode ? 70 : 160, multi = unicode ? 67 : 153;
  return text.length <= single ? 1 : Math.ceil(text.length / multi);
}

// The most characters one SMS message can have (SMS_MAX_PARTS parts).
export const smsMaxChars = (text) => SMS_MAX_PARTS * (isUnicodeSms(text || "") ? 67 : 153);

const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS_DV = ["ޖަނަވަރީ", "ފެބުރުވަރީ", "މާރިޗު", "އޭޕްރީލް", "މެއި", "ޖޫން", "ޖުލައި", "އޮގަސްޓު", "ސެޕްޓެމްބަރު", "އޮކްޓޫބަރު", "ނޮވެމްބަރު", "ޑިސެމްބަރު"];
const DAYS_EN = { Sun: "Sunday", Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday" };
const DAYS_DV = { Sun: "އާދިއްތަ", Mon: "ހޯމަ", Tue: "އަންގާރަ", Wed: "ބުދަ", Thu: "ބުރާސްފަތި", Fri: "ހުކުރު", Sat: "ހޮނިހިރު" };

function time12(t) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  if (!Number.isFinite(h)) return t;
  return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

const fmtFee = (n) => (Number(n) || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });

// Dhivehi time of day for a class time: "ރޭގަނޑު 8:15 އިން 9:00 އަށް".
function partOfDayDv(h) {
  if (h >= 5 && h < 12) return "ހެނދުނު";
  if (h >= 12 && h < 15) return "މެންދުރު";
  if (h >= 15 && h < 18) return "ހަވީރު";
  return "ރޭގަނޑު";
}
function timeRangeDv(start, end) {
  const plain = (t) => { const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, "0")}`; };
  return `${partOfDayDv(Number(start.split(":")[0]))} ${plain(start)} އިން ${plain(end)} އަށް`;
}
// "އާދިއްތަ، އަންގާރަ އަދި ބުރާސްފަތި"
const listDv = (items) => (items.length > 1 ? `${items.slice(0, -1).join("، ")} އަދި ${items[items.length - 1]}` : items.join(""));

// The class type and age group a student chose on the website, e.g.
// "ބޮޑެތި މީހުންގެ ޙިފްޡު ކްލާސް" / "Adults' Hifz class".
const CLASS_TYPE = {
  tajweed: { en: "Tajweed (Tilawa)", dv: "ތަޖްވީދު (ތިލާވާ)" },
  hifz: { en: "Hifz", dv: "ޙިފްޡު" },
  foundation: { en: "Foundation", dv: "ފައުންޑޭޝަން" },
  ssc: { en: "SSC Quran", dv: "SSC ޤުރްއާން", noAge: true },
};
// No age group (a student added by hand): just "ޙިފްޡު ކްލާސް" / "Hifz class".
function classTypeLabel(classType, dv) {
  const type = CLASS_TYPE[classType?.category];
  if (!type) return "";
  const age = type.noAge ? "" : classType.ageGroup === "children" ? (dv ? "ކުޑަކުދިންގެ " : "Children's ") : classType.ageGroup === "adults" ? (dv ? "ބޮޑެތި މީހުންގެ " : "Adults' ") : "";
  return dv ? `${age}${type.dv} ކްލާސް` : `${age}${type.en} class`;
}

// A current student's class type, from their class name ("Hifz Class B05",
// "Thilawa Class B12") or, failing that, their student portal programs.
function guessClassType(student) {
  const name = (student.className || "").toLowerCase();
  if (/hifz|hifl/.test(name)) return { category: "hifz" };
  if (/thilaw|tilaw|tajweed|tajwid/.test(name)) return { category: "tajweed" };
  if (/foundation|qaid|qaa?idha/.test(name)) return { category: "foundation" };
  const programs = student.programs || [];
  if (programs.length === 1) return { category: programs[0] === "hifz" ? "hifz" : "tajweed" };
  return null;
}

// Class names are typed in English ("Hifz Class B05 (21:30)"); a Dhivehi
// message gets the words in Dhivehi and keeps the batch code and time.
const CLASS_WORDS_DV = { hifz: "ޙިފްޡު", thilawa: "ތިލާވަތު", tilawa: "ތިލާވަތު", tajweed: "ތަޖްވީދު", foundation: "ފައުންޑޭޝަން", class: "ކްލާސް", weekend: "ހަފްތާ ބަންދު" };
const classNameDv = (name) => name.replace(/[A-Za-z]+/g, (w) => CLASS_WORDS_DV[w.toLowerCase()] || w).replace(/\s{2,}/g, " ").trim();

// {login}: where and with what the student signs in. Passwords aren't kept
// (only Supabase Auth has them), so it's the portal link and Student ID; empty
// for someone without a Student ID.
function loginDetails(code, dv) {
  if (!code) return "";
  return dv ? `ދަރިވަރުންގެ ޕޯޓަލް: ${STUDENT_PORTAL_LINK}\nސްޓޫޑެންޓް އައިޑީ: ${code}` : `Student portal: ${STUDENT_PORTAL_LINK}\nStudent ID: ${code}`;
}

// {password} in a message from Send: a student without a portal login is
// given one with a new one-time password as it's sent. Anyone who already
// signs in keeps their own password, so they get "own" instead; "none" when a
// login couldn't be made; "later" stands in for it in the preview.
export const PASSWORD_WORDING = {
  own: { en: "(the password you chose)", dv: "(ތިޔަ ހަދާފައިވާ ޕާސްވޯޑް)" },
  none: { en: "(ask the class office)", dv: "(ކްލާސް އޮފީހުން ސާފުކުރައްވާ)" },
  later: { en: "•••••••• (made when you send)", dv: "•••••••• (ފޮނުވާއިރު ހެދޭނެ)" },
};

// The exam details of a student's exam message ({exam}, {exam_date}, …).
// exam: { title, date ("2026-12-20"), start / end ("09:00"), examiner, parts: [{ exam_type, juz, from_page, to_page }] }
const DAY_KEYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const PART_NAMES = { new_juz: { en: "New juz", dv: "އައު ޖުޒު" }, muraja: { en: "Muraja'ah", dv: "މުރާޖަޢާ" }, thilawa: { en: "Thilawa", dv: "ތިލާވަތު" } };
function examPartText(p, dv) {
  const name = (PART_NAMES[p.exam_type] || PART_NAMES.muraja)[dv ? "dv" : "en"];
  const what = p.exam_type === "thilawa"
    ? (p.to_page && p.to_page !== p.from_page ? `${dv ? "ޞަފްޙާ" : "Pages"} ${p.from_page}–${p.to_page}` : `${dv ? "ޞަފްޙާ" : "Page"} ${p.from_page}`)
    : `${dv ? "ޖުޒު" : "Juz"} ${[...(p.juz || [])].sort((a, b) => a - b).join(", ")}`;
  return `${name} (${what})`;
}
export function examValues(exam, dv) {
  if (!exam) return {};
  const [y, m, d] = (exam.date || "").split("-").map(Number);
  const day = y ? DAY_KEYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] : null;
  const date = !y ? "" : dv ? `${DAYS_DV[day]} ${d} ${MONTHS_DV[m - 1]} ${y}` : `${DAYS_EN[day]}, ${d} ${MONTHS_EN[m - 1]} ${y}`;
  const start = (exam.start || "").slice(0, 5), end = (exam.end || "").slice(0, 5);
  const plainDv = (t) => { const [h, mm] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(mm || 0).padStart(2, "0")}`; };
  const time = !start ? "" : dv
    ? (end ? timeRangeDv(start, end) : `${partOfDayDv(Number(start.split(":")[0]))} ${plainDv(start)}`)
    : (end ? `${time12(start)} - ${time12(end)}` : time12(start));
  const parts = (exam.parts || []).map((p) => examPartText(p, dv));
  return {
    exam: exam.title || "",
    exam_date: date,
    exam_time: time,
    examiner: exam.examiner ? (dv ? exam.examinerDv || nameToThaana(exam.examiner) : exam.examiner) : "",
    exam_parts: dv ? listDv(parts) : parts.join(" and "),
  };
}

// student: { name, studentCode, className, fee, schedule: { days, startTime, endTime } }
// ctx: { teacherName, monthKey ("2026-10"), dvNames: { [englishName]: thaana }, password,
//        classType: { category, ageGroup } (website registrations),
//        exam: a scheduled exam's details (see examValues),
//        dv: true / false — the message's language when the caller knows it
//        (a Dhivehi message may be just "{name}") }
export function fillTemplate(body, student, ctx = {}) {
  const dv = ctx.dv ?? hasThaana(body);
  const sched = student.schedule || {};
  const days = (sched.days || []).map((d) => (dv ? DAYS_DV : DAYS_EN)[d] || d);
  const [y, m] = (ctx.monthKey || "").split("-").map(Number);
  const dvName = (n) => (n ? ctx.dvNames?.[n] || nameToThaana(n) : "");
  const values = {
    name: dv ? dvName(student.name) : student.name || "",
    student_id: student.studentCode || "",
    class: dv ? classNameDv(student.className || "") : student.className || "",
    teacher: dv ? dvName(ctx.teacherName) : ctx.teacherName || "",
    class_type: classTypeLabel(ctx.classType || guessClassType(student), dv),
    days: dv ? listDv(days) : days.join(", "),
    time: !sched.startTime ? "" : dv ? timeRangeDv(sched.startTime, sched.endTime) : `${time12(sched.startTime)} - ${time12(sched.endTime)}`,
    fee: dv ? `-/${fmtFee(student.fee)} ރުފިޔާ` : `MVR ${fmtFee(student.fee)}`,
    month: m ? (dv ? `${MONTHS_DV[m - 1]} ${y}` : `${MONTHS_EN[m - 1]} ${y}`) : "",
    password: ctx.password || "",
    link: STUDENT_PORTAL_LINK,
    login: loginDetails(student.studentCode, dv),
    ...examValues(ctx.exam, dv),
  };
  return body.replace(/\{(\w+)\}/g, (all, key) => (key in values ? values[key] : all)).replace(/[ \t]{2,}/g, " ").trim();
}
