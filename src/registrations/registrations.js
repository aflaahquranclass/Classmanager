// Class registration: the class times offered on the website (web_classes,
// Admin → Registrations → Website classes), and the registrations sent
// through /register (class_registrations). Database: supabase/migrations/
// 20261028_class_registrations.sql, 20261029_registration_classes.sql and
// 20261030_web_classes.sql.

import { supabase } from "../supabaseClient.js";
import { shrinkSlip, SLIP_MAX_BYTES, SLIP_PICK_MAX_BYTES } from "../payments/shrinkSlip.js";

export const CATEGORIES = [
  { key: "tajweed", en: "Tajweed (Tilawa)", dv: "ތަޖްވީދު (ތިލާވާ)", blurb: "Recite the Quran correctly with the rules of tajweed.", icon: "mic",
    dvName: "ތަޖްވީދު ކުލާސް", dvBlurb: "ކީރިތި ޤުރުއާން ބަލައިގެން ކިޔެވުމާއި ތަޖްވީދުގެ ފިލާވަޅުތައް" },
  { key: "hifz", en: "Hifz", dv: "ހިތުދަސްކުރުން", blurb: "Memorise the Quran with a daily plan and revision.", icon: "book",
    dvName: "ހިފްޡު ކުލާސް", dvBlurb: "ކީރިތި ޤުރުއާން ހިތުދަސްކުރާ ކުލާސް",
    // The form has a Rules step: the visitor must agree to the class rules
    // (the database checks it too, see 20261203_hifz_rules_agreement.sql).
    rulesAgreement: true,
    // One form for both age groups (/register/hifz): its first step asks
    // school students or adults. Each age group still opens and closes on its
    // own (hifz-school, hifz-adults).
    oneForm: true },
  { key: "foundation", en: "Foundation", dv: "ފައުންޑޭޝަން", blurb: "Start from the letters and kalimah, and learn to read.", icon: "baby",
    dvName: "ފައުންޑޭޝަން ކުލާސް", dvBlurb: "ކިޔަވަން ފަށައިގަންނަ މަރުޙަލާއަށް ޚާއްޞަ ކުލާސް" },
  // SSC Quran exam preparation (/register/ssc, poster brand/ssc-quran):
  // school students from grade 6 up, any age. Its form asks first whether
  // the student can read by looking (levels), and the grade instead of an
  // age limit. Not on the home page (home: false). Set 1 and Set 2 of each
  // time, 8 students each, and the two levels in separate classes at the
  // same times: 20261211_ssc_class.sql, 20261212_ssc_separate_levels.sql.
  { key: "ssc", en: "SSC Quran", dv: "SSC ޤުރްއާން", blurb: "Prepare for the SSC Quran exam, from grade 6.", icon: "award",
    dvName: "SSC ޤުރްއާން ކުލާސް", dvBlurb: "SSC ޤުރްއާން މާއްދާއަށް ތައްޔާރުވުން · ގުރޭޑު 6 މަތީގެ ކޮންމެ ދަރިވަރަކަށް",
    ageGroups: ["children"], levels: true, grades: [6, 7, 8, 9, 10], home: false },
  // Physical classes only (school students): offered on the physical form
  // (PHYSICAL_FORM), not on a form of their own or the home page.
  { key: "akurufili", en: "Akuru fili", dv: "އަކުރު ފިލި", blurb: "Learn the letters and their vowel signs, at the class.", icon: "baby",
    dvName: "އަކުރު ފިލި ކުލާސް", dvBlurb: "އަކުރާއި ފިލި ދަސްކުރުން",
    ageGroups: ["children"], physicalOnly: true, home: false },
  { key: "kalima", en: "Kalima", dv: "ކަލިމަ", blurb: "Learn to read words of the Quran, at the class.", icon: "star",
    dvName: "ކަލިމަ ކުލާސް", dvBlurb: "ކަލިމަ ކިޔަވަން ދަސްކުރުން",
    ageGroups: ["children"], physicalOnly: true, home: false },
];
// The physical classes' form (/register/physical, Admin → Registrations →
// Form links): school students or adults first, then the class, then one of
// its physical times. Its own form key opens and closes it.
export const PHYSICAL_FORM = {
  key: "physical", en: "Physical classes", physical: true, oneForm: true, rulesAgreement: true,
  dvName: "ޤުރްއާން ކުލާސް (ހާޒިރުވެގެން)", dvBlurb: "ކުލާހަށް ހާޒިރުވެގެން ކިޔަވާ ކުލާސްތައް",
  groups: {
    children: {
      dv: "ސުކޫލް ދަރިވަރުން",
      classes: [
        { category: "akurufili", dv: "އަކުރު ފިލި ކުލާސް (ހާޒިރުވެގެން)" },
        { category: "kalima", dv: "ކަލިމަ ކުލާސް (ހާޒިރުވެގެން)" },
        { category: "tajweed", dv: "ތިލާވާ ކުލާސް (ހާޒިރުވެގެން)", dvSub: "ތަޖުވީދުގެ ހަމަތަކާއިއެކު ހަތިމްކުރުން" },
        { category: "hifz", dv: "ހިފްޡު ކުލާސް (ހާޒިރުވެގެން)", dvSub: "ކީރިތި ޤުރްއާން ހިތުދަސްކުރުން" },
      ],
    },
    adults: {
      dv: "ބޮޑެތިމީހުން",
      classes: [
        { category: "tajweed", dv: "ތިލާވާ ކުލާސް (ހާޒިރުވެގެން)", dvSub: "ތަޖުވީދުގެ ހަމަތަކާއިއެކު ހަތިމްކުރުން" },
        { category: "hifz", dv: "ހިފްޡު ކުލާސް (ހާޒިރުވެގެން)", dvSub: "ކީރިތި ޤުރްއާން ހިތުދަސްކުރުން" },
      ],
    },
  },
};
// The class as the physical form names it, e.g. "ތިލާވާ ކުލާސް (ހާޒިރުވެގެން)"
// ("attending in person" is in the name so nobody takes it for the online class).
export const physicalClassOf = (ageGroup, category) => PHYSICAL_FORM.groups[ageGroup]?.classes.find((c) => c.category === category);
// The SSC form's first step: whether the student can read the Quran by looking.
export const READING_LEVELS = [
  { key: "reads", dv: "ދަރިވަރަށް ކީރިތި ޤުރްއާން ބަލައިގެން ކިޔަވަން އިނގޭ", en: "Reads by looking" },
  { key: "learning", dv: "ދަރިވަރަށް ކީރިތި ޤުރްއާން ބަލައިގެން ކިޔަވަން ނޭގޭ", en: "Can't read by looking yet" },
];
export const readingLevelOf = (key) => READING_LEVELS.find((l) => l.key === key);
// The order the registration forms list the classes in.
export const FORM_CATEGORY_ORDER = ["hifz", "tajweed", "foundation", "ssc"];
// Every class has a school students' class (15 and under) and an adults'
// class (16 and above). The keys stay "children" and "adults" in the
// database; "slug" is the form's address (/register/hifz/school).
export const AGE_GROUPS = [
  { key: "children", slug: "school", en: "School students", sub: "15 and under", maxAge: 15,
    dv: "ސްކޫލް ދަރިވަރުންގެ ކުލާސް", dvSub: "ޢުމުރުން 15 އަހަރާއި ދަށް", dvForm: "ސްކޫލް ދަރިވަރުންގެ ކުލާހުގެ ފޯމު",
    ageError: "މި ކުލާހަކީ ޢުމުރުން 15 އަހަރާއި ދަށުގެ ދަރިވަރުންނަށް ޚާއްޞަ ކުލާހެކެވެ. ބޮޑެތި މީހުންގެ ކުލާހުގެ ފޯމު ފުރުއްވާ." },
  { key: "adults", slug: "adults", en: "Adults", sub: "16 and above", minAge: 16,
    dv: "ބޮޑެތި މީހުންގެ ކުލާސް", dvSub: "ޢުމުރުން 16 އަހަރާއި މަތި", dvForm: "ބޮޑެތި މީހުންގެ ކުލާހުގެ ފޯމު",
    ageError: "މި ކުލާހަކީ ޢުމުރުން 16 އަހަރާއި މަތީގެ މީހުންނަށް ޚާއްޞަ ކުލާހެކެވެ. ސްކޫލް ދަރިވަރުންގެ ކުލާހުގެ ފޯމު ފުރުއްވާ." },
];
export const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAYS_DV = { Sun: "އާދިއްތަ", Mon: "ހޯމަ", Tue: "އަންގާރަ", Wed: "ބުދަ", Thu: "ބުރާސްފަތި", Fri: "ހުކުރު", Sat: "ހޮނިހިރު" };

