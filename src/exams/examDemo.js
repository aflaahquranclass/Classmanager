// Sample exams for the portal's demo mode (?demo=1 on localhost): one coming
// up, a Hifz exam passed with a report, and a Thilawa exam not passed.
import { generateExamQuestions, questionRange } from "./questions.js";

// Same questions on every load.
function seeded(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

const hifzQs = generateExamQuestions({ type: "muraja", juz: [30], count: 3, random: seeded(7) });
const hifzQuestions = hifzQs.map((q, i) => {
  const range = questionRange(q);
  return {
    ...q,
    range,
    result: i === 1 ? "not_correct" : "correct",
    mistakes: i === 1 ? [`${range[0] + 1}:1`, `${range[0] + 1}:3`] : i === 2 ? [`${range[0]}:2`] : [],
    remark: i === 1 ? "Mixed up the start of the second ayah. Revise this page." : "",
  };
});

export const DEMO_EXAM_ROWS = [
  {
    id: "demo-exam-1", title: "December Hifz exams", kind: "hifz", exam_type: "new_juz",
    exam_date: "2026-12-22", start_time: "16:00:00", end_time: "16:20:00", teacher_name: "Ustaz Ahmed",
    juz: [29], from_page: null, to_page: null, status: "scheduled", final_result: null, has_report: false,
  },
  {
    id: "demo-exam-2", title: "December Hifz exams", kind: "hifz", exam_type: "muraja",
    exam_date: "2026-12-10", start_time: "16:00:00", end_time: "16:20:00", teacher_name: "Ustaz Ahmed",
    juz: [30], from_page: null, to_page: null, status: "completed", final_result: "pass", has_report: true,
  },
  {
    id: "demo-exam-3", title: "Thilawa term exam", kind: "thilawa", exam_type: "thilawa",
    exam_date: "2026-11-26", start_time: "17:00:00", end_time: "17:15:00", teacher_name: "Ustaza Mariyam",
    juz: null, from_page: 3, to_page: 4, status: "completed", final_result: "not_passed", has_report: true,
  },
];

export const DEMO_EXAM_REPORTS = {
  "demo-exam-2": {
    exam_date: "2026-12-10", final_result: "pass", questions: hifzQuestions,
    comments: "Well done! Strong memorisation of Juz 30. Keep revising the second question's page daily.",
  },
  "demo-exam-3": {
    exam_date: "2026-11-26", final_result: "not_passed",
    comments: "Work on the madd lengths and the ghunnah of noon saakinah, then we'll retake the exam.",
    questions: [{
      kind: "thilawa", questionType: "Thilawa", fromPage: 3, toPage: 4,
      mistakes: [
        { verseKey: "2:6", position: 1, page: 3, line: 1, wordText: "إِنَّ", category: "noon_sakinah" },
        { verseKey: "2:7", position: 1, page: 3, line: 2, wordText: "خَتَمَ", category: "lahn_jali" },
        { verseKey: "2:10", position: 3, page: 3, line: 5, wordText: "مَّرَضٌ", category: "madd" },
        { verseKey: "2:20", position: 2, page: 4, line: 3, wordText: "ٱلْبَرْقُ", category: "raa" },
      ],
    }],
  },
};
