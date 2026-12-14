// Prepress effort: hours per round, who did what, and what rework costs.
import type { DB, Request, User, WorkSession } from "./types";

export const RATE = 650; // ponytail: one flat ₹/hour placeholder; swap for a per-role rate card once finance gives real numbers
const SESSION_CAP = 8; // a session left open overnight counts as one working day, not 20 hours

export const hoursOf = (w: WorkSession, now: number) => Math.min(SESSION_CAP, Math.max(0, ((w.to ? Date.parse(w.to) : now) - Date.parse(w.from)) / 36e5));
export const fmtH = (h: number) => (h < 0.1 ? "0 h" : h < 10 ? `${h.toFixed(1)} h` : `${Math.round(h)} h`);
export const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export interface Effort { hours: number; reworkHours: number; rounds: number; reworks: number; cost: number; reworkCost: number }
export function effortOf(r: Request, now: number): Effort {
  const w = r.work ?? []; const hours = w.reduce((s, x) => s + hoursOf(x, now), 0); const reworkHours = w.filter((x) => x.round > 1).reduce((s, x) => s + hoursOf(x, now), 0);
  return { hours, reworkHours, rounds: new Set(w.map((x) => x.round)).size, reworks: Math.max(0, r.versions.filter((v) => v.decisions.some((d) => d.decision !== "APPROVED")).length), cost: hours * RATE, reworkCost: reworkHours * RATE };
}
export function totalEffort(reqs: Request[], now: number) {
  const e = reqs.map((r) => effortOf(r, now));
  return { hours: e.reduce((s, x) => s + x.hours, 0), reworkHours: e.reduce((s, x) => s + x.reworkHours, 0), orders: e.filter((x) => x.hours > 0).length, reworks: e.reduce((s, x) => s + x.reworks, 0), cost: e.reduce((s, x) => s + x.cost, 0), reworkCost: e.reduce((s, x) => s + x.reworkCost, 0) };
}

export interface Person { user: User; now?: Request; since?: string; picked: number; sent: number; approved: number; hours: number; weekHours: number }
export function team(db: DB, now: number): Person[] {
  const week = now - 7 * 864e5;
  return db.users.filter((u) => u.role === "PREPRESS" && u.active !== false).map((user) => {
    const sessions = db.requests.flatMap((r) => (r.work ?? []).filter((w) => w.by === user.id).map((w) => ({ r, w })));
    const open = sessions.find((x) => !x.w.to);
    const versions = db.requests.flatMap((r) => r.versions.filter((v) => v.createdBy === user.id));
    return {
      user, now: open?.r, since: open?.w.from, picked: sessions.length, sent: versions.length,
      approved: versions.filter((v) => v.status === "APPROVED").length,
      hours: sessions.reduce((s, x) => s + hoursOf(x.w, now), 0),
      weekHours: sessions.filter((x) => Date.parse(x.w.to ?? new Date(now).toISOString()) >= week).reduce((s, x) => s + hoursOf(x.w, now), 0),
    };
  });
}