// The age groups a class has: both, unless it lists its own (SSC: school
// students only).
export const groupsOf = (category) => {
  const only = CATEGORIES.find((c) => c.key === category)?.ageGroups;
  return only ? AGE_GROUPS.filter((g) => only.includes(g.key)) : AGE_GROUPS;
};

// One registration form for each class and age group (/register/<class>/<age>),
// written in Dhivehi; the admin opens and closes each one. /register and
// /register/<class> only help the visitor pick a form.
export const FORMS = [
  ...FORM_CATEGORY_ORDER.flatMap((category) => groupsOf(category).map((g) => ({
    key: `${category}-${g.slug}`, category, ageGroup: g.key,
    en: `${CATEGORIES.find((c) => c.key === category).en} · ${g.en}`,
  }))),
  { key: PHYSICAL_FORM.key, category: "", ageGroup: "", en: PHYSICAL_FORM.en, physical: true },
];
export const formOf = (key) => FORMS.find((f) => f.key === key);
export const formKeyOf = (category, ageGroup) => FORMS.find((f) => f.category === category && f.ageGroup === ageGroup)?.key || "";
export const formPath = (key) => {
  const f = formOf(key);
  if (!f) return "/register";
  if (f.physical) return "/register/physical";
  return categoryOf(f.category)?.oneForm || groupsOf(f.category).length === 1 ? `/register/${f.category}` : `/register/${f.category}/${ageGroupOf(f.ageGroup).slug}`;
};
export const formUrl = (key) => {
  const { hostname, origin } = window.location;
  const base = ["localhost", "127.0.0.1"].includes(hostname) ? origin : "https://aflaahqc.com";
  return `${base}${formPath(key)}`;
};
// What a /register… address points at: { category, ageGroup } ("" when not
// chosen yet), or null if it isn't a registration address. The physical form
// (/register/physical, /register/physical/school …): { physical: true, … }.
export const registerPathOf = (pathname = window.location.pathname) => {
  const m = pathname.match(/^\/register(?:\/([a-z]+))?(?:\/([a-z]+))?\/?$/);
  if (!m) return null;
  if (m[1] === PHYSICAL_FORM.key) {
    const g = AGE_GROUPS.find((x) => x.slug === m[2]);
    return m[2] && !g ? null : { physical: true, category: "", ageGroup: g ? g.key : "" };
  }
  const category = categoryOf(m[1]) ? m[1] : "";
  const group = category && groupsOf(category).find((g) => g.slug === m[2]);
  if ((m[1] && !category) || (m[2] && !group)) return null;
  return { category, ageGroup: group ? group.key : "" };
};

