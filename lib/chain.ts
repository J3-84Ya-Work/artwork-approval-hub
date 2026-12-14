// Approval chain on the customer side: named steps (Legal, Marketing, Purchase), in sequence or all at once.
import type { ApprovalMode, ApprovalStep, Customer, User, Version } from "./types";

export const modeOf = (c: Customer): ApprovalMode => c.mode ?? "ANY";
export const chainOf = (c: Customer): ApprovalStep[] => (modeOf(c) === "ANY" ? [] : c.chain ?? []);
export const STEP_LABELS = ["Legal", "Marketing", "Brand", "Purchase", "Finance", "Regulatory", "Quality", "Management"];
export const MODE_LABEL: Record<ApprovalMode, string> = { ANY: "Any approvers", PARALLEL: "All at once", SEQUENTIAL: "One after another" };

export interface StepState { userId: string; label: string; name: string; state: "done" | "turn" | "waiting"; by?: string; at?: string }
/** Where each step stands on one version. In sequence only the first open step is "turn"; the rest wait. */
export function chainState(c: Customer, v: Version, users: User[]): StepState[] {
  const ch = chainOf(c); const seq = modeOf(c) === "SEQUENTIAL";
  const done = ch.map((s) => v.decisions.find((d) => d.decision === "APPROVED" && (d.onBehalfOfId ?? d.by) === s.userId));
  const turn = done.findIndex((d) => !d);
  return ch.map((s, i) => ({ userId: s.userId, label: s.label, name: users.find((u) => u.id === s.userId)?.name ?? "Unknown", state: done[i] ? "done" : !seq || i === turn ? "turn" : "waiting", by: done[i]?.byName, at: done[i]?.at }));
}
/** The step for the person the next-step hand-over should go to: the one after the first open step. */
export const nextAfterTurn = (st: StepState[]) => { const i = st.findIndex((s) => s.state === "turn"); return i >= 0 ? st[i + 1] ?? st[0] : undefined; };

/** Who owes a decision on this version right now: the named people whose turn it is, or every approver who has not signed. */
export function holders(c: Customer, v: Version, users: User[]): User[] {
  if (chainOf(c).length) return chainState(c, v, users).filter((s) => s.state === "turn").map((s) => users.find((u) => u.id === s.userId)!).filter(Boolean);
  const done = new Set(v.decisions.filter((d) => d.decision === "APPROVED").map((d) => d.onBehalfOfId ?? d.by));
  return users.filter((u) => u.customerId === c.id && u.canApprove && u.active !== false && !done.has(u.id));
}
