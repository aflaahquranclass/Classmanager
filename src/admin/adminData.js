// Small admin hooks the staff app runs all the time (sidebar badge counts,
// salary adjustments). They live here, apart from the admin tabs, so the tabs
// themselves can be downloaded only when they're opened.
import { useState, useEffect, useCallback } from "react";
import { supabase } from "../supabaseClient.js";
import { bonusList } from "../payments/salary.js";

// How many rows of a table are still "pending", refreshed every minute, and a
// reload to call after the admin acts on one.
function usePendingCount(table, enabled) {
  const [count, setCount] = useState(0);
  const load = useCallback(async () => {
    if (!enabled) return;
    const { count: n, error } = await supabase.from(table).select("id", { count: "exact", head: true }).eq("status", "pending");
    if (!error) setCount(n || 0);
  }, [table, enabled]);
  useEffect(() => {
    load();
    const timer = setInterval(load, 60_000);
    return () => clearInterval(timer);
  }, [load]);
  return [count, load];
}

export const usePendingWorkshopCount = (enabled) => usePendingCount("workshop_registrations", enabled);
export const usePendingStoreOrderCount = (enabled) => usePendingCount("store_orders", enabled);
export const usePendingHifzTestCount = (enabled) => usePendingCount("hifz_test_registrations", enabled);
export const usePendingSlipCount = (enabled) => usePendingCount("payment_slips", enabled);
export const usePendingReviewCount = (enabled) => usePendingCount("reviews", enabled);
export const usePendingRegistrationCount = (enabled) => usePendingCount("class_registrations", enabled);
export const usePendingInfoCount = (enabled) => usePendingCount("student_info_updates", enabled);

// Bonuses are a list ({ amount, note }); rows saved before the list existed
// only have the single bonus / bonus_note.
const ADJ_FROM_DB = (r) => {
  const bonuses = bonusList(Array.isArray(r.bonuses) && r.bonuses.length ? { bonuses: r.bonuses } : { bonus: r.bonus, bonusNote: r.bonus_note });
  return {
    adjustment: Number(r.adjustment) || 0,
    adjustmentNote: r.adjustment_note || "",
    bonuses,
    bonus: bonuses.reduce((n, b) => n + b.amount, 0),
  };
};

// The month's adjustments and bonuses by teacher id, and a save for one.
// mode: online or physical — a teacher in both parts has a sheet in each
// (classModes.js).
export function useSalaryAdjustments(month, enabled, mode = "online") {
  const [byMonth, setByMonth] = useState({});
  const key = `${month}:${mode}`;
  useEffect(() => {
    if (!enabled || byMonth[key]) return;
    supabase.from("teacher_salary_adjustments").select("*").eq("month", month).eq("mode", mode).then(({ data, error }) => {
      setByMonth((prev) => ({ ...prev, [key]: error ? {} : Object.fromEntries((data || []).map((r) => [r.teacher_id, ADJ_FROM_DB(r)])) }));
    });
  }, [key, enabled, byMonth]);
  const save = useCallback(async (teacherId, adj) => {
    const bonuses = bonusList(adj);
    const { data, error } = await supabase.from("teacher_salary_adjustments").upsert({
      teacher_id: teacherId, month, mode,
      adjustment: Number(adj.adjustment) || 0, adjustment_note: adj.adjustmentNote.trim() || null,
      bonuses, bonus: bonuses.reduce((n, b) => n + b.amount, 0),
      bonus_note: bonuses.map((b) => b.note).filter(Boolean).join(" · ") || null,
      updated_at: new Date().toISOString(),
    }).select().single();
    if (error) throw error;
    setByMonth((prev) => ({ ...prev, [key]: { ...(prev[key] || {}), [teacherId]: ADJ_FROM_DB(data) } }));
  }, [month, mode, key]);
  return [byMonth[key] || {}, save];
}

// Adjustments plus bonuses across all teachers, for the profit summary.
export const salaryExtrasTotal = (adjustments) =>
  Object.values(adjustments).reduce((n, a) => n + (Number(a.adjustment) || 0) + bonusList(a).reduce((m, b) => m + b.amount, 0), 0);
