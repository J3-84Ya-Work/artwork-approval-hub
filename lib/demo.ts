"use client";
// The live demo: one real order taken from order to dispatch, with the right person at every step.
// Nothing here is staged. Each step calls the same engine functions the screens call, as the same people.
import { useSyncExternalStore } from "react";
import { addItem, addPin, authorizeRelease, createRequest, decide, mapItem, PROD_CHECKS, POST_STEPS, QA_CHECKS, qaDecision, recordDownload, registerArtifact, registerProof, setFulfilment, startPrepress, tickPost } from "./engine";
import { mockFile } from "./seed";
import { act, peek, switchUser, type Result } from "./store";
import type { DB, Request } from "./types";

export interface Demo { orderId: string | null; startedAt: string; rework: boolean; ack: boolean; open: boolean }
export type StepKey = "place" | "map" | "prepare" | "check" | "decide" | "handoff" | "pressfile" | "release" | "print" | "dispatch" | "deliver";

// ───────── the demo's own small store (survives reloads, separate from the app data) ─────────
const KEY = "ach-demo-v1"; let demo: Demo | null | undefined; const subs = new Set<() => void>();
const load = (): Demo | null => { try { const raw = localStorage.getItem(KEY); return raw ? (JSON.parse(raw) as Demo) : null; } catch { return null; } };
const read = () => (demo === undefined ? (demo = load()) : demo);
const set = (d: Demo | null) => { demo = d; try { d ? localStorage.setItem(KEY, JSON.stringify(d)) : localStorage.removeItem(KEY); } catch { /* blocked storage: keep in memory */ } subs.forEach((f) => f()); };
export const useDemo = () => useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, read, () => null);
export const startDemo = (rework = true) => set({ orderId: null, startedAt: new Date().toISOString(), rework, ack: false, open: true });
export const stopDemo = () => set(null);
export const patchDemo = (p: Partial<Demo>) => { const d = read(); if (d) set({ ...d, ...p }); };

// ───────── who does what, in order ─────────
export const ORDER: StepKey[] = ["place", "map", "prepare", "check", "decide", "handoff", "pressfile", "release", "print", "dispatch", "deliver"];
export const ACTOR: Record<StepKey, string> = { place: "u-ishita", map: "u-riya", prepare: "u-dev", check: "u-meera", decide: "u-ishita", handoff: "u-riya", pressfile: "u-dev", release: "u-sanjay", print: "u-kabir", dispatch: "u-kabir", deliver: "u-kabir" };
export const STAGE: Record<StepKey, number> = { place: 1, map: 1, prepare: 2, check: 2, decide: 3, handoff: 4, pressfile: 4, release: 5, print: 6, dispatch: 6, deliver: 6 };

