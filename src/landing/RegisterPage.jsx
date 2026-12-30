import { Fragment, useState, useEffect, useCallback, useMemo } from "react";
import { CheckCircle2, Send, Upload, Landmark, FileText, Hourglass, ArrowLeft, ArrowRight, CalendarDays, Clock, Lock, Users, GraduationCap, ShieldCheck, ExternalLink, BookOpen, PenLine, Monitor, School } from "lucide-react";
import { BANK } from "../payments/slips.js";
import { ICONS, FormHeader } from "./parts.jsx";
import { CopyButton } from "../workshops/WorkshopPage.jsx";
import { RULES } from "./content.js";
import { useOfferings } from "./ClassesSection.jsx";
import {
  AGE_GROUPS, FORM_CATEGORY_ORDER, REG_SLIP_ACCEPT, REG_SLIP_PICK_MAX_BYTES, READING_LEVELS, groupsOf, readingLevelOf,
  loadOpenOfferings, submitRegistration, joinWaitlist, isFormOpen, registerPathOf, categoryOf, ageGroupOf, formKeyOf, formPath,
  fmtTimeRangeDv, fmtDaysDv, fmtMvrDv, PHYSICAL_FORM, physicalClassOf,
} from "../registrations/registrations.js";
import { CLASS_MODES, modeOf, normalMode } from "../classModes.js";
import { upcomingOffers } from "../feeOffers.js";
import { maldivesToday } from "../dates.js";

// Class registration, all in Dhivehi. There is one form for each class and
// age group, /register/<class>/<school|adults> (e.g. /register/tajweed/school),
// which the admin opens and closes on its own (Admin → Registrations → Form
// links). /register asks online or physical first: online lists the online
// classes (/register?part=online), physical the classes that have physical
// times now (/register?part=physical). /register/<class> lists its two age
// groups; these only lead to a form. Hifz is one form, /register/hifz,
// whose first step asks school students or adults (oneForm in
// registrations.js); /register/hifz/school and /adults open it with that
// already chosen. A class with one age group (SSC) has one form,
// /register/<class>.
//
// A form goes one step at a time: (Hifz: school students or adults; SSC:
// whether the student can read by looking,) a day
// and time — first online or physical classes, when the class has times in
// both (classModes.js; their fees and money are kept apart) — the student's details, the class rules to agree to (Hifz only,
// rulesAgreement), and last the registration fee and its transfer slip. It
// goes to Admin → Registrations; nothing here is shown publicly.
//
// The physical classes have one form of their own, /register/physical
// (PHYSICAL_FORM): school students or adults, then the class (school
// students: Akuru fili, Kalima, Thilawa, Hifz; adults: Thilawa, Hifz), then
// one of its physical times, and the same details, rules and fee steps. A
// full physical time is still listed: choosing it puts the visitor on its
// waiting list, with no fee and no slip (the last step says so instead).
const EMPTY = { name: "", nic: "", age: "", grade: "", atollIsland: "", viber: "" };
const STEP_NAMES = { group: "ކުލާސް", class: "ކުލާސް", level: "ކިޔެވުން", time: "ދުވަސް އަދި ގަޑި", details: "ދަރިވަރުގެ މަޢުލޫމާތު", rules: "ގަވާއިދުތައް", fee: "ރަޖިސްޓްރޭޝަން ފީ" };
const stepsFor = (cat) => [cat.oneForm && "group", cat.physical && "class", cat.levels && "level", "time", "details", cat.rulesAgreement && "rules", "fee"].filter(Boolean);
// The physical form calls its first step "students" (its second is the class);
// for a full time the last step is the waiting list.
const stepName = (cat, s, full) => (cat.physical && s === "group" ? "ދަރިވަރުން" : full && s === "fee" ? "ވެއިޓިންގ ލިސްޓް" : STEP_NAMES[s]);
// The rules shown on the Rules step: every part of the rules document but its
// introduction, in its own (Dhivehi) words.
const FORM_RULES = RULES.filter((c) => c.key !== "about");
const RULES_AGREE = "މަތީގައިވާ އަފްލާޙް ޤުރްއާން ކުލާހުގެ އުސޫލުތަކާއި ގަވާއިދުތައް އަޅުގަނޑު ކިޔައި، އެ ގަވާއިދުތަކަށް އަޅުގަނޑު އެއްބަސްވަމެވެ.";
// The physical form says it is for the classes attended in person.
const RULES_AGREE_PHYSICAL = "މަތީގައިވާ އަފްލާޙް ޤުރްއާން ކުލާހުގެ (ހާޒިރުވެގެން) އުސޫލުތަކާއި ގަވާއިދުތައް އަޅުގަނޑު ކިޔައި، އެ ގަވާއިދުތަކަށް އަޅުގަނޑު އެއްބަސްވަމެވެ.";
const GROUP_ICONS = { children: GraduationCap, adults: Users };
const LEVEL_ICONS = { reads: BookOpen, learning: PenLine };
const MODE_ICONS = { online: Monitor, physical: School };
const MODE_SUBS = { online: "ގޭގައި ތިބެގެން އޮންލައިންކޮށް ކިޔަވާ ކުލާސް", physical: "ކުލާހަށް ހާޟިރުވެގެން ކިޔަވާ ކުލާސް" };
const FULL_NOTE = "ކުލާސް ފުރިފައި · ވެއިޓިންގ ލިސްޓަށް ނަން ލިޔުއްވޭނެ";
const ERRORS = {
  closed: "މި ގަޑީގެ ރަޖިސްޓްރޭޝަން މިހާރު ބަންދުވެއްޖެ. ފަހަތަށް ގޮސް އެހެން ގަޑިއެއް ޚިޔާރުކުރައްވާ.",
  full: "މި ގަޑީގެ ކުލާސް މިހާރު ފުރިއްޖެ. އެހެން ގަޑިއެއް ޚިޔާރުކުރައްވާ.",
  grade: "މި ކުލާހަކީ ގުރޭޑު 6 އިން 10 އަށް ކިޔަވާ ދަރިވަރުންނަށް ހުޅުވާލެވިފައިވާ ކުލާހެކެވެ.",
  level: "ދަރިވަރަށް ބަލައިގެން ކިޔަވަން އެނގޭތޯ ޚިޔާރުކުރައްވާ.",
  bigSlip: "ސްލިޕް 20 MB އަށްވުރެ ބޮޑު. އެއަށްވުރެ ކުޑަ ފޮޓޯއެއް ނުވަތަ PDF އެއް އަޕްލޯޑް ކުރައްވާ.",
  slip: "ސްލިޕް އަޕްލޯޑް ނުކުރެވުނު. ފައިލް ބައްލަވާފައި އަލުން މަސައްކަތް ކުރައްވާ.",
  waiting: "މި އައިޑީ ކާޑު ނަންބަރުގައި ފޮނުއްވާފައިވާ ރަޖިސްޓްރޭޝަނެއް ޗެކްކުރުމަށް މިހާރުވެސް އިންތިޒާރުގައި އެބަހުރި. ވައިބަރުން ގުޅާނަން.",
  busy: "މިހާރު ވަރަށް ގިނަ ރަޖިސްޓްރޭޝަންތަކެއް ލިބެމުންދަނީ. އެއް ގަޑިއިރު ފަހުން އަލުން މަސައްކަތް ކުރައްވާ.",
  groupClosed: "މި ކުލާހުގެ ރަޖިސްޓްރޭޝަން މިހާރު ބަންދުވެއްޖެ.",
  rules: "ކުރިއަށް ދިއުމަށް ކުލާހުގެ ގަވާއިދުތަކަށް އެއްބަސްވެވަޑައިގަންނަވާ.",
  room: "މި ގަޑީގެ ކުލާހުގައި މިހާރު ޖާގަ ހުސްވެއްޖެ. ގަޑި ޚިޔާރުކުރައްވައިގެން ރަޖިސްޓަރީ ކުރެއްވޭނެ.",
  save: "ރަޖިސްޓްރޭޝަން ނުފޮނުވުނު. އަލުން މަސައްކަތް ކުރައްވާ.",
};