export const REG_BUCKET = "registration-slips";
export { SLIP_MAX_BYTES as REG_SLIP_MAX_BYTES, SLIP_PICK_MAX_BYTES as REG_SLIP_PICK_MAX_BYTES };
export const REG_SLIP_ACCEPT = "image/jpeg,image/png,image/webp,image/heic,application/pdf";

export function categoryOf(key) { return CATEGORIES.find((c) => c.key === key); }
export function ageGroupOf(key) { return AGE_GROUPS.find((a) => a.key === key); }

// "16:30" → "4:30 pm"
export function fmtTime(t) {
  const [h, m] = (t || "").split(":").map(Number);
  if (Number.isNaN(h)) return t || "";
  return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}
// A website class time: "4:30 pm – 6:00 pm", or "4:30 pm" when it has no
// end time (only the start is needed, Admin → Registrations → Website classes).
export const fmtTimeRange = (start, end) => (end ? `${fmtTime(start)} – ${fmtTime(end)}` : fmtTime(start));
export const fmtDays = (days) => {
  const list = DAYS.filter((d) => (days || []).includes(d));
  return list.length === 7 ? "Every day" : list.join(", ");
};
// The same in Dhivehi for the registration forms, in 24-hour time: "16:30
// ހަވީރު", "18:20 މަޣްރިބު ނަމާދަށްފަހު", "އާދިއްތަ، ހޯމަ", "100 ރުފިޔާ". From
// 18:00 to 19:29 is after maghrib (isha is about 19:25 in Male').
const partDv = (h, m) => {
  if (h < 12) return "ހެނދުނު";
  if (h < 16) return "މެންދުރުފަހު";
  if (h < 18) return "ހަވީރު";
  if (h * 60 + (m || 0) < 19 * 60 + 30) return "މަޣްރިބު ނަމާދަށްފަހު";
  return "ރޭގަނޑު";
};
const hhmm = (h, m) => `${String(h).padStart(2, "0")}:${String(m || 0).padStart(2, "0")}`;
export function fmtTimeDv(t) {
  const [h, m] = (t || "").split(":").map(Number);
  if (Number.isNaN(h)) return t || "";
  return `${hhmm(h, m)} ${partDv(h, m)}`;
}
// "18:30 – 19:15 މަޣްރިބު ނަމާދަށްފަހު": the part of the day once when both
// ends share it.
export const fmtTimeRangeDv = (start, end) => {
  if (!end) return fmtTimeDv(start);
  const [h1, m1] = (start || "").split(":").map(Number);
  const [h2, m2] = end.split(":").map(Number);
  if (Number.isNaN(h1) || Number.isNaN(h2)) return `${fmtTimeDv(start)} – ${fmtTimeDv(end)}`;
  const p1 = partDv(h1, m1), p2 = partDv(h2, m2);
  return p1 === p2 ? `${hhmm(h1, m1)} – ${hhmm(h2, m2)} ${p1}` : `${fmtTimeDv(start)} – ${fmtTimeDv(end)}`;
};
export const fmtDaysDv = (days) => {
  const list = DAYS.filter((d) => (days || []).includes(d));
  return list.length === 7 ? "ކޮންމެ ދުވަހަކު" : list.map((d) => DAYS_DV[d]).join("، ");
};
export const fmtMvrDv = (n) => `${Number(n).toLocaleString("en", { maximumFractionDigits: 2 })} ރުފިޔާ`;
export const fmtMvr = (n) => `MVR ${Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
export const offeringLabel = (o) => `${categoryOf(o.category)?.en} · ${ageGroupOf(o.age_group)?.en} · ${fmtDays(o.days)} ${fmtTimeRange(o.start_time, o.end_time)}`;

// Whether a form is taking registrations: true, false, or null if unknown.
export async function isFormOpen(form) {
  const { data, error } = await supabase.from("registration_forms").select("is_open").eq("form", form).maybeSingle();
  return error || !data ? null : data.is_open;
}

// The class times offered on the website, sorted by start time:
// [{ id, category, age_group, days, start_time, end_time, registration_fee, monthly_fee, note,
//    reading_level, mode, is_full }] (reading_level: the SSC level a time is for, else null;
//    is_full: a full physical time, listed for its waiting list)
export async function loadOpenOfferings() {
  const { data, error } = await supabase.rpc("public_class_times");
  if (error) throw new Error(error.message);
  return data || [];
}

// Uploads the slip under new/ and files the application. The visitor can't
// read the file back; only admins can. agreed: they ticked the class rules
// (needed for a class with rulesAgreement). grade and level: the SSC class's
// grade (6–10) and reading level (READING_LEVELS); left out for the others.
export async function submitRegistration({ form, classId, name, nic, age, atollIsland, viber, agreed, grade = null, level = null, file: picked }) {
  const file = await shrinkSlip(picked);
  if (file.size > SLIP_MAX_BYTES) throw new Error("bigSlip");
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const path = `new/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const up = await supabase.storage.from(REG_BUCKET).upload(path, file, { contentType: file.type || undefined });
  if (up.error) throw new Error("slip");
  const { error } = await supabase.rpc("submit_registration", {
    p_form: form, p_class_id: classId, p_name: name, p_nic: nic, p_age: age,
    p_atoll_island: atollIsland, p_viber: viber, p_slip_path: path, p_agreed: agreed === true,
    ...(grade != null || level ? { p_grade: grade, p_level: level } : {}),
  });
  if (error) {
    const m = error.message;
    throw new Error(m.includes("form is closed") ? "form-closed" : m.includes("not open") ? "closed" : m.includes("class is full") ? "full"
      : m.includes("age does not fit") ? "age" : m.includes("grade does not fit") ? "grade" : m.includes("reading level") ? "level"
      : m.includes("rules agreement") ? "rules"
      : m.includes("already waiting") ? "waiting" : m.includes("too many") ? "busy" : "save");
  }
}

// A full physical time's waiting list: the same details, no slip and no fee
// (20261227_physical_waitlist.sql). Errors as submitRegistration's, and
// "room" when a place has opened meanwhile.
export async function joinWaitlist({ form, classId, name, nic, age, atollIsland, viber, agreed }) {
  const { error } = await supabase.rpc("join_waitlist", {
    p_form: form, p_class_id: classId, p_name: name, p_nic: nic, p_age: age,
    p_atoll_island: atollIsland, p_viber: viber, p_agreed: agreed === true,
  });
  if (error) {
    const m = error.message;
    throw new Error(m.includes("form is closed") ? "form-closed" : m.includes("not open") ? "closed" : m.includes("has room") ? "room"
      : m.includes("age does not fit") ? "age" : m.includes("rules agreement") ? "rules"
      : m.includes("already waiting") ? "waiting" : m.includes("too many") ? "busy" : "save");
  }
}

// Short-lived link for the admin to view a slip.
export async function regSlipUrl(path) {
  const { data, error } = await supabase.storage.from(REG_BUCKET).createSignedUrl(path, 600);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}
