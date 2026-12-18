// Where holiday plans are kept: the holiday_plans table
// (supabase/migrations/20261216_holiday_plans.sql), or memory for the
// localhost demos and tests.
//
//   list(studentIds, { since }) → rows (newest first)
//   positions(studentIds) → { studentId: current Hifz unit }
//   save(row) → row (insert when it has no id)
//   remove(id)
//   mark(planId, track, index, date | null) → done map (the student's tick)

import { toggleDone } from "./holidayPlan.js";

const fail = (error) => { if (error) throw new Error(error.message); };

export function createSupabaseHolidayRepo(supabase) {
  return {
    async list(ids, { since } = {}) {
      if (!ids.length) return [];
      let q = supabase.from("holiday_plans").select("*").in("student_id", ids);
      if (since) q = q.gte("end_date", since);
      const { data, error } = await q.order("start_date", { ascending: false });
      fail(error);
      return data || [];
    },
    async positions(ids) {
      if (!ids.length) return {};
      const { data, error } = await supabase.from("hifz_settings").select("student_id,current_unit").in("student_id", ids);
      if (error) return {};
      return Object.fromEntries((data || []).map((r) => [r.student_id, r.current_unit]));
    },
    async save(row) {
      const body = { ...row, updated_at: new Date().toISOString() };
      delete body.id; delete body.created_at;
      const { data, error } = row.id
        ? await supabase.from("holiday_plans").update(body).eq("id", row.id).select().single()
        : await supabase.from("holiday_plans").insert(body).select().single();
      fail(error);
      return data;
    },
    async remove(id) {
      fail((await supabase.from("holiday_plans").delete().eq("id", id)).error);
    },
    async mark(planId, track, index, date) {
      const { data, error } = await supabase.rpc("mark_holiday_lesson", { p_plan: planId, p_track: track, p_index: index, p_date: date });
      fail(error);
      return data;
    },
  };
}

// Demo and tests: rows in a Map (shared by a demo's teacher and student).
export function createMemoryHolidayRepo(store = new Map(), positions = {}) {
  const copy = (v) => JSON.parse(JSON.stringify(v));
  let n = store.size;
  return {
    async list(ids, { since } = {}) {
      return [...store.values()].filter((r) => ids.includes(r.student_id) && (!since || r.end_date >= since))
        .sort((a, b) => b.start_date.localeCompare(a.start_date)).map(copy);
    },
    async positions(ids) { return Object.fromEntries(ids.filter((id) => id in positions).map((id) => [id, positions[id]])); },
    async save(row) {
      const saved = { done: {}, ...copy(row), id: row.id || `demo-holiday-${++n}` };
      store.set(saved.id, saved);
      return copy(saved);
    },
    async remove(id) { store.delete(id); },
    async mark(planId, track, index, date) {
      const r = store.get(planId);
      if (!r) throw new Error("Plan not found.");
      const has = !!r.done?.[track]?.[index];
      if (!!date === has) return copy(r.done);
      r.done = toggleDone(r.done, track, index, date);
      return copy(r.done);
    },
  };
}