function Label({ text, required, htmlFor }) {
  return (
    <label className="ld-f-label" htmlFor={htmlFor}>
      <span className="ld-dv">{text}:{required && <b aria-hidden="true"> *</b>}</span>
    </label>
  );
}

function Card({ children, done }) {
  return (
    <section className="ld-sec ld-soft ld-rv">
      <div className="ld-wrap">
        <div className={`ld-rv-card ${done ? "ld-rv-done" : ""}`}>
          <FormHeader />
          {children}
        </div>
      </div>
    </section>
  );
}

function Head({ title, sub }) {
  return (
    <div className="ld-rv-head">
      <p className="ld-tag">ކުލާހަށް ރަޖިސްޓަރީވުން</p>
      <h1 className="ld-h2" style={{ margin: 0 }}>{title}</h1>
      {sub && <p className="ld-lead" style={{ margin: 0 }}>{sub}</p>}
    </div>
  );
}

// Where the visitor is: /register?cat=<class> (older home page links) counts
// as /register/<class>.
function startingPlace() {
  const place = registerPathOf() || { category: "", ageGroup: "" };
  const cat = new URLSearchParams(window.location.search).get("cat");
  if (!place.category && categoryOf(cat)) place.category = cat;
  return place;
}

export default function RegisterPage({ navigate }) {
  const [place] = useState(startingPlace);
  if (place.physical) {
    // ?class=<class>: chosen already on the list of physical classes.
    const cls = physicalClassOf(place.ageGroup, new URLSearchParams(window.location.search).get("class"));
    return <RegisterForm physical startGroup={place.ageGroup} startClass={cls?.category} navigate={navigate} />;
  }
  const only = place.category && groupsOf(place.category).length === 1 ? groupsOf(place.category)[0].key : "";
  if (place.category && (place.ageGroup || only || categoryOf(place.category).oneForm)) {
    return <RegisterForm category={place.category} startGroup={place.ageGroup || only} navigate={navigate} />;
  }
  if (place.category) return <AgeChooser category={place.category} navigate={navigate} />;
  const part = new URLSearchParams(window.location.search).get("part");
  if (part === "physical") return <PhysicalClassChooser navigate={navigate} />;
  if (part === "online") return <ClassChooser navigate={navigate} />;
  return <PartChooser navigate={navigate} />;
}

// /register: online or physical classes.
function PartChooser({ navigate }) {
  return (
    <Card>
      <Head title="ކުލާހުގެ ބާވަތް ޚިޔާރުކުރައްވާ" />
      <div className="ld-wz-options">
        {CLASS_MODES.map((m) => {
          const Icon = MODE_ICONS[m.key];
          return (
            <button key={m.key} type="button" className="ld-wz-option" onClick={() => navigate(`/register?part=${m.key}`)}>
              <span className="ld-icon"><Icon size={24} aria-hidden="true" /></span>
              <span className="ld-wz-option-text"><b>{m.dv}</b><small>{MODE_SUBS[m.key]}</small></span>
              <ArrowRight size={20} aria-hidden="true" />
            </button>
          );
        })}
      </div>
      <BackToSite navigate={navigate} />
    </Card>
  );
}