export interface Ctx { round: number; rework: boolean }
export const COPY: Record<StepKey, { title: (c: Ctx) => string; say: (c: Ctx) => string; why: string; cta: string }> = {
  place: { title: () => "The customer places the order", cta: "Place the order",
    say: () => "Ishita, from Kestrel Beverages, sends a new artwork order from her own portal: what she needs, by when, and her files.",
    why: "Every file is fingerprinted (SHA-256) the moment it arrives, so we can always prove exactly what was sent." },
  map: { title: () => "Sales confirms the item code", cta: "Confirm the item",
    say: () => "Riya, the account manager, matches the order to the right item. The system only offers this customer's own items.",
    why: "An item from another customer is refused, and the code locks once a proof is approved." },
  prepare: { title: (c) => (c.round > 1 ? `Prepress makes revision v${c.round}` : "Prepress prepares the proof"), cta: "Prepare the proof",
    say: (c) => (c.round > 1 ? `Dev fixes exactly what the customer asked for and registers v${c.round}. The earlier version stays on the record, locked.` : "Dev picks the job up from the prepress board, prepares the proof in PrepFlow and registers it. His time is logged on the job."),
    why: "Each version is locked. v1 is never overwritten, so the full history of changes is always there." },
  check: { title: () => "A different person checks the proof", cta: "Run the QA check",
    say: () => "Meera, the QA lead, runs the checklist: size, bleed, barcode, colours, fonts and critical text. Only then does the customer see it.",
    why: "The person who made a proof can never pass it. QA is always independent." },
  decide: { title: (c) => (c.rework && c.round === 1 ? "The customer asks for changes" : "The customer approves that exact version"), cta: "Customer decides",
    say: (c) => (c.rework && c.round === 1 ? "Ishita opens the proof, marks the exact spot, picks a reason and asks for changes. Prepress is told precisely what to fix, and the rework is counted." : "Ishita reviews the proof and approves it. Her approval is tied to this exact version and its fingerprint."),
    why: "If the file ever changes, the approval no longer applies. Nobody can edit an approved proof, not even us." },
  handoff: { title: () => "The approval reaches Lumen Press's system", cta: "Show the hand-over",
    say: () => "The moment the last approver signs, one approval message goes to Lumen Press's system and everyone gets the approved PDF by email. Sales can raise the sales order.",
    why: "Work and sales orders start only once Lumen Press's system has the approval. If their server is down it is queued and retried, never lost." },
  pressfile: { title: () => "Prepress makes the press file", cta: "Make the press file",
    say: () => "Dev ticks off final artwork, plate file and Epson proof, then registers the print-ready file, linked to the approved proof by fingerprint.",
    why: "The press file is a different file from the proof by design, so it is linked to the approval, not compared with it." },
  release: { title: () => "A separate gate releases it", cta: "Release to production",
    say: () => "Sanjay, the release authority, checks the approval is current and the press file is linked, then releases it for a named job.",
    why: "No release without verified provenance, and every release carries a manifest anyone can verify." },
  print: { title: () => "Production prints from the release", cta: "Download and print",
    say: () => "Kabir downloads the released file for plate making. Only the active release can be downloaded, and every download is logged.",
    why: "Who, which file, its fingerprint and when: all of it is in the audit trail." },
  dispatch: { title: () => "The order is dispatched", cta: "Mark dispatched",
    say: () => "The printed goods leave the factory. Kabir marks the order dispatched and the customer is told straight away.",
    why: "Status only moves forward, and the customer sees every change without having to ask." },
  deliver: { title: () => "The order is delivered", cta: "Mark delivered",
    say: () => "Delivered. The order is complete, and every version, decision and file stays on the record for good.",
    why: "One order, one history, from the first file to the last delivery." },
};

// ───────── where the demo order is right now (read from the order itself, so doing a step by hand works too) ─────────
export function findOrder(db: DB, d: Demo): Request | undefined {
  if (d.orderId) return db.requests.find((r) => r.id === d.orderId);
  return db.requests.filter((r) => r.createdBy === ACTOR.place && r.createdAt >= d.startedAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]; // a customer order placed by hand after the demo began
}
export type Where = { step: StepKey; round: number } | { step: "done" } | { step: "paused" };
export function whereIs(r: Request | undefined, d: Demo): Where {
  if (!r) return { step: "place", round: 1 };
  const round = r.versions.length + (["PREPRESS_QUEUED", "PREPRESS_IN_PROGRESS", "CHANGES_REQUESTED", "CUSTOMER_REJECTED"].includes(r.status) ? 1 : 0) || 1;
  switch (r.status) {
    case "NEEDS_INFORMATION": case "ITEM_MAPPING_PENDING": return { step: "map", round: 1 };
    case "PREPRESS_QUEUED": case "PREPRESS_IN_PROGRESS": case "CHANGES_REQUESTED": case "CUSTOMER_REJECTED": return { step: "prepare", round };
    case "INTERNAL_QA_REVIEW": return { step: "check", round };
    case "CUSTOMER_APPROVAL_PENDING": return { step: "decide", round };
    case "PRODUCTION_PREPARATION": return { step: d.ack ? "pressfile" : "handoff", round };
    case "PRODUCTION_RELEASE_REVIEW": return { step: "release", round };
    case "PRODUCTION_RELEASED": return r.fulfil === "DELIVERED" ? { step: "done" } : r.fulfil === "DISPATCHED" ? { step: "deliver", round } : { step: r.releases.at(-1)?.downloads.length ? "dispatch" : "print", round };
    default: return { step: "paused" };
  }
}

