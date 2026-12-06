// A workshop's sign-up page (aflaahqc.com/workshop/<slug>), all in Dhivehi
// and styled like its poster: the heading, speaker or topics, date and fee,
// then the form. Someone adds one or more people (full name, age if the
// workshop asks for it, permanent address, Viber number), sees the total
// (fee × people), pays by bank transfer (the account number can be copied)
// and attaches the slip. A workshop with choices (the holiday workshops) also
// has the visitor pick one; its fee is then the chosen one's. Workshops are
// listed in workshops.js.

import { useState } from "react";
import { CheckCircle2, Send, Upload, FileText, Landmark, Copy, Check, Plus, Trash2, Users, CalendarDays, Clock, Video, Banknote, Lock, ArrowLeft, ArrowRight, Presentation, PenTool, BookOpen, Layers, CircleCheck, Circle } from "lucide-react";
import { BANK } from "../payments/slips.js";
import { WORKSHOPS, workshopSlugOf, isWorkshopOpen, asksAge, choiceOf, percentOff, submitWorkshopRegistration, SLIP_ACCEPT, SLIP_PICK_MAX_BYTES } from "./workshops.js";

const MAX_STUDENTS = 10;
const EMPTY = { name: "", age: "", address: "", viber: "", phone: "" };
// What the people signing up are called, unless the workshop says otherwise.
const STUDENTS = { one: "ދަރިވަރު", many: "ދަރިވަރުން", info: "ދަރިވަރުގެ މަޢުލޫމާތު", each: "ކޮންމެ ދަރިވަރަކަށް", add: "އިތުރު ދަރިވަރެއް ހިމަނާ" };
const peopleOf = (w) => w.people || STUDENTS;
const TOPIC_ICONS = { ppt: Presentation, worksheet: PenTool, book: BookOpen, video: Video, both: Layers };

const ERRORS = {
  slip: "ސްލިޕް އަޕްލޯޑް ނުކުރެވުނު. ފައިލް ބައްލަވާފައި އަލުން މަސައްކަތް ކުރައްވާ.",
  closed: "މި ވޯކްޝޮޕްގެ ރަޖިސްޓްރޭޝަން ބަންދުވެއްޖެ.",
  busy: "މިހާރު ވަރަށް ގިނަ ރަޖިސްޓްރޭޝަންތަކެއް ލިބެމުންދަނީ. ކުޑަ ވަގުތަކަށްފަހު އަލުން މަސައްކަތް ކުރައްވާ.",
  invalid: "ލިޔުއްވި މަޢުލޫމާތު ބައްލަވާފައި އަލުން ފޮނުއްވާ.",
  save: "ރަޖިސްޓްރޭޝަން ނުފޮނުވުނު. އަލުން މަސައްކަތް ކުރައްވާ.",
  noSlip: "ފައިސާ ޖަމާކުރި ސްލިޕް އަޕްލޯޑް ކުރައްވާ.",
  bigSlip: "ސްލިޕްގެ ފައިލް ވަރަށް ބޮޑު. ސްކްރީންޝޮޓެއް ނުވަތަ ކުޑަ ފައިލެއް އަޕްލޯޑް ކުރައްވާ.",
  noChoice: "ބައިވެރިވާން ބޭނުންވާ ވޯކްޝޮޕް ހޮއްވަވާ.",
};

// What is wrong with one person's details, or "".
function studentError(s, w) {
  if (s.name.trim().length < 2) return "ފުރިހަމަ ނަން ލިޔުއްވާ.";
  const age = Number(s.age);
  if (asksAge(w) && (!/^\d{1,2}$/.test(String(s.age).trim()) || age < w.minAge || age > w.maxAge)) return `ޢުމުރު ވާންޖެހޭނީ ${w.minAge} އަހަރާއި ${w.maxAge} އަހަރާ ދެމެދަށް.`;
  if (s.address.trim().length < 2) return "ދާއިމީ އެޑްރެސް ލިޔުއްވާ.";
  if (!/^[+0-9 -]{7,20}$/.test(s.viber.trim())) return "ވައިބަރ ނަންބަރު ރަނގަޅަށް ލިޔުއްވާ.";
  if (w.phone && !/^[+0-9 -]{7,20}$/.test(s.phone.trim())) return "ގުޅޭނެ ނަންބަރު ރަނގަޅަށް ލިޔުއްވާ.";
  return "";
}

const Num = ({ children }) => <span className="wk-num" dir="ltr">{children}</span>;

