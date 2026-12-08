// Where a student's own Hifz plans are kept: the student_hifz_plans table
// (supabase/migrations/20261208_my_hifz_plan.sql), one row per month, which
// only the student can read. Until that table exists the plans are kept in
// this browser, and they move to the table the first time it is there.
//
// load(month) → plan | null; save(month, plan | null) (null removes it).

const MISSING_TABLE = new Set(["42P01", "PGRST205", "PGRST204"]);
const localKey = (studentId, month) => `aqc-my-hifz-plan:${studentId}:${month}`;

function readLocal(studentId, month) {
  try { const v = localStorage.getItem(localKey(studentId, month)); return v ? JSON.parse(v) : null; } catch { return null; }
}
function writeLocal(studentId, month, plan) {
  try {
    if (plan) localStorage.setItem(localKey(studentId, month), JSON.stringify(plan));
    else localStorage.removeItem(localKey(studentId, month));
  } catch { /* private mode: not kept */ }
}

export function createSupabasePlanRepo(supabase, studentId) {
  let tableMissing = false;
  const missing = (error) => error && (MISSING_TABLE.has(error.code) || /student_hifz_plans/.test(error.message || "") && /does not exist|schema cache/i.test(error.message || ""));

  const upsert = async (month, plan) => {
    const { error } = await supabase.from("student_hifz_plans")
      .upsert({ student_id: studentId, month, plan, updated_at: new Date().toISOString() }, { onConflict: "student_id,month" });
    return error;
  };

  return {
    async load(month) {
      if (!tableMissing) {
        const { data, error } = await supabase.from("student_hifz_plans").select("plan").eq("student_id", studentId).eq("month", month).maybeSingle();
        if (!error) {
          if (data) return data.plan;
          // A plan kept in this browser before the table existed: move it up.
          const kept = readLocal(studentId, month);
          if (kept && !(await upsert(month, kept))) writeLocal(studentId, month, null);
          return kept;
        }
        if (!missing(error)) throw new Error(error.message);
        tableMissing = true;
      }
      return readLocal(studentId, month);
    },
    async save(month, plan) {
      if (!tableMissing) {
        const error = plan ? await upsert(month, plan)
          : (await supabase.from("student_hifz_plans").delete().eq("student_id", studentId).eq("month", month)).error;
        if (!error) return;
        if (!missing(error)) throw new Error(error.message);
        tableMissing = true;
      }
      writeLocal(studentId, month, plan);
    },
  };
}

// Demo and tests: kept in memory.
export function createMemoryPlanRepo(store = new Map()) {
  const copy = (v) => (v ? JSON.parse(JSON.stringify(v)) : null);
  return {
    async load(month) { return copy(store.get(month)); },
    async save(month, plan) { if (plan) store.set(month, copy(plan)); else store.delete(month); },
  };
}