/** Where to go to do this step by hand, as the right person. */
export function handPath(step: StepKey, r?: Request): string {
  const id = r?.id ?? ""; const lv = r?.versions.at(-1)?.id ?? "";
  switch (step) {
    case "place": return "/orders/new";
    case "prepare": return r && r.status === "PREPRESS_IN_PROGRESS" ? `/orders/${id}` : "/prepress";
    case "check": case "decide": return lv ? `/orders/${id}/proof/${lv}` : `/orders/${id}`;
    case "handoff": return "/handoff";
    case "release": return `/release?id=${id}`;
    case "print": return "/release";
    case "dispatch": case "deliver": return "/dispatch";
    default: return `/orders/${id}`;
  }
}

// ───────── doing a step for real ─────────
export type Run = { ok: true; goto: string } | { ok: false; error: string };
const fail = (res: Result<unknown>): Run | null => (res.ok ? null : { ok: false, error: res.error });
const checks = (list: readonly string[]) => Object.fromEntries(list.map((c) => [c, true]));

export function runStep(step: StepKey, d: Demo): Run {
  switchUser(ACTOR[step]); // the person doing it, exactly as if they had signed in
  const db = peek().db; const r = d.orderId ? db.requests.find((x) => x.id === d.orderId) : findOrder(db, d);
  if (step !== "place" && !r) return { ok: false, error: "The demo order is not here any more. Start the demo again." };
  const id = r?.id ?? ""; const lv = r?.versions.at(-1);
  let bad: Run | null = null;

  switch (step) {
    case "place": {
      const base = "Berry Blast can sleeve 330ml"; const n = db.requests.filter((x) => x.title.startsWith(base)).length;
      const res = act(createRequest, {
        customerId: "c-kestrel", title: n ? `${base} (${n + 1})` : base, brand: "Kestrel", product: "Berry Blast", customerRef: "KST-BB-330", poRef: "PO-DEMO",
        due: new Date(Date.now() + 6 * 864e5).toISOString(), priority: "NORMAL", palette: ["#7A1F6B", "#F2B705"], processes: ["Offset printing", "Aqueous varnish", "Die cutting"],
        spec: { size: "230 × 330 × 80 mm", substrate: "350 gsm folding box board", process: "Offset 4C + 1 spot", colors: "CMYK + 1 Pantone", finish: "Matt aqueous varnish", netContent: "330 ml", barcode: "EAN-13", notes: "" },
        sources: [{ name: "Berry_Blast_brief.zip", ...mockFile(`demo-brief-${Date.now()}`, "zip") }],
      });
      if (!res.ok) return { ok: false, error: res.error };
      patchDemo({ orderId: res.value }); return { ok: true, goto: `/orders/${res.value}` };
    }
    case "map": bad = fail(act(mapItem, { id, code: "KST-CAN-330B" })); break;
    case "prepare": {
      if (r!.status !== "PREPRESS_IN_PROGRESS") { bad = fail(act(startPrepress, { id })); if (bad) return bad; }
      const n = r!.versions.length + 1;
      const res = act(registerProof, {
        id, file: { name: `Berry_Blast_proof_v${n}.pdf`, ...mockFile(`${id}-demo-v${n}`) }, source: "PREPFLOW", prepflowJobId: `PF-JOB-${2100 + n}`,
        summary: n === 1 ? "First proof from the supplied brief" : "Net weight statement added, bottom right", omit: d.rework && n === 1 ? ["netWeight"] : [],
      });
      if (!res.ok) return { ok: false, error: res.error };
      return { ok: true, goto: `/orders/${id}` };
    }
    case "check": bad = fail(act(qaDecision, { id, versionId: lv!.id, pass: true, checks: checks(QA_CHECKS) })); break;
    case "decide": {
      if (d.rework && r!.versions.length === 1) {
        bad = fail(act(addPin, { id, versionId: lv!.id, x: 65, y: 64, w: 11, h: 5, text: "The net weight, 330 ml, goes here, bottom right." })); if (bad) return bad;
        bad = fail(act(decide, { id, versionId: lv!.id, decision: "CHANGES_REQUESTED", comment: "The net weight statement is missing on the front panel. It must read 330 ml, bottom right.", reasons: ["Missing content"] }));
      } else bad = fail(act(decide, { id, versionId: lv!.id, decision: "APPROVED", comment: "Looks right. Approved." }));
      if (bad) return bad; return { ok: true, goto: `/orders/${id}/proof/${lv!.id}` };
    }
    case "handoff": patchDemo({ ack: true }); return { ok: true, goto: "/handoff" };
    case "pressfile": {
      for (const s of POST_STEPS) { bad = fail(act(tickPost, { id, step: s, on: true })); if (bad) return bad; }
      bad = fail(act(registerArtifact, { id, file: { name: "Berry_Blast_PRESS_PDFX4.pdf", ...mockFile(`${id}-demo-press`) }, transform: "PrepFlow · Print-ready PDF/X-4 + step & repeat", prepflowJobId: "PF-JOB-1900", checks: checks(PROD_CHECKS) }));
      break;
    }
    case "release": { bad = fail(act(authorizeRelease, { id, validFor: "Press 2 · PO-DEMO" })); if (bad) return bad; return { ok: true, goto: `/release?id=${id}` }; }
    case "print": { const rel = r!.releases.at(-1)!; bad = fail(act(recordDownload, { id, releaseId: rel.id, artifactId: rel.artifacts[0].id, purpose: "Plate making" })); if (bad) return bad; return { ok: true, goto: "/release" }; }
    case "dispatch": bad = fail(act(setFulfilment, { id, state: "DISPATCHED" })); if (bad) return bad; return { ok: true, goto: "/dispatch" };
    case "deliver": bad = fail(act(setFulfilment, { id, state: "DELIVERED" })); if (bad) return bad; return { ok: true, goto: "/dispatch" };
  }
  return bad ?? { ok: true, goto: `/orders/${id}` };
}

