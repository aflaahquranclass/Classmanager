// The workshop review form's questions and answers, and summarizeReviews()
// which counts them up. No imports, so the tests can load it on their own.
// The values are what's saved; they must match the checks in
// supabase/migrations/20261126_workshop_reviews.sql and
// 20261230_digital_workshop_review.sql.
//
// The questions below are the prayer session's; a workshop with its own
// wording is in QUESTIONS, by its key. Read them through questionsFor(key).

export const RATINGS = [
  { value: "very_good", dv: "ވަރަށް ރަނގަޅު", en: "Very good", color: "#1E7A4C", bg: "#E3F5EA" },
  { value: "good", dv: "ރަނގަޅު", en: "Good", color: "#176FD1", bg: "#E6F0FB" },
  { value: "improve", dv: "ރަނގަޅުކޮށްލަން ފެނޭ", en: "Could be better", color: "#9C6B12", bg: "#FDF3DC" },
];

// Each is a column of workshop_reviews.
export const RATED = [
  { key: "topics", dv: "ސެޝަންގައި އަލިއަޅުވާލި ބައިތައް", en: "Topics covered" },
  { key: "flow", dv: "ސެޝަން ކުރިއަށް ދިޔަ ގޮތް", en: "How the session went" },
  { key: "presenter", dv: "އުސްތާޛުގެ ހުށަހަޅައިދިނުން", en: "The teacher's presentation" },
  { key: "presentation", dv: "ސެޝަންގައި ބޭނުންކުރެވުނު ޕްރެޒެންޓޭޝަން", en: "Slides used in the session" },
  { key: "length", dv: "ސެޝަންގެ ދިގުމިން", en: "Length of the session" },
];

export const NEXT_QUESTION = { dv: "ޗުއްޓީގައި ނަމާދުގެ ފިޤްހާ ގުޅޭ ވޯކްޝޮޕެއް ކުރިއަށް ގެންދިއުމަށް", en: "A prayer-fiqh workshop in the holidays" };
export const NEXT_CHOICES = [
  { value: "yes", dv: "ފެނޭ", en: "Yes" },
  { value: "after_school", dv: "ސުކޫލްގެ ކިޔެވުން ފެށުމުން ކުރިއަށް ގެންދަން ފެނޭ", en: "When school starts" },
  { value: "other_topic", dv: "އެހެން މައުޟޫޢެއްގައި ކުރިއަށް ގެންދަން ފެނޭ", en: "On another topic" },
];

export const NEXT_TOPIC_LABEL = { dv: "މިފަދަ އިތުރު ވޯކްޝޮޕެއް ގެނެސްދޭނަމަ އަލިއަޅުވާލަން ބޭނުންވާ މައުޟޫޢު", en: "Topic for another workshop" };
export const COMMENT_LABEL = { dv: "މި ވޯކްޝޮޕާމެދު ދެކޭ ގޮތް", en: "What they thought of the workshop" };

const DEFAULT_QUESTIONS = {
  attended: null, // no "which workshop did you attend" question
  ratedTitle: "ސެޝަނާ ބެހޭ ގޮތުން",
  rated: RATED,
  next: { ...NEXT_QUESTION, short: "Holiday workshop" },
};

const QUESTIONS = {
  // The Digital Hunaru workshops (worksheets & books, PPT, or both). The
  // ratings are saved in the same columns as the prayer session's. The
  // attended values are the choices' keys in workshops.js.
  "quran-materials-2026-12": {
    attended: {
      dv: "ބައިވެރިވި ވޯކްޝޮޕް", en: "Workshop attended",
      choices: [
        { value: "worksheets", dv: "ވޯކްޝީޓް އަދި ފޮތް ހަދަން ދަސްކޮށްދިނުން", en: "Worksheets & books" },
        { value: "ppt", dv: "ޕީޕީޓީ ހަދަން ދަސްކޮށްދިނުން", en: "PPT" },
        { value: "both", dv: "ދެ ވޯކްޝޮޕްވެސް", en: "Both" },
      ],
    },
    ratedTitle: "ވޯކްޝޮޕާ ބެހޭ ގޮތުން",
    rated: [
      { key: "topics", dv: "ވޯކްޝޮޕްގައި ދަސްކޮށްދިން ބައިތައް", en: "What was taught" },
      { key: "flow", dv: "ވޯކްޝޮޕް ކުރިއަށް ދިޔަ ގޮތް", en: "How the workshop went" },
      { key: "presenter", dv: "ކިޔަވައިދިން ފަރާތުގެ ހުށަހަޅައިދިނުން", en: "The teacher's presentation" },
      { key: "presentation", dv: "ހަދާނެ ގޮތް ދައްކައިދިން ގޮތް", en: "How the steps were shown" },
      { key: "length", dv: "ވޯކްޝޮޕްގެ ދިގުމިން", en: "Length of the workshop" },
    ],
    next: { dv: "މިފަދަ އިތުރު ވޯކްޝޮޕެއް ކުރިއަށް ގެންދިއުމަށް", en: "Another workshop like this", short: "Another workshop" },
  },
};

// The questions of a workshop, by its saved key (e.g. "namaadhu-2026-11").
export const questionsFor = (key) => QUESTIONS[key] || DEFAULT_QUESTIONS;

export const ratingOf = (value) => RATINGS.find((r) => r.value === value);
export const nextChoiceOf = (value) => NEXT_CHOICES.find((c) => c.value === value);

// The answers counted up, for the admin tab and the PDF: for each question,
// how many chose each answer and what share of all answers that is (whole
// percent), plus the topics asked for and the comments, newest first.
// rows: workshop_reviews rows; key: the workshop they are for.
export function summarizeReviews(rows, key) {
  const q = questionsFor(key);
  const total = rows.length;
  const pct = (n) => (total ? Math.round((n / total) * 100) : 0);
  const count = (field, choices) => choices.map((c) => {
    const n = rows.filter((r) => r[field] === c.value).length;
    return { ...c, n, pct: pct(n) };
  });
  const rated = q.rated.map((r) => ({ ...r, counts: count(r.key, RATINGS) }));
  // Every "very good" or "good" over every rating given.
  const positive = rated.reduce((a, r) => a + r.counts[0].n + r.counts[1].n, 0);
  const newest = [...rows].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return {
    total,
    attended: q.attended && { dv: q.attended.dv, en: q.attended.en, counts: count("attended", q.attended.choices) },
    ratedTitle: q.ratedTitle,
    rated,
    positivePct: total ? Math.round((positive / (total * rated.length)) * 100) : 0,
    next: { ...q.next, counts: count("next_workshop", NEXT_CHOICES) },
    topics: newest.filter((r) => r.next_topic?.trim()).map((r) => ({ id: r.id, text: r.next_topic.trim(), at: r.created_at })),
    comments: newest.filter((r) => r.comment?.trim()).map((r) => ({ id: r.id, text: r.comment.trim(), at: r.created_at })),
    lastAt: newest[0]?.created_at || null,
  };
}