export function CopyButton({ text }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const t = document.createElement("textarea");
      t.value = text;
      t.setAttribute("readonly", "");
      t.style.position = "fixed";
      t.style.opacity = "0";
      document.body.appendChild(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    setDone(true);
    setTimeout(() => setDone(false), 2000);
  };
  return (
    <button type="button" className={`wk-copy ${done ? "done" : ""}`} onClick={copy} aria-label={done ? "ކޮޕީ ކުރެވިއްޖެ" : "އެކައުންޓް ނަންބަރު ކޮޕީ ކުރައްވާ"}>
      {done ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
      {done ? "ކޮޕީ ކުރެވިއްޖެ" : "ކޮޕީ"}
    </button>
  );
}

// One of a workshop's choices, as a radio button in the form: icon, name
// and dates, the fee (and for the cheaper pair, the price it replaces and
// the percent off).
function ChoiceCard({ c, month, picked, onPick }) {
  const Icon = TOPIC_ICONS[c.icon] || FileText;
  const off = percentOff(c);
  const body = (
    <>
      {picked ? <CircleCheck className="wk-c-tick" size={22} aria-hidden="true" /> : <Circle className="wk-c-tick" size={22} aria-hidden="true" />}
      <Icon className="wk-c-icon" size={22} aria-hidden="true" />
      <span className="wk-c-text"><b>{c.text}</b><small>{month} <Num>{c.days}</Num></small></span>
      <span className="wk-c-price">
        {off > 0 && <span className="wk-c-off"><Num>{off}%</Num> އޮފް</span>}
        {c.was && <s><Num>{c.was}</Num></s>}
        <b><Num>{c.fee}</Num> ރ.</b>
      </span>
    </>
  );
  return (
    <label className={`wk-choice radio ${picked ? "on" : ""} ${off ? "deal" : ""}`}>
      <input type="radio" name="wk-choice" value={c.key} checked={picked} onChange={() => onPick(c.key)} />
      {body}
    </label>
  );
}

// The full header drawn like the workshop's poster: logo, kicker, title,
// date and fee pills, the mockups, then what it covers, or for a workshop
// with choices its packages (as on the main poster); tapping one opens the
// form with it picked.
function PosterHero({ w, onPick }) {
  const p = w.poster;
  return (
    <header className="wk-hero wk-poster">
      <div className="wk-p-top">
        <span className="wk-p-label">{w.label}</span>
        <img src="/images/logo-full-white.png" alt="Aflaah Quran Class" />
      </div>
      <div className="wk-p-kick"><i aria-hidden="true" /><span>{p.kicker}</span><i aria-hidden="true" /></div>
      <h1 className="wk-p-title">{p.before && <>{p.before} </>}<span className="gold">{p.gold}</span> {p.rest}<span className="ex">!</span></h1>
      <div className="wk-p-pills">
        <span className="date"><CalendarDays size={18} aria-hidden="true" /><span>{w.date[1]} <Num>{w.date[0]}</Num> އަށް</span></span>
        {w.time && <span className="date"><Clock size={18} aria-hidden="true" /><span>ރޭގަނޑު <Num>{w.time}</Num></span></span>}
        {w.online && <span className="date online"><Video size={18} aria-hidden="true" /><span>އޮންލައިން ކޮށް</span></span>}
        {!w.choices && <span className="fee">ފީ <Num>{w.fee}</Num> ރ.</span>}
      </div>
      <img className="wk-p-mockups" src={p.mockups} alt="" width="1080" height="600" />
      {w.choices && (
        <>
          <h2 className="wk-p-lead">ވޯކްޝޮޕްތައް</h2>
          <div className="wk-packs">
            {w.choices.map((c) => {
              const Icon = TOPIC_ICONS[c.icon] || FileText;
              const off = percentOff(c);
              return (
                <button key={c.key} type="button" className={`wk-pack ${off ? "deal" : ""}`} onClick={() => onPick(c.key)}>
                  {off > 0 && <span className="wk-pack-off"><Num>{off}%</Num> އޮފް</span>}
                  <Icon className="wk-pack-icon" aria-hidden="true" />
                  <b className="wk-pack-name">{c.text}</b>
                  <span className="wk-pack-when">{w.date[1]} <Num>{c.days}</Num></span>
                  <span className="wk-pack-price">{c.was && <s><Num>{c.was}</Num></s>}<Num>{c.fee}</Num><small>ރ.</small></span>
                </button>
              );
            })}
          </div>
        </>
      )}
      {w.topics && (
        <>
          {w.topicsTitle && <h2 className="wk-p-lead">{w.topicsTitle}</h2>}
          <ul className="wk-p-cards">
            {w.topics.map((t) => {
              const Icon = TOPIC_ICONS[t.icon] || FileText;
              return <li key={t.text}><Icon size={22} aria-hidden="true" /><span>{t.text}</span></li>;
            })}
          </ul>
        </>
      )}
    </header>
  );
}

function Hero({ w, compact, onPick }) {
  const head = (
    <>
      <div className="wk-top">
        <div className="wk-label">{w.label}</div>
        <img className="wk-logo" src="/images/logo-full-color.png" alt="Aflaah Quran Class" />
      </div>
      <h1 className="wk-title"><span className="t1">{w.title[0]}</span> <span className="t2">{w.title[1]}</span></h1>
    </>
  );
  if (compact) return <header className="wk-hero compact">{head}</header>;
  if (w.poster) return <PosterHero w={w} onPick={onPick} />;
  return (
    <header className="wk-hero">
      {head}
      {asksAge(w) && <div className="wk-age"><Users size={18} aria-hidden="true" /><span><Num>{w.minAge}</Num> އަހަރާއި <Num>{w.maxAge}</Num> އަހަރާ ދެމެދު</span></div>}

      {w.speaker && (
        <div className="wk-speaker">
          <img src={w.speaker.photo} alt={w.speaker.name} />
          <div>
            <div className="wk-speaker-name">{w.speaker.name.split(" ")[0]}<b>{w.speaker.name.split(" ").slice(1).join(" ")}</b></div>
            <ul>{w.speaker.lines.map((l) => <li key={l}>{l}</li>)}</ul>
          </div>
        </div>
      )}

      {w.topics && (
        <section className="wk-topics">
          {w.topicsTitle && <h2>{w.topicsTitle}</h2>}
          <ul>
            {w.topics.map((t) => {
              const Icon = TOPIC_ICONS[t.icon] || FileText;
              return <li key={t.text}><Icon size={22} aria-hidden="true" /><span>{t.text}</span></li>;
            })}
          </ul>
        </section>
      )}

      <div className="wk-facts">
        <div className="wk-fact"><CalendarDays size={20} aria-hidden="true" /><div><b><Num>{w.date[0]}</Num> {w.date[1]} <Num>{w.date[2]}</Num></b>{w.day && <span>{w.day}</span>}</div></div>
        {w.time && <div className="wk-fact"><Clock size={20} aria-hidden="true" /><div><b>ރޭގަނޑު <Num>{w.time}</Num></b></div></div>}
        <div className="wk-fact"><Banknote size={20} aria-hidden="true" /><div><b>ފީ: <Num>{w.fee}</Num> ރުފިޔާ</b><span>{peopleOf(w).each}</span></div></div>
        {w.online && <div className="wk-fact online"><Video size={20} aria-hidden="true" /><div><b>އޮންލައިންކޮށް</b></div></div>}
      </div>
    </header>
  );
}

export default function WorkshopPage() {
  const slug = workshopSlugOf();
  const w = WORKSHOPS[slug];
  const [students, setStudents] = useState([{ ...EMPTY }]);
  const [choiceKey, setChoiceKey] = useState(""); // for a workshop with choices
  const [file, setFile] = useState(null);
  const [errors, setErrors] = useState({}); // student index → message
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  // 0 = about the workshop, 1 = students, 2 = fee and slip
  const [step, setStep] = useState(0);
  const go = (n) => { setStep(n); setError(""); window.scrollTo({ top: 0 }); };

  if (!w) {
    return <div className="wk" dir="rtl" lang="dv"><style>{CSS}</style><main className="wk-wrap"><p className="wk-msg">މި ވޯކްޝޮޕެއް ނުފެނުނު.</p></main></div>;
  }
  const open = isWorkshopOpen(w);
  const choice = choiceOf(w, choiceKey);
  const fee = w.choices ? choice?.fee ?? 0 : w.fee;
  const total = fee * students.length;
  const P = peopleOf(w);

  const edit = (i, key, value) => {
    setStudents((list) => list.map((s, k) => (k === i ? { ...s, [key]: value } : s)));
    setErrors((e) => ({ ...e, [i]: "" }));
    setError("");
  };
  const add = () => setStudents((list) => (list.length < MAX_STUDENTS ? [...list, { ...EMPTY }] : list));
  const remove = (i) => {
    setStudents((list) => list.filter((_, k) => k !== i));
    setErrors({});
  };
  const chooseFile = (e) => {
    const f = e.target.files?.[0] || null;
    setError("");
    if (f && f.size > SLIP_PICK_MAX_BYTES) { setFile(null); setError(ERRORS.bigSlip); e.target.value = ""; return; }
    setFile(f);
  };

  const pick = (key) => { setChoiceKey(key); setError(""); };
  const pickAndStart = (key) => { pick(key); go(1); };

  const toPayment = (e) => {
    e.preventDefault();
    if (w.choices && !choice) {
      setError(ERRORS.noChoice);
      document.getElementById("wk-choices")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const found = {};
    students.forEach((s, i) => { const m = studentError(s, w); if (m) found[i] = m; });
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first !== undefined) {
      document.getElementById(`wk-student-${first}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    go(2);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!file) { setError(ERRORS.noSlip); return; }
    setBusy(true);
    setError("");
    try {
      await submitWorkshopRegistration({ workshop: w.key, choice: choice?.key, students, file });
      setSent(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(ERRORS[err.message] || ERRORS.save);
    }
    setBusy(false);
  };

  return (
    <div className={`wk ${w.poster ? "wk-plain" : ""}`} dir="rtl" lang="dv">
      <style>{CSS}</style>
      <main className="wk-wrap">
        {!sent && <Hero w={w} compact={step > 0} onPick={pickAndStart} />}

        {sent ? (
          <section className="wk-card wk-done wk-sent" aria-live="polite">
            <img className="wk-done-logo" src="/images/logo-full-color.png" alt="Aflaah Quran Class" />
            <CheckCircle2 size={56} aria-hidden="true" />
            <h2>ޝުކުރިއްޔާ!</h2>
            <p>ސްލިޕް ވެރިފައިކުރުމަށްފަހު، ވޯކްޝޮޕްއަށް ޚާއްސަކުރެވިފައިވާ ގުރޫއްޕަށް އެޑް ކޮށްލެވިގެން ދާނެއެވެ.</p>
            {choice && <p className="wk-small">{choice.text}</p>}
            <p className="wk-small"><Num>{students.length}</Num> {students.length === 1 ? P.one : P.many} · ޖުމްލަ <Num>{total}</Num> ރުފިޔާ</p>
          </section>
        ) : !open ? (
          <section className="wk-card wk-done">
            <Lock size={44} aria-hidden="true" />
            <h2>ރަޖިސްޓްރޭޝަން ވަނީ ބަންދުކުރެވިފަ !</h2>
            <p>ސުވާލެއް އޮތްނަމަ <Num>{w.viber}</Num> އަށް ވައިބާ އިން މެސެޖް ކުރައްވާ !</p>
          </section>
        ) : step === 0 ? (
          <>
            <button type="button" className="wk-submit wk-start" onClick={() => go(1)}>
              ރަޖިސްޓަރ ވުމަށް <ArrowLeft size={20} aria-hidden="true" />
            </button>
            <p className="wk-small">ސުވާލެއް އޮތިއްޔާ ވައިބަރ <Num>{w.viber}</Num></p>
          </>
        ) : (
          <>
            <ol className="wk-steps" aria-label="ބައިތައް">
              <li className={step === 1 ? "on" : "done"}><span><Num>1</Num></span>{P.many}</li>
              <li className={step === 2 ? "on" : ""}><span><Num>2</Num></span>ފީ ދެއްކުން</li>
            </ol>

            {step === 1 ? (
              <form className="wk-card" onSubmit={toPayment} noValidate>
                {w.choices && (
                  <fieldset id="wk-choices" className="wk-pick">
                    <legend className="wk-h2">ވޯކްޝޮޕް ހޮއްވަވާ</legend>
                    <p className="wk-pick-lead">{w.choicesTitle}</p>
                    {[...w.choices].sort((x, y) => percentOff(y) - percentOff(x)).map((c) => <ChoiceCard key={c.key} c={c} month={w.date[1]} picked={choiceKey === c.key} onPick={pick} />)}
                    {error === ERRORS.noChoice && <p className="wk-error" role="alert">{error}</p>}
                  </fieldset>
                )}
                <h2 className="wk-h2">{P.info}</h2>
                {students.map((s, i) => (
                  <fieldset key={i} id={`wk-student-${i}`} className={`wk-student ${errors[i] ? "bad" : ""}`}>
                    <legend>
                      <span className="wk-badge"><Num>{i + 1}</Num></span>
                      {P.one} <Num>{i + 1}</Num>
                    </legend>
                    {students.length > 1 && (
                      <button type="button" className="wk-remove" onClick={() => remove(i)} aria-label={`${P.one} ${i + 1} ނަގާލާ`}>
                        <Trash2 size={16} aria-hidden="true" />ނަގާލާ
                      </button>
                    )}
                    <label className="wk-f">
                      <span>ފުރިހަމަ ނަން</span>
                      <input className="wk-input" value={s.name} onChange={(e) => edit(i, "name", e.target.value)} maxLength={80} autoComplete="off" required />
                    </label>
                    {asksAge(w) && (
                      <label className="wk-f">
                        <span>ޢުމުރު</span>
                        <input className="wk-input wk-short" type="number" inputMode="numeric" dir="ltr" min={w.minAge} max={w.maxAge} value={s.age} onChange={(e) => edit(i, "age", e.target.value)} required placeholder={`${w.minAge}–${w.maxAge}`} />
                      </label>
                    )}
                    <label className="wk-f">
                      <span>ދާއިމީ އެޑްރެސް</span>
                      <input className="wk-input" value={s.address} onChange={(e) => edit(i, "address", e.target.value)} maxLength={120} required placeholder="ގޭގެ ނަން، ރަށް" />
                    </label>
                    <label className="wk-f">
                      <span>ވައިބަރ ނަންބަރު</span>
                      <input className="wk-input wk-short" type="tel" inputMode="tel" dir="ltr" value={s.viber} onChange={(e) => edit(i, "viber", e.target.value)} maxLength={20} required placeholder="7xxxxxx" autoComplete="tel" />
                    </label>
                    {w.phone && (
                      <label className="wk-f">
                        <span>ގުޅޭނެ ނަންބަރު</span>
                        <input className="wk-input wk-short" type="tel" inputMode="tel" dir="ltr" value={s.phone} onChange={(e) => edit(i, "phone", e.target.value)} maxLength={20} required placeholder="7xxxxxx" />
                      </label>
                    )}
                    {errors[i] && <p className="wk-error" role="alert">{errors[i]}</p>}
                  </fieldset>
                ))}
                {students.length < MAX_STUDENTS && (
                  <button type="button" className="wk-add" onClick={add}>
                    <Plus size={18} aria-hidden="true" />{P.add}
                  </button>
                )}
                <div className="wk-nav">
                  <button type="button" className="wk-back" onClick={() => go(0)}><ArrowRight size={18} aria-hidden="true" />ފަހަތަށް</button>
                  <button type="submit" className="wk-submit">ކުރިއަށް <ArrowLeft size={18} aria-hidden="true" /></button>
                </div>
              </form>
            ) : (
              <form className="wk-card" onSubmit={submit} noValidate>
                <h2 className="wk-h2">ފީ ދެއްކުން</h2>
                <div className="wk-total" aria-live="polite">
                  {choice && <div className="what"><span>ވޯކްޝޮޕް</span><b>{choice.text}</b></div>}
                  <div><span>{P.each}</span><b><Num>{fee}</Num> ރުފިޔާ</b></div>
                  <div><span>{P.many}</span><b><Num>× {students.length}</Num></b></div>
                  <div className="sum"><span>ޖުމްލަ</span><b><Num>{total}</Num> ރުފިޔާ</b></div>
                </div>

                <div className="wk-bank">
                  <div className="wk-bank-head"><Landmark size={20} aria-hidden="true" /> <span><Num>{total}</Num> ރުފިޔާ ތިރީގައިވާ އެކައުންޓަށް ޓްރާންސްފަރ ކުރައްވާ</span></div>
                  <dl>
                    <div><dt>ބޭންކް</dt><dd dir="ltr">{BANK.bank}</dd></div>
                    <div><dt>އެކައުންޓުގެ ނަން</dt><dd dir="ltr">{BANK.accountName}</dd></div>
                    <div className="acc"><dt>އެކައުންޓް ނަންބަރު</dt><dd><span dir="ltr">{BANK.accountNumber}</span><CopyButton text={BANK.accountNumber} /></dd></div>
                  </dl>
                </div>

                <label className="wk-f">
                  <span>ފައިސާ ޖަމާކުރި ސްލިޕް</span>
                  <span className={`wk-file ${file ? "on" : ""}`}>
                    {file ? <FileText size={20} aria-hidden="true" /> : <Upload size={20} aria-hidden="true" />}
                    <span>{file ? <span dir="ltr">{file.name}</span> : "ސްލިޕްގެ ފޮޓޯއެއް ނުވަތަ PDF އެއް އަޕްލޯޑް ކުރައްވާ"}</span>
                    <input type="file" accept={SLIP_ACCEPT} onChange={chooseFile} />
                  </span>
                </label>

                {error && <p className="wk-error" role="alert">{error}</p>}
                <div className="wk-nav">
                  <button type="button" className="wk-back" onClick={() => go(1)} disabled={busy}><ArrowRight size={18} aria-hidden="true" />ފަހަތަށް</button>
                  <button type="submit" className="wk-submit" disabled={busy}>
                    <Send size={18} aria-hidden="true" />{busy ? "ފޮނުވަނީ…" : "ފޮނުވާ"}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </main>
    </div>
  );
}

export const CSS = `
  @font-face { font-family: "Aammu"; src: url("/fonts/MV_AammuFK_Regular.ttf"); font-display: swap; unicode-range: U+0780-07BF, U+060C, U+061B, U+061F, U+FDF2; }
  @font-face { font-family: "Faruma"; src: url("/fonts/A_Faruma.ttf"); font-display: swap; unicode-range: U+0780-07BF, U+060C, U+061B, U+061F, U+FDF2; }
  .wk { --navy: #123B67; --deep: #0D4F85; --blue: #176FD1; --teal: #0A94B1; --cyan: #22D3E0; --soft: #EEF6FA; --line: #C7DDF4; --muted: #567493;
    --grad: linear-gradient(120deg, var(--deep) 0%, var(--blue) 55%, var(--teal) 100%);
    min-height: 100vh; font-family: Faruma, Inter, system-ui, sans-serif; color: var(--navy);
    background: url("/images/tp-pattern-main.png") right -180px top -160px / 720px no-repeat, linear-gradient(180deg, #FFFFFF 0%, #F3F8FC 100%); }
  .wk *, .wk *::before, .wk *::after { box-sizing: border-box; }
  .wk-wrap { max-width: 640px; margin: 0 auto; padding: 14px 16px 32px; }
  .wk-num { font-family: Inter, sans-serif; font-weight: 700; unicode-bidi: isolate; white-space: nowrap; }

  .wk-hero { position: relative; text-align: right; }
  /* Logo small on the left, the session label on the right, one row. */
  .wk-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .wk-logo { width: 64px; flex-shrink: 0; display: block; }
  .wk-label { display: inline-flex; align-items: center; gap: 8px; padding: 6px 16px 8px; border-radius: 999px; background: var(--grad); color: #fff; font: 15px/1.4 Aammu; box-shadow: 0 8px 18px rgba(13,79,133,.2); }
  .wk-label::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--cyan); }
  .wk-title { margin: 12px 0 0; font: 400 clamp(38px, 10.5vw, 60px)/1.25 Aammu; }
  .wk-title span { display: inline-block; padding: .2em .03em .3em; margin: -.2em -.03em -.3em; -webkit-background-clip: text; background-clip: text; color: transparent; }
  .wk-title .t1 { background-image: var(--grad); }
  .wk-title .t2 { background-image: linear-gradient(120deg, var(--teal), var(--cyan)); }
  .wk-title::after { content: ""; display: block; height: 4px; margin-top: 6px; border-radius: 999px; background: linear-gradient(270deg, var(--deep), var(--blue) 40%, var(--cyan) 75%, rgba(34,211,224,0)); }
  .wk-age { display: inline-flex; align-items: center; gap: 8px; margin-top: 10px; padding: 4px 12px; border-radius: 12px; background: var(--soft); border: 1px solid var(--line); font-size: 15px; color: var(--navy); }
  .wk-age svg { color: var(--blue); }

  .wk-speaker { position: relative; display: flex; align-items: flex-end; gap: 14px; margin-top: 46px; min-height: 124px; padding: 14px 16px 14px 0; border-radius: 22px; background: var(--grad); color: #fff; box-shadow: 0 16px 36px rgba(13,79,133,.25); }
  .wk-speaker img { position: absolute; left: 10px; bottom: 0; height: 168px; width: auto; filter: drop-shadow(0 6px 8px rgba(6,30,60,.18)); }
  .wk-speaker > div { flex: 1; margin-left: 150px; min-width: 0; align-self: center; }
  .wk-speaker-name { font: 14px/1.3 Aammu; opacity: .9; }
  .wk-speaker-name b { display: block; font-weight: 400; font-size: clamp(18px, 5.4vw, 24px); line-height: 1.4; white-space: nowrap; opacity: 1; }
  .wk-speaker ul { margin: 4px 0 0; padding: 0; list-style: none; font-size: 12.5px; line-height: 1.55; overflow-wrap: anywhere; }
  .wk-speaker li::before { content: "• "; color: var(--cyan); }

  .wk-topics { margin-top: 18px; padding: 14px 14px 16px; border-radius: 22px; background: var(--grad); color: #fff; box-shadow: 0 16px 36px rgba(13,79,133,.25); }
  .wk-topics h2 { margin: 0 0 10px; font: 400 17px/1.5 Aammu; }
  .wk-topics ul { margin: 0; padding: 0; list-style: none; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; }
  .wk-topics li { display: flex; align-items: center; gap: 8px; padding: 9px 10px; border-radius: 14px; background: #fff; color: var(--navy); font: 400 15px/1.4 Aammu; }
  .wk-topics li svg { flex-shrink: 0; width: 34px; height: 34px; padding: 7px; border-radius: 10px; background: var(--grad); color: #fff; }
  .wk-facts { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; margin-top: 10px; }
  .wk-fact { display: flex; align-items: center; gap: 8px; padding: 7px 10px; border-radius: 16px; background: #fff; border: 1px solid var(--line); }
  .wk-fact svg { flex-shrink: 0; width: 32px; height: 32px; padding: 7px; border-radius: 10px; background: var(--grad); color: #fff; }
  .wk-fact b { display: block; font: 400 15px/1.4 Aammu; }
  .wk-fact div > span { display: block; font-size: 11.5px; line-height: 1.4; color: var(--muted); }
  .wk-fact > div { min-width: 0; }
  .wk-fact.online b { color: #D92D20; }
  .wk-fact.online svg { background: linear-gradient(135deg, #F04438, #B42318); }

  .wk-card { margin-top: 22px; padding: 20px 16px 22px; border-radius: 22px; background: #fff; border: 1px solid var(--line); box-shadow: 0 10px 30px rgba(18,59,103,.08); }
  .wk-h2 { display: flex; align-items: center; gap: 10px; margin: 6px 0 14px; font: 400 22px/1.4 Aammu; color: var(--blue); }
  .wk-h2::before { content: ""; width: 6px; height: 24px; border-radius: 4px; background: var(--grad); }
  .wk-h2:not(:first-child) { margin-top: 26px; }

  .wk-student { position: relative; margin: 0 0 14px; padding: 12px 14px 14px; border: 1px solid var(--line); border-radius: 16px; background: #FAFCFE; }
  .wk-student.bad { border-color: #F04438; }
  .wk-student legend { display: flex; align-items: center; gap: 8px; padding: 0 6px; font: 400 17px/1.4 Aammu; }
  .wk-badge { display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 8px; background: var(--grad); color: #fff; font-size: 13px; }
  .wk-remove { position: absolute; top: -8px; left: 10px; display: inline-flex; align-items: center; gap: 4px; min-height: 32px; padding: 0 10px; border-radius: 10px; border: 1px solid #F5C2BE; background: #fff; color: #B42318; font: inherit; font-size: 14px; cursor: pointer; }
  .wk-f { display: flex; flex-direction: column; gap: 6px; margin-top: 10px; font-size: 15px; }
  .wk-f > span:first-child { font-weight: 400; }
  .wk-short { max-width: 220px; }
  .wk-input { width: 100%; min-height: 46px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 12px; background: #fff; font: inherit; font-size: 17px; color: #1B2733; }
  .wk-input[dir="ltr"] { font-family: Inter, sans-serif; font-size: 16px; text-align: left; }
  .wk-input:focus { outline: 2px solid var(--blue); outline-offset: 0; border-color: var(--blue); }
  .wk-add { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; min-height: 48px; border-radius: 14px; border: 1.5px dashed var(--blue); background: #F2F8FE; color: var(--blue); font: inherit; font-size: 16px; cursor: pointer; }
  .wk-add:hover { background: #E6F1FB; }

  .wk-total { display: grid; gap: 6px; padding: 12px 14px; border-radius: 16px; background: var(--soft); border: 1px solid var(--line); }
  .wk-total > div { display: flex; justify-content: space-between; align-items: center; font-size: 15px; color: var(--muted); }
  .wk-total b { font-weight: 400; color: var(--navy); }
  .wk-total .sum { padding-top: 8px; margin-top: 2px; border-top: 1px dashed var(--line); font: 400 18px/1.4 Aammu; color: var(--navy); }
  .wk-total .sum b { font-size: 20px; }
  .wk-total .sum .wk-num { font-size: 22px; color: var(--blue); }

  .wk-bank { margin-top: 12px; padding: 14px; border-radius: 16px; border: 1px solid var(--line); }
  .wk-bank-head { display: flex; align-items: center; gap: 8px; font: 400 16px/1.5 Aammu; color: var(--navy); }
  .wk-bank-head svg { flex-shrink: 0; color: var(--blue); }
  .wk-bank dl { margin: 10px 0 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .wk-bank dl > div { display: flex; justify-content: space-between; align-items: center; gap: 10px; font-size: 14px; }
  .wk-bank dt { color: var(--muted); }
  .wk-bank dd { margin: 0; min-width: 0; overflow-wrap: anywhere; font-family: Inter, sans-serif; font-weight: 600; font-size: 14px; color: var(--navy); }
  .wk-bank .acc { flex-direction: column; align-items: stretch; gap: 6px; padding: 10px 12px; border-radius: 12px; background: var(--soft); }
  .wk-bank .acc dd { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 19px; font-weight: 800; letter-spacing: .02em; overflow-wrap: normal; }
  .wk-bank .acc dd span { white-space: nowrap; }
  .wk-copy { flex-shrink: 0; }
  .wk-copy { display: inline-flex; align-items: center; gap: 5px; min-height: 36px; padding: 0 12px; border-radius: 10px; border: none; background: var(--grad); color: #fff; font: 14px Faruma, Inter, sans-serif; cursor: pointer; }
  .wk-copy.done { background: #1E8A5A; }
  .wk-copy:focus-visible { outline: 2px solid var(--navy); outline-offset: 2px; }

  .wk-file { position: relative; display: flex; align-items: center; gap: 10px; min-height: 56px; padding: 10px 14px; border-radius: 14px; border: 1.5px dashed var(--line); background: #FAFCFE; color: var(--muted); font-size: 14px; cursor: pointer; }
  .wk-file.on { border-style: solid; border-color: var(--blue); color: var(--navy); background: #F2F8FE; }
  .wk-file svg { flex-shrink: 0; color: var(--blue); }
  .wk-file input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .wk-error { margin: 10px 0 0; padding: 8px 12px; border-radius: 10px; background: #FEF3F2; color: #B42318; font-size: 14px; }
  .wk-submit { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; min-height: 52px; margin-top: 18px; border-radius: 14px; border: none; background: var(--grad); color: #fff; font: 400 18px Aammu; cursor: pointer; box-shadow: 0 10px 22px rgba(13,79,133,.25); }
  .wk-submit:disabled { opacity: .65; cursor: progress; }
  .wk-small { margin: 12px 0 0; text-align: center; font-size: 14px; color: var(--muted); }
  .wk-done { text-align: center; }
  .wk-sent { margin-top: max(24px, 18vh); padding: 28px 20px 30px; }
  .wk-done-logo { display: block; width: 110px; margin: 0 auto 18px; }
  .wk-done svg { color: #1E8A5A; }
  .wk-done h2 { margin: 10px 0 6px; font: 400 26px/1.4 Aammu; }
  .wk-done p { margin: 0; font-size: 16px; line-height: 1.7; }
  .wk-msg { padding: 60px 0; text-align: center; font-size: 18px; }

  /* Poster header (a workshop with poster in workshops.js): the brand
     gradient card with the poster's heading, pills, mockups and topic cards.
     The page itself has no pattern. */
  @font-face { font-family: "Izyanreethi"; src: url("/fonts/MvIzyanreethi-Bold.ttf"); font-display: swap; unicode-range: U+0780-07BF; }
  .wk.wk-plain { background: linear-gradient(180deg, #FFFFFF 0%, #F3F8FC 100%); }
  .wk-poster { position: relative; overflow: hidden; margin: 0 -4px; padding: 16px 16px 18px; border-radius: 28px; text-align: center; color: #fff;
    background: radial-gradient(ellipse 80% 45% at 50% 60%, rgba(255,255,255,.16), rgba(255,255,255,0) 70%), linear-gradient(160deg, #0D4F85 0%, #176FD1 52%, #0A94B1 100%);
    box-shadow: 0 20px 44px rgba(13,79,133,.28); }
  .wk-p-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .wk-p-top img { width: 62px; }
  .wk-p-label { display: inline-flex; align-items: center; gap: 8px; padding: 5px 14px 7px; border-radius: 999px; background: rgba(255,255,255,.14); border: 1px solid rgba(255,255,255,.3); font: 14px/1.4 Aammu; }
  .wk-p-label::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: #EF9F27; }
  .wk-p-kick { display: flex; align-items: center; justify-content: center; gap: 10px; margin-top: 14px; font: clamp(20px, 5.6vw, 32px)/1.4 Izyanreethi, Aammu; color: #A8F1F7; word-spacing: -.18em; }
  .wk-p-kick i { width: clamp(28px, 10vw, 60px); height: 2px; border-radius: 2px; background: linear-gradient(90deg, rgba(168,241,247,0), #A8F1F7); }
  .wk-p-kick i:last-child { transform: scaleX(-1); }
  /* One line: the size follows the card's width (page up to 640px, less the margins and padding). */
  .wk-p-title { margin: 6px 0 0; white-space: nowrap; font: 400 min(calc((min(100vw, 640px) - 60px) / 14.6), 40px)/1.45 Aammu; text-shadow: 0 8px 24px rgba(8,30,60,.25); }
  .wk-p-title .gold { color: #FFC35A; }
  .wk-p-title .ex { font: 800 .86em/1 Inter, sans-serif; color: #EF9F27; margin-right: 4px; }
  /* Date, time and fee on one line; the size follows the screen width. */
  .wk-p-pills { display: flex; justify-content: center; flex-wrap: nowrap; gap: .35em; margin-top: 14px; font-size: min(calc((min(100vw, 640px) - 52px) / 31), 16px); }
  .wk-p-pills > span { display: inline-flex; align-items: center; gap: .3em; padding: .3em .65em .45em; border-radius: 999px; font: 1em/1.4 Aammu; white-space: nowrap; }
  .wk-p-pills > span svg { width: 1.1em; height: 1.1em; flex-shrink: 0; }
  .wk-p-pills .date { background: #fff; color: var(--navy); box-shadow: 0 8px 20px rgba(6,26,48,.2); }
  .wk-p-pills .date svg { color: var(--blue); }
  .wk-p-pills .date .wk-num { color: var(--blue); font-size: 1.06em; }
  .wk-p-pills .date.online svg { color: #D92D20; }
  .wk-p-pills .fee { background: #EF9F27; color: #fff; box-shadow: 0 8px 20px rgba(239,159,39,.35); }
  .wk-p-pills .fee .wk-num { font-size: 1.12em; font-weight: 800; }
  /* The poster's one-row mockups, as big as the card allows (the card clips the empty edges). */
  .wk-p-mockups { display: block; width: calc(100% + 48px); max-width: none; height: auto; margin: 6px -24px -6%;
    -webkit-mask-image: linear-gradient(#000 84%, transparent 98%); mask-image: linear-gradient(#000 84%, transparent 98%); }
  @media (max-width: 559px) {
    .wk-poster { margin: 0 -10px; padding: 16px 12px 16px; }
    .wk-p-mockups { width: calc(100% + 34px); margin: 8px -17px -5%; }
  }
  .wk-p-lead { margin: 0; font: 400 clamp(18px, 5vw, 22px)/1.5 Aammu; }

  /* The packages of a workshop with choices, three in a row as on the main
     poster; the cheaper pair is gold with its percent off on top. */
  .wk-packs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: clamp(6px, 2vw, 12px); margin-top: clamp(18px, 4vw, 22px); }
  .wk-pack { position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: clamp(14px, 3.6vw, 20px) 4px clamp(10px, 3vw, 16px); border-radius: clamp(14px, 4vw, 20px);
    border: 2px solid transparent; background: #fff; color: var(--navy); font: inherit; text-align: center; cursor: pointer; box-shadow: 0 12px 26px rgba(6,26,48,.2); }
  .wk-pack.deal { border-color: #EF9F27; box-shadow: 0 12px 28px rgba(239,159,39,.35); }
  .wk-pack-icon { width: clamp(34px, 9vw, 46px); height: clamp(34px, 9vw, 46px); padding: clamp(7px, 2vw, 11px); border-radius: clamp(10px, 2.8vw, 14px); background: var(--grad); color: #fff; box-shadow: 0 6px 14px rgba(23,111,209,.3); }
  .wk-pack.deal .wk-pack-icon { background: linear-gradient(135deg, #F5B041, #E08A12); box-shadow: 0 6px 14px rgba(239,159,39,.35); }
  .wk-pack-name { margin-top: 8px; font: 400 clamp(13px, 2.6vw, 15px)/1.45 Aammu; }
  .wk-pack-when { font-size: clamp(10.5px, 2.9vw, 13px); line-height: 1.5; color: var(--muted); white-space: nowrap; }
  .wk-pack-when .wk-num { font-weight: 600; }
  .wk-pack-price { display: flex; align-items: baseline; justify-content: center; gap: 3px; width: 72%; margin-top: auto; padding-top: clamp(6px, 2vw, 10px); border-top: 1.5px dashed #D6E1EC; color: var(--blue); }
  .wk-pack-price > .wk-num { font-size: clamp(20px, 6.4vw, 32px); font-weight: 800; line-height: 1.2; }
  .wk-pack-price small { font: clamp(11px, 3vw, 15px) Aammu; color: var(--navy); }
  .wk-pack-price s { margin-left: 3px; color: #9AAEC3; text-decoration: none; }
  .wk-pack-price s .wk-num { font-size: clamp(11px, 3vw, 15px); font-weight: 600; text-decoration: line-through; text-decoration-thickness: 1.5px; }
  .wk-pack.deal .wk-pack-price { color: #D9820F; }
  .wk-pack-off { position: absolute; top: -12px; left: 50%; transform: translateX(-50%); padding: 1px 10px 3px; border-radius: 999px; background: #EF9F27; color: #fff;
    font: clamp(11px, 3vw, 14px)/1.5 Aammu; white-space: nowrap; box-shadow: 0 6px 14px rgba(239,159,39,.4); }
  .wk-pack-off .wk-num { font-size: 1em; }
  .wk-pack:focus-visible { outline: 3px solid #FFC35A; outline-offset: 2px; }
  .wk-pack-name { white-space: nowrap; }
  /* Three in a row once the page is full width (each name still on one
     line); narrower, the packages sit one under another: icon, name and
     dates, then price. */
  @media (max-width: 679px) {
    .wk-packs { grid-template-columns: minmax(0, 1fr); gap: 10px; }
    .wk-pack { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; grid-template-rows: auto auto; column-gap: 8px; align-items: center; padding: 12px 10px; text-align: right; }
    .wk-pack-icon { grid-row: 1 / 3; width: 40px; height: 40px; padding: 10px; }
    .wk-pack-name { margin: 0; font-size: min(15px, 3.85vw); overflow: hidden; text-overflow: ellipsis; }
    .wk-pack-when { grid-column: 2; font-size: 12.5px; }
    .wk-pack-price { grid-column: 3; grid-row: 1 / 3; width: auto; margin: 0; padding: 0 8px 0 0; border-top: 0; border-right: 1.5px dashed #D6E1EC; flex-wrap: wrap; align-items: baseline; justify-content: center; gap: 0 3px; }
    .wk-pack-price > .wk-num { font-size: 22px; }
    .wk-pack-price small { font-size: 12px; }
    .wk-pack-price s { flex-basis: 100%; margin: 0; text-align: center; line-height: 1.2; }
    .wk-pack-off { top: -11px; left: 22px; transform: none; }
  }

  /* A workshop's choices, radio buttons in the form. The cheaper pair is
     gold-edged with its percent off. */
  .wk-choice { position: relative; display: flex; align-items: center; gap: 10px; width: 100%; padding: 12px 12px; border-radius: 18px; border: 2px solid transparent; background: #fff; color: var(--navy); text-align: right; font: inherit; cursor: pointer; box-shadow: 0 10px 22px rgba(6,26,48,.16); }
  .wk-choice.deal { border-color: #EF9F27; }
  .wk-c-icon { flex-shrink: 0; width: 42px; height: 42px; padding: 9px; border-radius: 13px; background: var(--grad); color: #fff; }
  .wk-c-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .wk-c-text b { font: 400 clamp(14px, 4vw, 17px)/1.45 Aammu; }
  .wk-c-text small { font-size: 13px; color: var(--muted); }
  .wk-c-price { flex-shrink: 0; display: flex; flex-direction: column; align-items: center; gap: 2px; min-width: 70px; }
  .wk-c-price b { font: 400 17px/1.3 Aammu; color: var(--blue); white-space: nowrap; }
  .wk-c-price b .wk-num { font-size: 20px; font-weight: 800; }
  .wk-c-price s { font-size: 13px; color: var(--muted); }
  .wk-c-price s .wk-num { font-weight: 600; }
  .wk-c-off { padding: 1px 8px 3px; border-radius: 999px; background: #EF9F27; color: #fff; font: 12px/1.5 Aammu; white-space: nowrap; }
  .wk-c-off .wk-num { font-size: 12px; }
  .wk-choice:focus-visible { outline: 3px solid #FFC35A; outline-offset: 2px; }
  .wk-pick { margin: 0 0 8px; padding: 0; border: 0; min-width: 0; }
  .wk-pick legend { padding: 0; width: 100%; }
  .wk-pick-lead { margin: -6px 0 10px; font-size: 14px; color: var(--muted); }
  .wk-choice.radio { margin-top: 8px; box-shadow: none; border: 1.5px solid var(--line); background: #FAFCFE; }
  .wk-choice.radio.deal { border-color: #F3C77F; }
  .wk-choice.radio.on { border: 2px solid var(--blue); background: #F2F8FE; box-shadow: 0 4px 12px rgba(23,111,209,.15); }
  .wk-choice.radio input { position: absolute; opacity: 0; pointer-events: none; }
  .wk-choice.radio:focus-within { outline: 2px solid var(--blue); outline-offset: 2px; }
  .wk-c-tick { flex-shrink: 0; color: #B9C8D8; }
  .wk-choice.radio.on .wk-c-tick { color: var(--blue); }
  .wk-choice.radio .wk-c-icon { width: 38px; height: 38px; padding: 8px; }
  /* Each workshop name on one line; on phones the topic icon makes way for it. */
  .wk-choice.radio .wk-c-text b { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  @media (max-width: 519px) {
    .wk-choice.radio { gap: 8px; padding: 12px 10px; }
    .wk-choice.radio .wk-c-icon { display: none; }
    .wk-choice.radio .wk-c-text b { font-size: min(15px, 3.7vw); }
    .wk-choice.radio .wk-c-price { min-width: 60px; }
  }
  .wk-total .what { align-items: flex-start; gap: 12px; }
  .wk-total .what b { text-align: left; font: 400 15px/1.5 Aammu; }
  /* The four topics always in one row. */
  .wk-p-cards { margin: 10px 0 0; padding: 0; list-style: none; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: clamp(5px, 1.6vw, 8px); }
  .wk-p-cards li { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: clamp(9px, 2.6vw, 14px) 3px clamp(8px, 2.4vw, 12px); text-align: center; border-radius: clamp(13px, 3.6vw, 18px); background: #fff; color: var(--navy); font: 400 clamp(11px, 3.2vw, 15px)/1.35 Aammu; box-shadow: 0 10px 22px rgba(6,26,48,.16); }
  .wk-p-cards li svg { flex-shrink: 0; width: clamp(32px, 9.5vw, 44px); height: clamp(32px, 9.5vw, 44px); padding: clamp(7px, 2.2vw, 10px); border-radius: clamp(10px, 3vw, 14px); background: var(--grad); color: #fff; box-shadow: 0 6px 14px rgba(23,111,209,.3); }

  /* Form steps: a smaller header, the step dots, back and next */
  .wk-hero.compact .wk-logo { width: 56px; margin-right: auto; }
  .wk-hero.compact .wk-label { display: none; }
  .wk-hero.compact .wk-title { margin-top: 10px; font-size: clamp(26px, 7vw, 36px); }
  .wk-hero.compact .wk-title::after { height: 3px; margin-top: 6px; }
  .wk-start { margin-top: 14px; }
  .wk-steps { display: flex; gap: 8px; margin: 18px 0 0; padding: 0; list-style: none; }
  .wk-steps li { flex: 1; display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-radius: 12px; background: #fff; border: 1px solid var(--line); color: var(--muted); font-size: 15px; }
  .wk-steps li span { display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 8px; background: var(--soft); color: var(--blue); font-size: 13px; }
  .wk-steps li.on { border-color: var(--blue); color: var(--navy); box-shadow: 0 4px 12px rgba(23,111,209,.15); }
  .wk-steps li.on span, .wk-steps li.done span { background: var(--grad); color: #fff; }
  .wk-steps + .wk-card { margin-top: 12px; }
  .wk-nav { display: flex; gap: 10px; margin-top: 18px; }
  .wk-nav .wk-submit { flex: 1; margin-top: 0; }
  .wk-back { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 52px; padding: 0 16px; border-radius: 14px; border: 1px solid var(--line); background: #fff; color: var(--navy); font: inherit; font-size: 16px; cursor: pointer; }
  .wk-back:disabled { opacity: .6; }
`;
