import type { DB, Request, Sla, Status } from "./types";

export const SLA_STAGES = [
  { id: "intake", label: "Intake and item mapping", who: "Sales" },
  { id: "prepress", label: "Prepress and revisions", who: "Prepress" },
  { id: "qa", label: "Internal QA", who: "Prepress lead / QA" },
  { id: "customer", label: "Customer approval", who: "Customer" },
  { id: "production", label: "Press file and release", who: "Production release authority" },
] as const;
export const DEFAULT_SLA: Sla = { hours: { intake: 8, prepress: 24, qa: 8, customer: 24, production: 12 }, remindPct: 75, escalateTo: "Production head", start: 9, end: 18 };
export const SLA_KEY: Partial<Record<Status, string>> = {
  ITEM_MAPPING_PENDING: "intake", NEEDS_INFORMATION: "customer", PREPRESS_QUEUED: "prepress", PREPRESS_IN_PROGRESS: "prepress", CHANGES_REQUESTED: "prepress",
  CUSTOMER_REJECTED: "prepress", INTERNAL_QA_REVIEW: "qa", CUSTOMER_APPROVAL_PENDING: "customer", PRODUCTION_PREPARATION: "production", PRODUCTION_RELEASE_REVIEW: "production",
};
const IST = 5.5 * 3600_000;
/** Working hours between two instants: Mon to Sat, start..end IST. */
export function bizHours(from: number, to: number, start = 9, end = 18) {
  if (to <= from) return 0;
  let total = 0;
  for (let d = Math.floor((from + IST) / 864e5); d <= Math.floor((to + IST) / 864e5); d++) {
    if (new Date(d * 864e5).getUTCDay() === 0) continue; // Sunday off
    const s = d * 864e5 - IST + start * 36e5, e = d * 864e5 - IST + end * 36e5;
    total += Math.max(0, Math.min(e, to) - Math.max(s, from));
  }
  return total / 36e5;
}
export interface SlaState { key: string; target: number; used: number; pct: number; state: "ok" | "soon" | "breached" }
export function slaOf(r: Request, sla: Sla, now = Date.now()): SlaState | null {
  const key = SLA_KEY[r.status]; if (!key) return null;
  const target = sla.hours[key]; const used = bizHours(new Date(r.statusSince).getTime(), now, sla.start, sla.end);
  const pct = target ? (used / target) * 100 : 0;
  return { key, target, used, pct, state: pct >= 100 ? "breached" : pct >= sla.remindPct ? "soon" : "ok" };
}
export const slaDb = (db: DB) => db.sla ?? DEFAULT_SLA;