/**
 * "Demo: add a sample proof" on an order that has none yet. Does whatever is missing, as the right people:
 * sales confirms the item code, prepress picks it up and registers a sample proof. The viewer stays signed in as themselves.
 */
export function sampleFirstProof(orderId: string): Run {
  const me = peek().userId; let db = peek().db; let r = db.requests.find((x) => x.id === orderId);
  if (!r) return { ok: false, error: "Order not found." };
  if (r.versions.length) return { ok: false, error: "This order already has a proof." };
  const rid = r.id; const rproduct = r.product;
  if (!["ITEM_MAPPING_PENDING", "PREPRESS_QUEUED", "PREPRESS_IN_PROGRESS"].includes(r.status)) return { ok: false, error: r.status === "NEEDS_INFORMATION" ? "This order is waiting for the customer to answer a question, so it cannot start yet." : "This order is not at the stage where a first proof is added." };
  const back = () => { if (me) switchUser(me); };
  if (r.status === "ITEM_MAPPING_PENDING") {
    let code = r.itemCode;
    if (!code) {
      const w = r.product.toLowerCase().split(" ")[0]; const items = db.items.filter((i) => i.customerId === r.customerId);
      code = (items.find((i) => i.description.toLowerCase().includes(w)) ?? items[0])?.code;
      if (!code) { code = `DEMO-${r.id.slice(-4)}`; const add = act(addItem, { customerId: r.customerId, code, description: r.title }); if (!add.ok) return { ok: false, error: `This customer has no item codes yet and you cannot add one. ${add.error}` }; }
    }
    switchUser("u-riya"); const m = act(mapItem, { id: r.id, code }); if (!m.ok) { back(); return { ok: false, error: m.error }; }
  }
  switchUser("u-dev"); db = peek().db; const cur = db.requests.find((x) => x.id === orderId)!;
  if (cur.status !== "PREPRESS_IN_PROGRESS") { const st = act(startPrepress, { id: rid }); if (!st.ok) { back(); return { ok: false, error: st.error }; } }
  const res = act(registerProof, { id: rid, file: { name: `${rproduct.replace(/\s+/g, "_")}_proof_v1.pdf`, ...mockFile(`${rid}-sample-v1`) }, source: "PREPFLOW", prepflowJobId: `PF-JOB-${2200 + (parseInt(rid.slice(-4), 10) || 0)}`, summary: "First proof from the supplied brief (sample)" });
  back();
  return res.ok ? { ok: true, goto: `/orders/${orderId}` } : { ok: false, error: res.error };
}

