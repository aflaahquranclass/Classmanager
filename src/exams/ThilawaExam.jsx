// Thilawa exams: the examiner listens to the student read the pages the admin
// chose and marks mistakes on the Madinah Mushaf, word by word with a kind of
// mistake, the same way as Listen & mark in Thilawa. The result is saved like
// a Hifz exam report (hifz_exams), as one "question":
// { kind: "thilawa", fromPage, toPage, mistakes: [{ verseKey, position, page, line, wordText, category }] }.
// ThilawaExamResult shows a saved one (admin, teacher and the student portal).

import { useState } from "react";
import { X, CheckCircle2, XCircle, FileText, ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { supabase } from "../supabaseClient.js";
import { TP } from "../shared.jsx";
import MushafPage, { MushafPager, MushafPresent } from "../thilawa/MushafPage.jsx";
import { AnchoredPopup, MistakeCategoryPicker, MistakeTag } from "../thilawa/MistakeCategories.jsx";
import { RemarkLanguageSwitch, RemarkInput, useRemarkLanguage } from "./DhivehiInput.jsx";
import { describePageRange } from "./questions.js";
import { thilawaMistakes } from "./examReport.js";
import { usePortalLang } from "../portalLang.jsx";

const CSS = `
  .te-info { background: #F4F9FD; border: 1px solid #D3E9F7; border-radius: 12px; padding: 10px 14px; font-size: 13px; color: ${TP.navy}; margin-bottom: 14px; }
  .te-nav { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 6px 0 10px; }
  .te-nav-title { text-align: center; font-weight: 700; color: ${TP.navy}; font-size: 14px; }
  .te-nav-title small { display: block; font-weight: 500; color: ${TP.secondaryText}; font-size: 12px; }
  .te-btn { display: inline-flex; align-items: center; gap: 4px; min-height: 38px; padding: 0 12px; border: 1px solid #BBDCF0; border-radius: 10px; background: #FFFFFF; color: ${TP.navy}; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
  .te-btn:hover { background: #EAF4FB; }
  .te-btn:disabled { opacity: 0.45; cursor: default; }
  .te-btn-small { min-height: 30px; padding: 0 10px; font-size: 12px; }
  .te-pop-head { display: flex; align-items: center; gap: 10px; }
  .te-pop-head b { color: #FFD9CF; font: 400 28px/1.2 "Noto Naskh Arabic", "Geeza Pro", serif; }
  .te-pop-head span { flex: 1; min-width: 0; font-size: 13px; opacity: 0.85; }
  .te-pop-btn { min-height: 40px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.5); background: transparent; color: #FFFFFF; font: inherit; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 0 12px; }
  .te-pop-btn:hover { background: rgba(255,255,255,0.12); }
  .te-list { display: flex; flex-direction: column; gap: 6px; }
  .te-page { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: ${TP.secondaryText}; margin-top: 8px; }
  .te-word { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; border: 1px solid #F1D3CA; background: #FFF8F6; border-radius: 10px; padding: 6px 10px; }
  .te-word b { font: 400 24px/1.5 "UthmanicHafs", "Noto Naskh Arabic", serif; color: #7A1E0C; }
  .te-word span { font-size: 12px; color: ${TP.secondaryText}; }
  .te-word .te-del { margin-left: auto; border: none; background: transparent; color: #A5432C; cursor: pointer; padding: 6px; border-radius: 8px; }
  .te-word .te-del:hover { background: #FBEAE6; }
  .te-count { display: inline-block; font-weight: 700; color: #A5432C; background: #FBEAE6; border-radius: 999px; padding: 2px 10px; font-size: 13px; }
  .te-count-none { color: #1E6B45; background: #E3F0E7; }
  .te-mushaf { max-width: 640px; margin: 0 auto; }
  @font-face { font-family: "UthmanicHafs"; src: url("/fonts/UthmanicHafs1Ver18.woff2") format("woff2"); font-display: swap; }
  /* The Full screen button outside the Hifz pages (which style .hz-btn). */
  .te-mushaf .mf-open { display: inline-flex; align-items: center; gap: 6px; border: 1px solid #BBDCF0; border-radius: 10px; background: #FFFFFF; color: ${TP.navy}; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
  .te-mushaf .mf-open:hover { background: #EAF4FB; }
`;

const wordKey = (m) => `${m.verseKey}:${m.position}`;

// Page turning inside the exam's pages only. Next is to the left, like a printed Mushaf.
function PageNav({ page, from, to, onPage, count }) {
  const { t } = usePortalLang();
  return (
    <div className="te-nav">
      <button type="button" className="te-btn" disabled={page >= to} onClick={() => onPage(page + 1)} aria-label={t("Next page")}><ChevronLeft size={16} aria-hidden="true" />{t("Next")}</button>
      <div className="te-nav-title">{t("Page {n}", { n: page })}
        <small>{t("{a} of {b}", { a: page - from + 1, b: to - from + 1 })}{count ? ` · ${t("{n} marked here", { n: count })}` : ""}</small>
      </div>
      <button type="button" className="te-btn" disabled={page <= from} onClick={() => onPage(page - 1)} aria-label={t("Previous page")}>{t("Previous")}<ChevronRight size={16} aria-hidden="true" /></button>
    </div>
  );
}

// The marked words, page by page. With onRemove, each can be taken off.
function MistakeList({ mistakes, onRemove = null, onGo = null }) {
  const { t } = usePortalLang();
  let page = null;
  return (
    <div className="te-list">
      {thilawaMistakes({ mistakes }).map((m) => {
        const head = m.page !== page ? <div className="te-page">{t("Page {n}", { n: m.page })}</div> : null;
        page = m.page;
        return (
          <div key={wordKey(m)}>
            {head}
            <div className="te-word">
              <b lang="ar" dir="rtl">{m.wordText}</b>
              <span>{t("Ayah {ayah}", { ayah: m.verseKey })}</span>
              <MistakeTag category={m.category} />
              {onGo && <button type="button" className="te-btn te-btn-small" onClick={() => onGo(m.page)}>{t("Show")}</button>}
              {onRemove && <button type="button" className="te-del" onClick={() => onRemove(m)} aria-label={`Remove ${m.wordText}`}><Trash2 size={15} aria-hidden="true" /></button>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---------- examiner: mark a Thilawa exam ----------

// candidate: the exam_candidates row (with exam_sessions); report: the saved
// result when reopening it to edit. onDone after saving.
export function ThilawaExamMarking({ candidate, report = null, teacherId, showToast, onDone, onCancel }) {
  const from = candidate.from_page, to = candidate.to_page;
  const saved = report?.questions?.[0];
  const [page, setPage] = useState(from);
  const [marks, setMarks] = useState(saved?.mistakes || []);
  const [selected, setSelected] = useState(null); // { key, el }: the word whose pop-up is open
  const [comments, setComments] = useState(report?.comments || "");
  const [result, setResult] = useState(report?.finalResult || null);
  const [date, setDate] = useState(report?.examDate || candidate.exam_sessions.exam_date);
  const [busy, setBusy] = useState(false);
  const [dhivehi, setDhivehi] = useRemarkLanguage();

  const tapWord = (w) => {
    if (!marks.some((m) => wordKey(m) === w.key)) {
      setMarks((prev) => [...prev, { verseKey: w.verseKey, position: w.position, page: w.page, line: w.line, wordText: w.hafs || w.text, category: null }]);
    }
    setSelected({ key: w.key, el: w.el });
  };
  const sel = selected && marks.find((m) => wordKey(m) === selected.key);
  const setCategory = (key, category) => setMarks((prev) => prev.map((m) => (wordKey(m) === key ? { ...m, category } : m)));
  const remove = (key) => { setMarks((prev) => prev.filter((m) => wordKey(m) !== key)); setSelected(null); };
  const turn = (p) => { setSelected(null); setPage(Math.max(from, Math.min(to, p))); };
  const onPage = marks.filter((m) => m.page === page).length;

  const submit = async () => {
    if (!date) { showToast("Pick the exam date."); return; }
    if (!result) { showToast("Choose a final decision — Pass or Not Passed."); return; }
    setBusy(true);
    try {
      const payload = {
        teacher_id: teacherId,
        student_name: candidate.student_name,
        exam_date: date,
        questions: [{
          kind: "thilawa", questionType: "Thilawa", fromPage: from, toPage: to, mistakes: thilawaMistakes({ mistakes: marks }),
          result: result === "pass" ? "correct" : "incorrect", remark: "",
        }],
        recitation_comments: comments.trim() || null,
        final_result: result,
      };
      const { data: row, error } = report
        ? await supabase.from("hifz_exams").update(payload).eq("id", report.id).select("id").single()
        : await supabase.from("hifz_exams").insert(payload).select("id").single();
      if (error) throw error;
      const { error: linkError } = await supabase.rpc("complete_exam_candidate", { p_candidate: candidate.id, p_report: row.id });
      if (linkError) throw linkError;
      showToast(report ? "Thilawa exam result updated" : "Thilawa exam result submitted");
      onDone();
    } catch {
      showToast("Couldn't save the exam. Please try again.");
    }
    setBusy(false);
  };

  return (
    <div className="lc-card">
      <style>{CSS}</style>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px", marginBottom: "12px" }}>
        <div style={{ fontSize: "18px", fontWeight: 700 }}>{report ? "Edit Thilawa Exam" : "Thilawa Exam"} · {candidate.student_name}</div>
        <button type="button" className="lc-btn" onClick={onCancel}>Cancel</button>
      </div>
      <div className="te-info">
        {candidate.exam_sessions.title} · {describePageRange(from, to)}.{" "}
        Listen to the student read these pages. Tap a word where they make a mistake to mark it, then choose the kind of mistake; tap it again to change or remove it.
      </div>
      <div style={{ maxWidth: "220px", marginBottom: "12px" }}>
        <label style={{ fontSize: "12px", color: TP.secondaryText, display: "block", marginBottom: "6px" }} htmlFor="te-date">Exam date</label>
        <input id="te-date" className="lc-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>

      <div className="te-mushaf">
        <MushafPresent page={page} startFull={false} who={candidate.student_name}
          onNext={page < to ? () => turn(page + 1) : null} onPrev={page > from ? () => turn(page - 1) : null}>
          <PageNav page={page} from={from} to={to} onPage={turn} count={onPage} />
          <MushafPager page={page} onNext={page < to ? () => turn(page + 1) : null} onPrev={page > from ? () => turn(page - 1) : null}>
            {(p, current) => <MushafPage page={p} marks={marks} onWordTap={current ? tapWord : null} selectedKey={current ? selected?.key || null : null} />}
          </MushafPager>
          {sel && (
            <AnchoredPopup anchor={selected.el} label="Marked word" onClose={() => setSelected(null)} deps={[sel.category]}>
              <div className="te-pop-head">
                <b lang="ar">{sel.wordText}</b>
                <span>Page {sel.page} · Ayah {sel.verseKey}</span>
                <button type="button" className="mc-pop-close" onClick={() => setSelected(null)} aria-label="Close"><X size={16} aria-hidden="true" /></button>
              </div>
              <div className="mc-pop-label">Kind of mistake</div>
              <MistakeCategoryPicker value={sel.category} onChange={(c) => setCategory(selected.key, c)} />
              <div style={{ display: "flex", gap: "8px" }}>
                <button type="button" className="te-pop-btn" style={{ flex: 1 }} onClick={() => setSelected(null)}><CheckCircle2 size={16} aria-hidden="true" />Done</button>
                <button type="button" className="te-pop-btn" style={{ flex: 1 }} onClick={() => remove(selected.key)}><Trash2 size={16} aria-hidden="true" />Remove</button>
              </div>
            </AnchoredPopup>
          )}
        </MushafPresent>
      </div>

      <div style={{ marginTop: "18px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "8px" }}>
          <div style={{ fontSize: "15px", fontWeight: 700 }}>Marked mistakes</div>
          <span className={`te-count ${marks.length ? "" : "te-count-none"}`}>{marks.length}</span>
        </div>
        {marks.length === 0
          ? <div style={{ fontSize: "13px", color: TP.secondaryText }}>No mistakes marked yet.</div>
          : <MistakeList mistakes={marks} onRemove={(m) => remove(wordKey(m))} onGo={turn} />}
      </div>

      <div style={{ marginTop: "22px" }}>
        <label style={{ fontSize: "14px", fontWeight: 700, display: "block", marginBottom: "8px" }}>Recitation comments</label>
        <RemarkLanguageSwitch dhivehi={dhivehi} onChange={setDhivehi} />
        <RemarkInput multiline dhivehi={dhivehi} className="lc-input" rows={4} style={{ resize: "vertical", width: "100%" }}
          value={comments} onValue={setComments}
          placeholder="Tajweed, fluency, makharij, strengths, what to work on…"
          dvPlaceholder="ތަޖްވީދު، ކިޔެވުމުގެ ފެންވަރު، ރަނގަޅު ކަންކަމާއި ހަރުދަނާ ކުރަންޖެހޭ ކަންކަން…" />
      </div>

      <div style={{ marginTop: "22px", background: "#F4F9FD", border: "1px solid #D3E9F7", borderRadius: "14px", padding: "18px" }}>
        <div style={{ fontSize: "15px", fontWeight: 700, marginBottom: "4px" }}>Final decision</div>
        <div style={{ fontSize: "13px", color: TP.secondaryText, marginBottom: "14px" }}>Please select the final result for this exam (required).</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
          <button type="button" className={`tp-decision-btn ${result === "pass" ? "tp-decision-btn-pass-active" : ""}`} onClick={() => setResult("pass")}>
            <CheckCircle2 size={20} aria-hidden="true" />Pass
          </button>
          <button type="button" className={`tp-decision-btn ${result === "not_passed" ? "tp-decision-btn-fail-active" : ""}`} onClick={() => setResult("not_passed")}>
            <XCircle size={20} aria-hidden="true" />Not Passed
          </button>
        </div>
      </div>

      <button type="button" className="tp-btn-gradient" style={{ marginTop: "22px" }} disabled={busy} onClick={submit}>
        {busy ? <span className="lc-spinner"></span> : <FileText size={16} aria-hidden="true" />}
        {busy ? "Saving…" : report ? "Update exam result" : "Submit exam result"}
      </button>
    </div>
  );
}

// ---------- a saved Thilawa exam ----------

// q: the saved question ({ kind: "thilawa", fromPage, toPage, mistakes }).
// The pages read with the marked words in the Mushaf, then the list of them.
export function ThilawaExamResult({ q }) {
  const { t, q: qw } = usePortalLang();
  const [page, setPage] = useState(q.fromPage);
  const mistakes = q.mistakes || [];
  return (
    <div>
      <style>{CSS}</style>
      <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", marginBottom: "6px" }}>
        <strong style={{ color: TP.navy }}>{qw(describePageRange(q.fromPage, q.toPage))}</strong>
        <span className={`te-count ${mistakes.length ? "" : "te-count-none"}`}>
          {mistakes.length ? t("{n} mistakes marked", { n: mistakes.length }) : t("No mistakes marked")}
        </span>
      </div>
      <div className="te-mushaf">
        <PageNav page={page} from={q.fromPage} to={q.toPage} onPage={setPage} count={mistakes.filter((m) => m.page === page).length} />
        <MushafPager page={page} onNext={page < q.toPage ? () => setPage(page + 1) : null} onPrev={page > q.fromPage ? () => setPage(page - 1) : null}>
          {(p) => <MushafPage page={p} marks={mistakes} />}
        </MushafPager>
      </div>
      {mistakes.length > 0 && <div style={{ marginTop: "12px" }}><MistakeList mistakes={mistakes} onGo={setPage} /></div>}
    </div>
  );
}
