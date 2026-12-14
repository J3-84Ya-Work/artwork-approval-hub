"use client";
import { useSyncExternalStore } from "react";
import { Blocked, logSignIn, normMobile } from "./engine";
import { buildSeed } from "./seed";
import type { Ctx, DB, User } from "./types";

// Mock-up persistence: whole DB lives in localStorage. A real build would be API + Postgres.
const KEY = "ach-mockup-v14";
interface State { db: DB; userId: string | null }
let state: State | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

function init(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const s = JSON.parse(raw) as State; if (s.db?.requests && s.db.delegations) return s; }
  } catch { /* corrupted or blocked storage: fall through to seed */ }
  return { db: buildSeed(), userId: null };
}
function commit(next: State) {
  state = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage full: keep in memory */ }
  emit();
}

const snapshot = () => (state ??= init());
const sub = (cb: () => void) => { subs.add(cb); return () => subs.delete(cb); };
/** Session including the signed-out state. Used by the shell, sign-in and review-link pages. */
export function useSession() {
  const s = useSyncExternalStore(sub, snapshot, () => null);
  if (!s) return null;
  return { db: s.db, user: (s.userId && s.db.users.find((u) => u.id === s.userId)) || null };
}
/** Signed-in app state. Null while loading or signed out, so pages can simply return null. */
export function useApp() {
  const s = useSession();
  return s && s.user ? { db: s.db, user: s.user } : null;
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string; blocked: boolean };
/** Run an engine action as the current user. Clones the DB; rule refusals are kept for the audit trail, plain errors are discarded. */
export function act<A, T>(fn: (db: DB, ctx: Ctx, a: A) => T, a: A): Result<T> {
  const cur = snapshot();
  if (!cur.userId) return { ok: false, error: "You are signed out.", blocked: false };
  const db = structuredClone(cur.db);
  const ctx: Ctx = { actor: db.users.find((u) => u.id === cur.userId)!, now: new Date().toISOString() };
  try {
    const value = fn(db, ctx, a);
    commit({ ...cur, db });
    return { ok: true, value };
  } catch (e) {
    if (e instanceof Blocked) { commit({ ...cur, db }); return { ok: false, error: e.message, blocked: true }; }
    return { ok: false, error: (e as Error).message, blocked: false };
  }
}
/** Sign in as a user. `method` is written to the audit trail (customers: mobile number, no OTP). */
export function signIn(userId: string, method?: string) {
  const cur = snapshot(); const db = structuredClone(cur.db);
  const actor = db.users.find((u) => u.id === userId); if (!actor) return;
  if (method) logSignIn(db, { actor, now: new Date().toISOString() }, { method });
  commit({ db, userId });
}
export const switchUser = (id: string) => signIn(id);
/** Current state without subscribing (for code that runs in an event handler). */
export const peek = () => snapshot();
export const signOut = () => commit({ ...snapshot(), userId: null });
export const resetDemo = () => commit({ db: buildSeed(), userId: snapshot().userId });

/** Mobile-number-only sign-in. Returns the matching active customer contact, or null. No OTP, by design. */
export function findContact(db: DB, mobile: string, customerId?: string) {
  const m = normMobile(mobile);
  return m ? db.users.find((u) => u.role === "CUSTOMER" && u.mobile === m && u.active !== false && (!customerId || u.customerId === customerId)) ?? null : null;
}
export type { User };