const REVISABLE = ["PREPRESS_IN_PROGRESS", "INTERNAL_QA_REVIEW", "CUSTOMER_APPROVAL_PENDING", "CHANGES_REQUESTED", "CUSTOMER_REJECTED"];
/** Where a new version can be added: prepress is working, the proof is in QA, with the customer, or the customer asked for changes. */
export const canAddVersion = (r: { status: string; versions: unknown[] }) => r.versions.length > 0 && REVISABLE.includes(r.status);
/** What the next version says it changed: the customer's own comments on the live version, never internal notes. */
export function nextSummary(r: { versions: { supersededBy?: string; pins: { text: string; internal?: boolean }[] }[] }) {
  const said = ([...r.versions].reverse().find((v) => !v.supersededBy)?.pins ?? []).filter((p) => !p.internal).map((p) => p.text.trim());
  return said.length ? `Updated after your comments: ${said[0].slice(0, 80)}${said.length > 1 ? ` and ${said.length - 1} more` : ""}` : "Colour and layout refinements after review";
}
/** One click: prepress registers the next version (v2, v3…). The earlier one is kept and marked superseded. */
export function sampleNextVersion(orderId: string): Run {
  const me = peek().userId; const r = peek().db.requests.find((x) => x.id === orderId);
  if (!r) return { ok: false, error: "Order not found." };
  const live = [...r.versions].reverse().find((v) => !v.supersededBy);
  if (!live) return { ok: false, error: "This order has no proof yet. Add the first proof instead." };
  if (!canAddVersion(r)) return { ok: false, error: "A new version cannot be added at this stage." };
  const rid = r.id; const n = r.versions.length + 1; const summary = nextSummary(r); const omit = live.omit.slice(1); // a missing element comes back, so the comparison has something to show
  switchUser("u-dev");
  try {
    if (["CHANGES_REQUESTED", "CUSTOMER_REJECTED"].includes(peek().db.requests.find((x) => x.id === rid)!.status)) { const st = act(startPrepress, { id: rid }); if (!st.ok) return { ok: false, error: st.error }; }
    const res = act(registerProof, { id: rid, file: { name: `${r.product.replace(/\s+/g, "_")}_proof_v${n}.pdf`, ...mockFile(`${rid}-sample-v${n}-${Date.now()}`) }, source: "PREPFLOW", prepflowJobId: `PF-JOB-${2200 + n + (parseInt(rid.slice(-4), 10) || 0)}`, summary, omit });
    return res.ok ? { ok: true, goto: `/orders/${rid}/proof/${res.value}` } : { ok: false, error: res.error };
  } finally { if (me) switchUser(me); }
}