// /register?part=physical: the classes with physical times now, for school
// students and for adults. Each opens the physical form at its times.
function PhysicalClassChooser({ navigate }) {
  // Loaded here, not with useOfferings: a failed load must not read as "no classes".
  const [offerings, setOfferings] = useState(null);
  const [open, setOpen] = useState(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    Promise.all([loadOpenOfferings(), isFormOpen(PHYSICAL_FORM.key)])
      .then(([list, isOpen]) => { setOfferings(list); setOpen(isOpen !== false); })
      .catch(() => setFailed(true));
  }, []);
  useEffect(() => { load(); }, [load]);
  const loading = !failed && offerings === null;
  const groups = !offerings || !open ? [] : AGE_GROUPS.map((g) => ({
    ...g,
    classes: PHYSICAL_FORM.groups[g.key].classes
      .map((c) => ({ ...c, times: offerings.filter((o) => normalMode(o.mode) === "physical" && o.age_group === g.key && o.category === c.category) }))
      .filter((c) => c.times.length > 0),
  })).filter((g) => g.classes.length > 0);
  return (
    <Card>
      <Head title={modeOf("physical").dv} sub={PHYSICAL_FORM.dvBlurb} />
      {loading && <p className="ld-f-note">ކުލާސްތައް ލޯޑުވަނީ…</p>}
      {failed && (
        <>
          <p className="ld-rv-error" role="alert">ކުލާސްތައް ލޯޑެއް ނުކުރެވުނު. އިންޓަނެޓް ބައްލަވާފައި އަލުން މަސައްކަތް ކުރައްވާ.</p>
          <button type="button" className="ld-btn ld-btn-primary" onClick={load}>އަލުން މަސައްކަތް ކުރައްވާ</button>
        </>
      )}
      {offerings && !failed && groups.length === 0 && (
        <p className="ld-rv-error">{open ? "މިހާރު ހުޅުވިފައިވާ ފިޒިކަލް ކުލާހެއް ނެތް." : ERRORS.groupClosed}</p>
      )}
      {groups.map((g) => (
        <Fragment key={g.key}>
          <div className="ld-wz-title"><h2 className="ld-dv">{PHYSICAL_FORM.groups[g.key].dv}</h2><small className="ld-f-note">{g.dvSub}</small></div>
          <div className="ld-wz-options">
            {g.classes.map((c) => {
              const Icon = ICONS[categoryOf(c.category).icon];
              return (
                <button key={c.category} type="button" className="ld-wz-option" onClick={() => navigate(`${formPath(PHYSICAL_FORM.key)}/${g.slug}?class=${c.category}`)}>
                  <span className="ld-icon"><Icon size={24} aria-hidden="true" /></span>
                  <span className="ld-wz-option-text">
                    <b>{c.dv}</b>
                    {c.dvSub && <small>{c.dvSub}</small>}
                    {c.times.every((o) => o.is_full) && <span className="ld-wz-full">{FULL_NOTE}</span>}
                  </span>
                  <ArrowRight size={20} aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </Fragment>
      ))}
      <BackToParts navigate={navigate} />
    </Card>
  );
}

// /register?part=online: the online classes.
function ClassChooser({ navigate }) {
  return (
    <Card>
      <Head title="ކުލާހެއް ޚިޔާރުކުރައްވާ" sub="ކޮންމެ ކުލާހެއްގައި ސްކޫލް ދަރިވަރުންގެ ކުލާހާއި ބޮޑެތި މީހުންގެ ކުލާސް ވަކިން ހުންނާނެ." />
      <div className="ld-wz-options">
        {FORM_CATEGORY_ORDER.map((key) => {
          const c = categoryOf(key);
          const Icon = ICONS[c.icon];
          return (
            <button key={c.key} type="button" className="ld-wz-option" onClick={() => navigate(`/register/${c.key}`)}>
              <span className="ld-icon"><Icon size={24} aria-hidden="true" /></span>
              <span className="ld-wz-option-text"><b>{c.dvName}</b><small>{c.dvBlurb}</small></span>
              <ArrowRight size={20} aria-hidden="true" />
            </button>
          );
        })}
      </div>
      <BackToParts navigate={navigate} />
    </Card>
  );
}

// /register/<class>: its school students' and adults' forms.
function AgeChooser({ category, navigate }) {
  const c = categoryOf(category);
  return (
    <Card>
      <Head title={c.dvName} sub={c.dvBlurb} />
      <div className="ld-wz-title"><h2 className="ld-dv">ކުލާސް ޚިޔާރުކުރައްވާ</h2></div>
      <div className="ld-wz-options">
        {AGE_GROUPS.map((g) => {
          const Icon = GROUP_ICONS[g.key];
          return (
            <button key={g.key} type="button" className="ld-wz-option" onClick={() => navigate(formPath(formKeyOf(category, g.key)))}>
              <span className="ld-icon"><Icon size={24} aria-hidden="true" /></span>
              <span className="ld-wz-option-text"><b>{g.dv}</b><small>{g.dvSub}</small></span>
              <ArrowRight size={20} aria-hidden="true" />
            </button>
          );
        })}
      </div>
      <div className="ld-wz-nav">
        <button type="button" className="ld-btn ld-btn-outline" onClick={() => navigate("/register?part=online")}><ArrowLeft size={18} aria-hidden="true" /> އެހެން ކުލާހެއް</button>
      </div>
    </Card>
  );
}

// Back to choosing online or physical.
function BackToParts({ navigate }) {
  return (
    <div className="ld-wz-nav">
      <button type="button" className="ld-btn ld-btn-outline" onClick={() => navigate("/register")}><ArrowLeft size={18} aria-hidden="true" /> ފަހަތަށް</button>
    </div>
  );
}

function BackToSite({ navigate }) {
  return (
    <div className="ld-wz-nav">
      <button type="button" className="ld-btn ld-btn-outline" onClick={() => navigate("/")}><ArrowLeft size={18} aria-hidden="true" /> ވެބްސައިޓަށް</button>
    </div>
  );
}

// /register/<class>/<school|adults>, or /register/hifz: the form itself.
// startGroup: the age group in the address ("" when the form asks for it).
// physical: the physical classes' form, where the visitor chooses the class
// (startClass: one chosen before the form opened, so it starts at the times).
function RegisterForm({ category: fixedCategory, startGroup, startClass = "", navigate, physical = false }) {
  const [chosenCategory, setChosenCategory] = useState(startClass);
  const category = physical ? chosenCategory : fixedCategory;
  const cat = physical ? PHYSICAL_FORM : categoryOf(category);
  const steps = stepsFor(cat);
  const [ageGroup, setAgeGroup] = useState(startGroup || "");
  const formKey = physical ? PHYSICAL_FORM.key : formKeyOf(category, ageGroup);
  const physClass = physical ? physicalClassOf(ageGroup, category) : null;
  const groupName = (key) => (physical ? PHYSICAL_FORM.groups[key].dv : ageGroupOf(key).dv);
  const grp = ageGroupOf(ageGroup); // undefined until chosen on the one form
  const other = AGE_GROUPS.find((g) => g.key !== ageGroup);
  // Whether each age group's form is open ({ children: true, adults: false }),
  // null while loading. A form for one age group only checks its own.
  const [openGroups, setOpenGroups] = useState(null);
  useEffect(() => {
    // The physical form opens and closes as one, for both groups.
    if (physical) {
      isFormOpen(PHYSICAL_FORM.key).then((open) => setOpenGroups(Object.fromEntries(AGE_GROUPS.map((g) => [g.key, open !== false]))));
      return;
    }
    const groups = cat.oneForm ? AGE_GROUPS : AGE_GROUPS.filter((g) => g.key === startGroup);
    Promise.all(groups.map((g) => isFormOpen(formKeyOf(category, g.key))))
      .then((list) => setOpenGroups(Object.fromEntries(groups.map((g, i) => [g.key, list[i] !== false]))));
  }, [category, startGroup, cat.oneForm, physical]);
  const [offerings, reloadOfferings] = useOfferings();
  const [offeringId, setOfferingId] = useState("");
  const [classMode, setClassMode] = useState(""); // online | physical, when the class has both
  // The one form opened at /register/hifz/school starts with the group chosen.
  const [step, setStep] = useState(() => (startClass ? steps.indexOf("time") : cat.oneForm && startGroup ? 1 : 0));
  const at = steps[step];
  const [form, setForm] = useState(EMPTY);
  const [agreed, setAgreed] = useState(false);
  const [level, setLevel] = useState(""); // SSC: READING_LEVELS key
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [sentWaitlist, setSentWaitlist] = useState(false); // sent to a full time's waiting list

  // The age group in the address is closed: ask for the group instead.
  useEffect(() => {
    if (cat.oneForm && openGroups && ageGroup && !openGroups[ageGroup] && step > 0) { setAgeGroup(""); setStep(0); }
  }, [openGroups]); // eslint-disable-line react-hooks/exhaustive-deps

  const slots = useMemo(
    // SSC: only the times of the chosen reading level (the two levels are
    // never in one class; reading_level is empty for the other classes).
    // The physical form: only physical times; the other forms: only online
    // times (the physical classes have their own form).
    () => (offerings || []).filter((o) => o.category === category && o.age_group === ageGroup && (!o.reading_level || o.reading_level === level)
      && (normalMode(o.mode) === "physical") === physical),
    [offerings, category, ageGroup, level, physical],
  );
  // Online and physical times: the visitor chooses one part first when there
  // are times in both, then sees only that part's times.
  const slotModes = useMemo(() => CLASS_MODES.map((m) => m.key).filter((k) => slots.some((o) => normalMode(o.mode) === k)), [slots]);
  const askMode = slotModes.length > 1;
  // A part chosen for another age group or level may have no times here.
  const pickedMode = slotModes.includes(classMode) ? classMode : "";
  const shownSlots = askMode ? slots.filter((o) => normalMode(o.mode) === pickedMode) : slots;
  const offering = slots.find((o) => o.id === offeringId) || null;
  const ageError = grp?.ageError;
  const single = !physical && groupsOf(category).length === 1; // no age group to show (SSC)

  const go = (n) => { setError(""); setStep(n); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const field = (key) => ({ id: `rg-${key}`, value: form[key], onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })) });

  // The one form: choose (or change to) school students or adults, then the time.
  // On the physical form the classes differ by group, so a new group drops the class.
  const pickGroup = (key) => {
    if (key !== ageGroup) { setAgeGroup(key); setOfferingId(""); if (physical) setChosenCategory(""); }
    go(steps.indexOf(physical ? "class" : "time"));
  };
  // The physical form: the class, then its times.
  const pickClass = (key) => { if (key !== category) { setChosenCategory(key); setOfferingId(""); } go(steps.indexOf("time")); };
  // SSC: can the student read by looking? Then the time.
  // Each level has its own classes, so a time chosen for the other level is dropped.
  const pickLevel = (key) => { if (key !== level) { setLevel(key); setOfferingId(""); } go(steps.indexOf("time")); };

  const chooseFile = (e) => {
    const f = e.target.files?.[0] || null;
    if (f && f.size > REG_SLIP_PICK_MAX_BYTES) { setError("ސްލިޕް 20 MB އަށްވުރެ ބޮޑު. އެއަށްވުރެ ކުޑަ ފޮޓޯއެއް ނުވަތަ PDF އެއް އަޕްލޯޑް ކުރައްވާ."); e.target.value = ""; setFile(null); return; }
    setError("");
    setFile(f);
  };

  // Details → next step: the browser checks the fields; this checks the age fits.
  const detailsDone = (e) => {
    e.preventDefault();
    const age = Number(form.age);
    if (!cat.grades && ((grp.maxAge && age > grp.maxAge) || (grp.minAge && age < grp.minAge))) { setError(ageError); return; }
    go(step + 1);
  };

  const rulesDone = (e) => {
    e.preventDefault();
    if (!agreed) { setError(ERRORS.rules); return; }
    go(step + 1);
  };

  const submit = async (e) => {
    e.preventDefault();
    const full = !!offering.is_full;
    if (!full && !file) { setError("ރަޖިސްޓްރޭޝަން ފީ ޖަމާކުރި ސްލިޕް އަޕްލޯޑް ކުރައްވާ."); return; }
    setBusy(true);
    setError("");
    try {
      if (full) {
        await joinWaitlist({
          form: formKey, classId: offering.id, name: form.name.trim(), nic: form.nic.trim(), age: Number(form.age),
          atollIsland: form.atollIsland.trim(), viber: form.viber.trim(), agreed,
        });
        setSentWaitlist(true); setSent(true);
        window.scrollTo(0, 0);
        return;
      }
      await submitRegistration({
        form: formKey, classId: offering.id, name: form.name.trim(), nic: form.nic.trim(), age: Number(form.age),
        atollIsland: form.atollIsland.trim(), viber: form.viber.trim(), agreed,
        grade: cat.grades ? Number(form.grade) : null, level: cat.levels ? level : null, file,
      });
      setSent(true);
      window.scrollTo(0, 0);
    } catch (err) {
      if (err.message === "form-closed") {
        setOpenGroups((m) => ({ ...m, [ageGroup]: false }));
        if (cat.oneForm) { setAgeGroup(""); setOfferingId(""); setChosenCategory(""); go(0); setError(ERRORS.groupClosed); }
        return;
      }
      if (err.message === "full" || err.message === "closed" || err.message === "room") {
        // The time filled up (or was closed) meanwhile: offer the times again.
        setOfferingId(""); reloadOfferings(); go(steps.indexOf("time")); setError(ERRORS[err.message]); return;
      }
      if (err.message === "level") { go(steps.indexOf("level")); setError(ERRORS.level); return; }
      if (err.message === "rules") { setAgreed(false); go(steps.indexOf("rules")); setError(ERRORS.rules); return; }
      setError(err.message === "age" ? ageError : ERRORS[err.message] || ERRORS.save);
    } finally {
      setBusy(false);
    }
  };

  const restart = () => {
    setForm(EMPTY); setAgreed(false); setLevel(""); setFile(null); setOfferingId(""); setClassMode(""); setChosenCategory(""); setSent(false); setSentWaitlist(false);
    if (cat.oneForm) setAgeGroup("");
    go(0);
  };
  // The physical form's heading names the class once it is chosen.
  const className = physClass && step > steps.indexOf("class") ? physClass.dv : cat.dvName;
  const title = grp && !single ? `${className} · ${groupName(ageGroup)}` : className;

  if (openGroups === null) return <section className="ld-sec ld-soft ld-rv" />;
  if (!Object.values(openGroups).some(Boolean)) {
    return (
      <Card done>
        <Lock size={44} aria-hidden="true" />
        <h1 className="ld-h2">މިހާރު ރަޖިސްޓްރޭޝަން ބަންދު</h1>
        <p className="ld-lead">{title}<br />މި ކުލާހުގެ ރަޖިސްޓްރޭޝަން މިހާރު ބަންދުކޮށްފައިވަނީ. އަންނަ ފަހަރުގެ ރަޖިސްޓްރޭޝަނަށް އަޅުގަނޑުމެންގެ ޕޯސްޓަރުތަކަށް ސަމާލުކަން ދެއްވާ.</p>
      </Card>
    );
  }

  if (sent) {
    return (
      <Card done>
        <CheckCircle2 size={52} aria-hidden="true" />
        <h1 className="ld-h2">ޝުކުރިއްޔާ!</h1>
        {sentWaitlist ? (
          <>
            <p className="ld-rv-big">ވެއިޓިންގ ލިސްޓަށް ނަން ލިޔެވިއްޖެ.</p>
            <p className="ld-lead">ކުލާހުގައި ޖާގަ ހުސްވުމުން ވައިބަރުން ގުޅާނަން. ރަޖިސްޓްރޭޝަން ފީ ދައްކަންވާނީ ކުލާހުގައި ޖާގަ ލިބުމުންނެވެ. އިން ޝާ الله</p>
          </>
        ) : (
          <>
            <p className="ld-rv-big">ރަޖިސްޓްރޭޝަން ފޮނުވިއްޖެ.</p>
            <p className="ld-lead">ޤުރްއާން ކުލާހުގެ ފަރާތުން ބައިވެރި ވެފައިވާ ކުލާހުގެ ވައިބަރ ގުރޫޕްއަށް އެޑްކޮށްލަ ދެއްވާނަން އަދި އިތުރު މައުލޫމާތު ވަކިން ހިއްސާކޮށްލަ ދެއްވާނަން! އިން ޝާ الله</p>
          </>
        )}
        <button type="button" className="ld-btn ld-btn-outline" onClick={restart}>އެހެން ދަރިވަރަކު ރަޖިސްޓަރީ ކުރައްވާ</button>
      </Card>
    );
  }

  const back = step > 0 && (
    <button type="button" className="ld-btn ld-btn-outline" onClick={() => go(step - 1)}><ArrowLeft size={18} aria-hidden="true" /> ފަހަތަށް</button>
  );
  const timeStep = steps.indexOf("time");
  const levelStep = steps.indexOf("level");
  const classStep = steps.indexOf("class");
  const picks = [
    cat.oneForm ? step > 0 && grp && { step: 0, text: groupName(ageGroup) } : { step: -1, text: title, fixed: true },
    classStep >= 0 && step > classStep && physClass && { step: classStep, text: physClass.dv },
    levelStep >= 0 && step > levelStep && level && { step: levelStep, text: readingLevelOf(level).dv },
    step > timeStep && offering && askMode && { step: timeStep, text: modeOf(normalMode(offering.mode)).dv, mode: true },
    step > timeStep && offering && { step: timeStep, text: `${fmtDaysDv(offering.days)} · ${fmtTimeRangeDv(offering.start_time, offering.end_time)}` },
  ].filter(Boolean);

  return (
    <Card>
      <Head title={title} sub={grp && !single ? `${cat.dvBlurb} · ${grp.dvSub}` : cat.dvBlurb} />

      <ol className="ld-wz-steps" aria-label="ފިޔަވަޅުތައް" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map((s, i) => (
          <li key={s} className={i === step ? "on" : i < step ? "done" : ""} aria-current={i === step ? "step" : undefined}>
            <span className="ld-wz-num">{i < step ? <CheckCircle2 size={16} aria-hidden="true" /> : i + 1}</span>
            <span className="ld-wz-name">{stepName(cat, s, offering?.is_full)}</span>
          </li>
        ))}
      </ol>

      <div className="ld-wz-picks">
        {picks.map((p) => (
          p.fixed
            ? <span key={p.step} className="ld-wz-pick ld-wz-pick-fixed">{p.text}</span>
            : <button key={`${p.step}${p.mode ? "m" : ""}`} type="button" className="ld-wz-pick" onClick={() => { if (p.mode) setClassMode(""); go(p.step); }} title="ބަދަލުކުރައްވާ">{p.text}</button>
        ))}
      </div>

      <div className="ld-wz-title">
        <h2 className="ld-dv">ފިޔަވަޅު {step + 1}: {stepName(cat, at, offering?.is_full)}</h2>
      </div>

      {at === "group" && (
        <>
          <div className="ld-wz-options">
            {AGE_GROUPS.map((g) => {
              const Icon = GROUP_ICONS[g.key];
              const open = openGroups[g.key];
              return (
                <button key={g.key} type="button" className={`ld-wz-option ${ageGroup === g.key ? "on" : ""}`} disabled={!open} onClick={() => pickGroup(g.key)}>
                  <span className="ld-icon"><Icon size={24} aria-hidden="true" /></span>
                  <span className="ld-wz-option-text"><b>{groupName(g.key)}</b><small>{open ? g.dvSub : "މިހާރު ރަޖިސްޓްރޭޝަން ބަންދު"}</small></span>
                  <ArrowRight size={20} aria-hidden="true" />
                </button>
              );
            })}
          </div>
          {error && <p className="ld-rv-error" role="alert">{error}</p>}
        </>
      )}

      {at === "class" && grp && (
        <>
          <div className="ld-wz-options">
            {PHYSICAL_FORM.groups[ageGroup].classes.map((c) => {
              const Icon = ICONS[categoryOf(c.category).icon];
              return (
                <button key={c.category} type="button" className={`ld-wz-option ${category === c.category ? "on" : ""}`} onClick={() => pickClass(c.category)}>
                  <span className="ld-icon"><Icon size={24} aria-hidden="true" /></span>
                  <span className="ld-wz-option-text"><b>{c.dv}</b>{c.dvSub && <small>{c.dvSub}</small>}</span>
                  <ArrowRight size={20} aria-hidden="true" />
                </button>
              );
            })}
          </div>
          {error && <p className="ld-rv-error" role="alert">{error}</p>}
        </>
      )}

      {at === "level" && (
        <>
          <div className="ld-wz-options">
            {READING_LEVELS.map((l) => {
              const Icon = LEVEL_ICONS[l.key];
              return (
                <button key={l.key} type="button" className={`ld-wz-option ${level === l.key ? "on" : ""}`} onClick={() => pickLevel(l.key)}>
                  <span className="ld-icon"><Icon size={24} aria-hidden="true" /></span>
                  <span className="ld-wz-option-text"><b>{l.dv}</b></span>
                  <ArrowRight size={20} aria-hidden="true" />
                </button>
              );
            })}
          </div>
          {error && <p className="ld-rv-error" role="alert">{error}</p>}
        </>
      )}

      {at === "time" && (
        <>
          {offerings === null && <p className="ld-f-note">ކުލާހުގެ ގަޑިތައް ލޯޑުވަނީ…</p>}
          {offerings && slots.length === 0 && <p className="ld-rv-error">މި ކުލާހަށް މިހާރު ހުޅުވިފައިވާ ގަޑިއެއް ނެތް. ވެއިޓިންގ ލިސްޓަށް ނަން ލިޔުއްވުމަށް އަޅުގަނޑުމެންނާ ގުޅުއްވާ.</p>}
          {askMode && !pickedMode && (
            <div className="ld-wz-options">
              {slotModes.map((k) => {
                const Icon = MODE_ICONS[k];
                return (
                  <button key={k} type="button" className="ld-wz-option" onClick={() => { setClassMode(k); setError(""); }}>
                    <span className="ld-icon"><Icon size={24} aria-hidden="true" /></span>
                    <span className="ld-wz-option-text"><b>{modeOf(k).dv}</b><small>{MODE_SUBS[k]}</small></span>
                    <ArrowRight size={20} aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          )}
          {askMode && pickedMode && (
            <div className="ld-wz-picks" style={{ marginBottom: "10px" }}>
              <button type="button" className="ld-wz-pick" onClick={() => setClassMode("")} title="ބަދަލުކުރައްވާ">{modeOf(pickedMode).dv}</button>
            </div>
          )}
          <div className="ld-wz-options">
            {shownSlots.map((o) => (
              <button key={o.id} type="button" className={`ld-wz-option ld-wz-slot ${offeringId === o.id ? "on" : ""}`} onClick={() => { setOfferingId(o.id); go(timeStep + 1); }}>
                <span className="ld-wz-option-text">
                  <b><CalendarDays size={17} aria-hidden="true" />{fmtDaysDv(o.days)}</b>
                  <span className="ld-wz-time"><Clock size={16} aria-hidden="true" />{fmtTimeRangeDv(o.start_time, o.end_time)}</span>
                  {o.is_full && <span className="ld-wz-full">{FULL_NOTE}</span>}
                  <span className="ld-wz-fee">މަހު ފީ: {fmtMvrDv(o.monthly_fee)}</span>
                  {upcomingOffers(normalMode(o.mode), o.monthly_fee, maldivesToday().slice(0, 7)).map((x) => (
                    <span key={x.month} className="ld-wz-fee">{x.dv}: {fmtMvrDv(x.fee)}</span>
                  ))}
                  {o.note && <small>{o.note}</small>}
                </span>
                <ArrowRight size={20} aria-hidden="true" />
              </button>
            ))}
          </div>
          {error && <p className="ld-rv-error" role="alert">{error}</p>}
        </>
      )}

      {at === "details" && (
        <form className="ld-wz-form" onSubmit={detailsDone}>
          <div className="ld-f">
            <Label text="ދަރިވަރުގެ ފުރިހަމަ ނަން" required htmlFor="rg-name" />
            <input className="ld-input" {...field("name")} dir="auto" required maxLength={80} autoComplete="name" />
          </div>
          {cat.grades && (
            <div className="ld-f">
              <Label text="ކިޔަވާ ގުރޭޑު" required htmlFor="rg-grade" />
              <select className="ld-input" {...field("grade")} required>
                <option value="" disabled>ގުރޭޑު ޚިޔާރުކުރައްވާ</option>
                {cat.grades.map((g) => <option key={g} value={g}>ގުރޭޑު {g}</option>)}
              </select>
            </div>
          )}
          <div className="ld-f">
            <Label text="ޢުމުރު" required htmlFor="rg-age" />
            <input className="ld-input" {...field("age")} type="number" inputMode="numeric" dir="ltr" required min={3} max={100} />
            {!cat.grades && <small className="ld-f-note">{grp.dvSub}</small>}
          </div>
          <div className="ld-f">
            <Label text="އައިޑީ ކާޑު ނަންބަރު" required htmlFor="rg-nic" />
            <input className="ld-input" {...field("nic")} dir="ltr" required minLength={4} maxLength={20} placeholder="A123456" autoCapitalize="characters" />
          </div>
          <div className="ld-f">
            <Label text="އަތޮޅާއި ރަށް" required htmlFor="rg-atollIsland" />
            <input className="ld-input" {...field("atollIsland")} dir="auto" required maxLength={80} placeholder="މިސާލު: ކ. މާލެ" />
          </div>
          <div className="ld-f">
            <Label text="ވައިބަރ ނަންބަރު" required htmlFor="rg-viber" />
            <input className="ld-input" {...field("viber")} type="tel" inputMode="tel" dir="ltr" required minLength={5} maxLength={20} pattern="[+0-9 \-]{5,20}" placeholder="7xxxxxx" autoComplete="tel" />
          </div>
          {error && <p className="ld-rv-error" role="alert">{error}</p>}
          {error === ageError && (!cat.oneForm || openGroups[other.key]) && (
            <button type="button" className="ld-btn ld-btn-outline" onClick={() => (cat.oneForm ? pickGroup(other.key) : navigate(formPath(formKeyOf(category, other.key))))}>{cat.oneForm ? groupName(other.key) : other.dvForm} <ArrowRight size={18} aria-hidden="true" /></button>
          )}
          <div className="ld-wz-nav">
            {back}
            <button type="submit" className="ld-btn ld-btn-primary">ކުރިއަށް <ArrowRight size={18} aria-hidden="true" /></button>
          </div>
        </form>
      )}

      {at === "rules" && (
        <form className="ld-wz-form" onSubmit={rulesDone} noValidate>
          <div className={`ld-rg-rules ${error === ERRORS.rules ? "bad" : ""}`}>
            <div className="ld-rg-pay-head"><ShieldCheck size={20} aria-hidden="true" /> {physical ? `${className}: އުސޫލުތަކާއި ގަވާއިދުތައް` : "ކުލާހުގެ އުސޫލުތަކާއި ގަވާއިދުތައް"}</div>
            <p>ރަޖިސްޓަރީވުމުގެ ކުރިން ތިރީގައިވާ ގަވާއިދުތައް ކިޔުއްވާ.</p>
            <div className="ld-rg-rules-list" tabIndex={0} aria-label="ކުލާހުގެ ގަވާއިދުތައް">
              {FORM_RULES.map((c) => (
                <section key={c.key}>
                  <h3>{c.title.dv}</h3>
                  {c.cards.map((card, i) => (
                    <div key={card.num || i}>
                      {card.title && <h4><span dir="ltr">{card.num}</span> {card.title.dv}</h4>}
                      {card.intro && <p>{card.intro.dv}</p>}
                      <ol>
                        {card.items.map((item) => <li key={item.en}>{item.term && <b>{item.term.dv}: </b>}{item.dv}</li>)}
                      </ol>
                    </div>
                  ))}
                </section>
              ))}
            </div>
            <a className="ld-rg-rules-link" href="/rules" target="_blank" rel="noopener">ގަވާއިދުތައް ވެބްސައިޓުގައި ބައްލަވާ <ExternalLink size={15} aria-hidden="true" /></a>
            <label className="ld-rg-check">
              <input type="checkbox" checked={agreed} onChange={(e) => { setAgreed(e.target.checked); setError(""); }} />
              <span>{physical ? RULES_AGREE_PHYSICAL : RULES_AGREE}</span>
            </label>
          </div>
          {error && <p className="ld-rv-error" role="alert">{error}</p>}
          <div className="ld-wz-nav">
            {back}
            <button type="submit" className="ld-btn ld-btn-primary">ކުރިއަށް <ArrowRight size={18} aria-hidden="true" /></button>
          </div>
        </form>
      )}

      {at === "fee" && offering?.is_full && (
        <form className="ld-wz-form" onSubmit={submit}>
          <div className="ld-rg-pay">
            <div className="ld-rg-pay-head"><Hourglass size={20} aria-hidden="true" /> ވެއިޓިންގ ލިސްޓަށް ނަން ލިޔުއްވުން</div>
            <p>މި ގަޑީގެ ކުލާސް ފުރިފައިވާތީ ވެއިޓިންގ ލިސްޓަށް ނަން ލިޔެވޭނެ. ވެއިޓިންގ ލިސްޓަށް ރަޖިސްޓްރޭޝަން ފީ ނުދައްކަވާ.</p>
            <p>ކުލާހުގައި ޖާގަ ހުސްވުމުން ވައިބަރުން ގުޅާނަން. ރަޖިސްޓްރޭޝަން ފީ ދައްކަންވާނީ ޖާގަ ލިބުމުންނެވެ.</p>
          </div>
          {error && <p className="ld-rv-error" role="alert">{error}</p>}
          <div className="ld-wz-nav">
            {back}
            <button type="submit" className="ld-btn ld-btn-primary" disabled={busy}>
              <Send size={18} aria-hidden="true" />{busy ? "ފޮނުވަނީ…" : "ވެއިޓިންގ ލިސްޓަށް ފޮނުވާ"}
            </button>
          </div>
        </form>
      )}

      {at === "fee" && offering && !offering.is_full && (
        <form className="ld-wz-form" onSubmit={submit}>
          <div className="ld-rg-pay">
            <div className="ld-rg-pay-head"><Landmark size={20} aria-hidden="true" /> {`${fmtMvrDv(offering.registration_fee)}ގެ ރަޖިސްޓްރޭޝަން ފީ ދައްކަވާ`}</div>
            <p>ތިރީގައިވާ އެކައުންޓަށް ފައިސާ ޓްރާންސްފަރ ކުރައްވާފައި، ޓްރާންސްފަރ ސްލިޕް އަޕްލޯޑް ކުރައްވާ.</p>
            <dl>
              <dt>ބޭންކް</dt><dd dir="ltr">{BANK.bank}</dd>
              <dt>އެކައުންޓުގެ ނަން</dt><dd dir="ltr">{BANK.accountName}</dd>
              <dt>އެކައުންޓް ނަންބަރު</dt><dd className="ld-rg-acc-row"><span className="ld-rg-acc" dir="ltr">{BANK.accountNumber}</span><CopyButton text={BANK.accountNumber} /></dd>
            </dl>
            <div className="ld-f">
              <Label text="ފައިސާ ޖަމާކުރި ސްލިޕް" required htmlFor="rg-slip" />
              <label className={`ld-rg-file ${file ? "on" : ""}`} htmlFor="rg-slip">
                {file ? <FileText size={20} aria-hidden="true" /> : <Upload size={20} aria-hidden="true" />}
                <span>{file ? <span dir="ltr">{file.name}</span> : "ސްލިޕްގެ ފޮޓޯއެއް ނުވަތަ PDF އެއް އަޕްލޯޑް ކުރައްވާ (20 MB އަށްވުރެ ކުޑަ)"}</span>
              </label>
              <input id="rg-slip" className="ld-rg-file-input" type="file" accept={REG_SLIP_ACCEPT} onChange={chooseFile} />
            </div>
          </div>
          {error && <p className="ld-rv-error" role="alert">{error}</p>}
          <div className="ld-wz-nav">
            {back}
            <button type="submit" className="ld-btn ld-btn-primary" disabled={busy}>
              <Send size={18} aria-hidden="true" />{busy ? "ފޮނުވަނީ…" : "ރަޖިސްޓްރޭޝަން ފޮނުވާ"}
            </button>
          </div>
        </form>
      )}
    </Card>
  );
}

