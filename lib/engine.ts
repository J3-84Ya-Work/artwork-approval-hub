// Workflow engine for the mock-up. Every mutation goes through here so rules live in one place.
// Plain functions mutate a cloned DB; store.act() clones first and swaps on success.
import { chainOf, chainState, holders, nextAfterTurn } from "./chain";
import { can, type Perm } from "./perm";
import { sha256 } from "./sha256";
import { DEFAULT_SLA, SLA_STAGES, slaOf } from "./sla";
import type { ApprovalMode, ApprovalStep, Artifact, Ctx, DB, ListKey, Mail, DecisionKind, DiscoveryAnswer, IntegrationEvent, Request, Sla, SourceAsset, Status, User, Version } from "./types";

/** Rule refusal that must still leave an audit trail (kept even though the action failed). */
export class Blocked extends Error {}
function must(c: unknown, m: string): asserts c { if (!c) throw new Error(m); }
const need = (ctx: Ctx, p: Perm) => must(can(ctx.actor, p), `${ctx.actor.name} is not allowed to do this (${p}).`);

export const QA_CHECKS = [
  "Dimensions and dieline match the approved specification",
  "Bleed, trim and safety margins are correct",
  "Barcode type, value and quiet zone verified",
  "Spot colours and ink count match the job spec",
  "Fonts outlined; images at required resolution",
  "Customer-supplied critical text matches the source",
];
export const PROD_CHECKS = [
  "Artwork content matches the approved proof",
  "Step-and-repeat / imposition checked",
  "Separations and ICC profile verified",
  "Barcode scans at press resolution",
];

const nid = (db: DB, p: string) => `${p}-${(++db.counters.id).toString(36).toUpperCase().padStart(4, "0")}`;
export const getReq = (db: DB, id: string) => { const r = db.requests.find((x) => x.id === id); must(r, "Order not found."); return r; };
const getVer = (r: Request, id: string) => { const v = r.versions.find((x) => x.id === id); must(v, "Version not found."); return v; };

export function log(db: DB, ctx: Ctx, action: string, requestId: string | undefined, detail: string) {
  const prev = db.audit.at(-1)?.hash ?? "GENESIS";
  const seq = db.audit.length + 1;
  const hash = auditHash(prev, seq, ctx.now, ctx.actor.id, action, requestId, detail);
  db.audit.push({ seq, id: `EV-${seq}`, at: ctx.now, actor: ctx.actor.id, actorName: ctx.actor.name, role: ctx.actor.role, action, requestId, detail, prev, hash });
}
export const auditHash = (prev: string, seq: number, at: string, actor: string, action: string, req: string | undefined, detail: string) =>
  sha256([prev, seq, at, actor, action, req ?? "", detail].join("|"));

function mail(db: DB, ctx: Ctx, to: string, subject: string, requestId: string | undefined, key: string, link?: string, attach?: Mail["attach"], channel?: Mail["channel"]) {
  if (db.mail.some((m) => m.key === key)) return false; // dedupe repeated triggers
  db.mail.push({ id: nid(db, "MAIL"), at: ctx.now, to, subject, requestId, key, link, attach, channel });
  return true;
}
function setStatus(r: Request, s: Status, ctx: Ctx) { r.status = s; r.statusSince = ctx.now; r.updatedAt = ctx.now; }

export const liveVersion = (r: Request) => [...r.versions].reverse().find((v) => !v.supersededBy);
export const approvedVersion = (r: Request) => r.versions.find((v) => v.status === "APPROVED" && !v.supersededBy);
const customerOf = (db: DB, r: Request) => db.customers.find((c) => c.id === r.customerId)?.name ?? "Customer";

// ───────────────────────────── intake ─────────────────────────────
export interface NewRequest {
  customerId: string; title: string; brand: string; product: string; customerRef?: string; itemCode?: string;
  due: string; priority: "NORMAL" | "URGENT"; poRef?: string; spec: Request["spec"]; sources: SourceAsset[];
  palette?: [string, string]; source?: Request["source"];
  processes?: string[];
  quick?: boolean; // prepress logs the job with just a customer and a name; no source files, no item mapping
}
export function createRequest(db: DB, ctx: Ctx, a: NewRequest) {
  if (a.quick) must(can(ctx.actor, "proof:register") || can(ctx.actor, "request:create"), `${ctx.actor.name} is not allowed to log artwork.`); else need(ctx, "request:create");
  must(db.customers.some((c) => c.id === a.customerId), "Choose a customer.");
  if (ctx.actor.role === "CUSTOMER") must(ctx.actor.customerId === a.customerId, "You can only create orders for your own company.");
  if (ctx.actor.role === "SALES") must(ctx.actor.customerIds?.includes(a.customerId), "That customer is not assigned to you.");
  must(a.title.trim().length >= 3, "Give the artwork a title.");
  must(a.quick || a.sources.length > 0, "Attach at least one source file.");
  const mapped = a.itemCode && ctx.actor.role !== "CUSTOMER";
  const item = mapped ? db.items.find((i) => i.code === a.itemCode) : undefined;
  if (mapped && (item || !a.quick)) { must(item, "Item code not found in the item list."); must(item.customerId === a.customerId, "That item belongs to a different customer."); }
  const id = `ORD-${ctx.now.slice(2, 4)}${ctx.now.slice(5, 7)}-${String(++db.counters.request).padStart(4, "0")}`;
  const sales = db.users.find((u) => u.role === "SALES" && u.customerIds?.includes(a.customerId));
  const r: Request = {
    id, customerId: a.customerId, title: a.title.trim(), brand: a.brand, product: a.product, customerRef: a.customerRef,
    itemCode: item?.code ?? (a.quick ? a.itemCode || undefined : undefined), itemSource: item ? "SAP_MOCK" : a.quick ? "MANUAL" : undefined,
    source: a.source ?? (ctx.actor.role === "CUSTOMER" ? "PORTAL" : "SALES"), status: item || a.quick ? "PREPRESS_QUEUED" : "ITEM_MAPPING_PENDING", priority: a.priority, due: a.due,
    createdAt: ctx.now, updatedAt: ctx.now, statusSince: ctx.now, createdBy: ctx.actor.id, ownerId: sales?.id, poRef: a.poRef,
    palette: a.palette ?? ["#0A7EA8", "#F2B705"], processes: a.processes, spec: a.spec, sources: a.sources, versions: [], artifacts: [], releases: [], comments: [],
  };
  db.requests.unshift(r);
  log(db, ctx, "REQUEST_CREATED", id, `${a.title} · ${a.sources.length} source file(s)${item ? ` · mapped to ${item.code}` : ""}`);
  mail(db, ctx, sales?.name ?? "Sales", `New artwork order ${id}: ${r.title}`, id, `new-${id}`);
  return id;
}

export function mapItem(db: DB, ctx: Ctx, a: { id: string; code: string }) {
  need(ctx, "item:map");
  const r = getReq(db, a.id);
  if (approvedVersion(r)) {
    log(db, ctx, "ITEM_REMAP_BLOCKED", r.id, `Tried to change item code to ${a.code} after approval of v${approvedVersion(r)!.n}`);
    throw new Blocked("The item code is locked because a proof is approved. Changing it needs a new proof and a fresh approval.");
  }
  const item = db.items.find((i) => i.code === a.code);
  must(item, "Item code not found in the item list.");
  if (item.customerId !== r.customerId) {
    log(db, ctx, "ITEM_MAP_REJECTED", r.id, `${a.code} belongs to another customer`);
    throw new Blocked(`${a.code} belongs to a different customer. Pick an item for ${customerOf(db, r)}.`);
  }
  r.itemCode = item.code; r.itemSource = "SAP_MOCK";
  if (r.status === "ITEM_MAPPING_PENDING" || r.status === "NEEDS_INFORMATION") setStatus(r, "PREPRESS_QUEUED", ctx);
  log(db, ctx, "ITEM_MAPPED", r.id, `Mapped to ${item.code} (${item.description})`);
  mail(db, ctx, "Prepress", `${r.id} is ready for prepress`, r.id, `queued-${r.id}-${item.code}`);
}

export function requestInfo(db: DB, ctx: Ctx, a: { id: string; message: string }) {
  need(ctx, "request:triage");
  const r = getReq(db, a.id);
  must(a.message.trim().length >= 10, "Say what is missing (at least 10 characters).");
  must(["ITEM_MAPPING_PENDING", "PREPRESS_QUEUED"].includes(r.status), "Information can only be requested before prepress starts.");
  r.infoRequest = a.message.trim(); setStatus(r, "NEEDS_INFORMATION", ctx);
  log(db, ctx, "INFO_REQUESTED", r.id, a.message.trim());
  mail(db, ctx, customerOf(db, r), `${r.id}: we need more information`, r.id, `info-${r.id}-${ctx.now}`);
}
export function provideInfo(db: DB, ctx: Ctx, a: { id: string; message: string }) {
  const r = getReq(db, a.id);
  must(ctx.actor.customerId === r.customerId, "Only the ordering company can answer.");
  must(r.status === "NEEDS_INFORMATION", "No information is being requested.");
  must(a.message.trim().length >= 3, "Write a reply.");
  r.comments.push({ id: nid(db, "C"), by: ctx.actor.id, byName: ctx.actor.name, role: ctx.actor.role, text: a.message.trim(), internal: false, at: ctx.now });
  r.infoRequest = undefined; setStatus(r, r.itemCode ? "PREPRESS_QUEUED" : "ITEM_MAPPING_PENDING", ctx);
  log(db, ctx, "INFO_PROVIDED", r.id, a.message.trim());
}

// ───────────────────────────── prepress ─────────────────────────────
export function startPrepress(db: DB, ctx: Ctx, a: { id: string }) {
  need(ctx, "proof:register");
  const r = getReq(db, a.id);
  must(["PREPRESS_QUEUED", "CHANGES_REQUESTED", "CUSTOMER_REJECTED"].includes(r.status), "This order is not waiting for prepress.");
  r.assigneeId = ctx.actor.id; setStatus(r, "PREPRESS_IN_PROGRESS", ctx);
  (r.work ??= []).push({ by: ctx.actor.id, byName: ctx.actor.name, from: ctx.now, round: r.versions.length + 1 });
  log(db, ctx, "PREPRESS_STARTED", r.id, `${ctx.actor.name} picked up ${r.versions.length ? `revision v${r.versions.length + 1}` : "the job"}`);
}

export interface FileMeta { name: string; size: number; mime: string; sha256: string }
export function registerProof(db: DB, ctx: Ctx, a: { id: string; file: FileMeta; summary: string; source?: "PREPFLOW" | "UPLOAD"; prepflowJobId?: string; omit?: string[] }) {
  need(ctx, "proof:register");
  const r = getReq(db, a.id);
  must(["PREPRESS_IN_PROGRESS", "INTERNAL_QA_REVIEW", "CUSTOMER_APPROVAL_PENDING"].includes(r.status), "Start prepress before registering a proof.");
  const dup = r.versions.find((v) => v.sha256 === a.file.sha256);
  if (dup) {
    log(db, ctx, "DUPLICATE_BLOCKED", r.id, `Identical bytes already registered as v${dup.n} (${a.file.sha256.slice(0, 12)}…)`);
    throw new Blocked(`These exact bytes are already registered as v${dup.n}. No new version was created.`);
  }
  must(a.summary.trim().length >= 5, "Describe what changed in this version.");
  const prev = liveVersion(r);
  const v: Version = {
    id: nid(db, "PV"), n: r.versions.length + 1, filename: a.file.name, size: a.file.size, mime: a.file.mime, sha256: a.file.sha256,
    source: a.source ?? "UPLOAD", prepflowJobId: a.prepflowJobId, createdBy: ctx.actor.id, createdByName: ctx.actor.name, createdAt: ctx.now,
    parent: prev?.id, summary: a.summary.trim(), status: "QA_PENDING", decisions: [], pins: [], omit: a.omit ?? [],
  };
  for (const old of r.versions) if (!old.supersededBy) old.supersededBy = v.id;
  r.versions.push(v); setStatus(r, "INTERNAL_QA_REVIEW", ctx);
  for (const w of r.work ?? []) if (!w.to) w.to = ctx.now; // sending the proof on ends the working session
  log(db, ctx, "PROOF_REGISTERED", r.id, `v${v.n} · ${v.filename} · sha256 ${v.sha256.slice(0, 16)}… · ${v.source}${prev ? ` · supersedes v${prev.n}` : ""}`);
  if (prev) log(db, ctx, "VERSION_SUPERSEDED", r.id, `v${prev.n} superseded by v${v.n} — old approval links no longer work`);
  mail(db, ctx, "Prepress lead / QA", `${r.id} v${v.n} is ready for QA`, r.id, `qa-${v.id}`);
  return v.id;
}

/** Prepress lead, sales or admin hands a waiting job to a named person. They still press Start to begin. */
/** The "For Approval" folder: a file dropped there is matched to an open order by order number or item code, and becomes the next proof version. */
export function dropForApproval(db: DB, ctx: Ctx, a: { file: FileMeta; summary?: string }) {
  must(ctx.actor.role === "PREPRESS", "Only prepress can drop files into For Approval.");
  const name = a.file.name.toUpperCase();
  const open = db.requests.filter((r) => ["PREPRESS_QUEUED", "PREPRESS_IN_PROGRESS", "CHANGES_REQUESTED", "CUSTOMER_REJECTED"].includes(r.status) && (name.includes(r.id) || (r.itemCode && name.includes(r.itemCode.toUpperCase()))));
  must(open.length > 0, `No open order matches “${a.file.name}”. Start the file name with the item code or the order number.`);
  must(open.length === 1, `“${a.file.name}” matches ${open.length} open orders. Put the order number in the file name.`);
  const r = open[0];
  if (r.status !== "PREPRESS_IN_PROGRESS") startPrepress(db, ctx, { id: r.id });
  const versionId = registerProof(db, ctx, { id: r.id, file: a.file, summary: a.summary?.trim() || `Picked up from the For Approval folder as ${a.file.name}`, source: "UPLOAD" });
  log(db, ctx, "FOLDER_PICKED", r.id, `${a.file.name} picked up from For Approval as v${r.versions.length}. It now waits for the prepress lead's check, then goes to the customer.`);
  return { orderId: r.id, versionId };
}

/** One delivery attempt of the approval flag to Lumen Press's system (simulated). */
function pushFlag(db: DB, r: Request, now: string) {
  const f = r.flag!; const svc = db.users.find((u) => u.id === SVC_ID)!; const sctx: Ctx = { actor: svc, now };
  f.attempts++; f.lastAttempt = now;
  if (db.printer?.online !== false) {
    f.status = "ACKED"; f.ackedAt = now; f.ref = `AJ-${(1000 + f.attempts + db.counters.id % 9000).toString(36).toUpperCase()}`; f.error = undefined;
    log(db, sctx, "APPROVAL_FLAG_ACKED", r.id, `Approved flag delivered to Lumen Press's system (ref ${f.ref}, attempt ${f.attempts}). A sales order can be raised.`);
  } else {
    f.status = "FAILED"; f.error = "Lumen Press's server did not answer (timeout). The flag stays queued.";
    log(db, sctx, "APPROVAL_FLAG_FAILED", r.id, `Approved flag not delivered (attempt ${f.attempts}): ${f.error}`);
  }
}
export function retryFlag(db: DB, ctx: Ctx, a: { id: string }) {
  must(can(ctx.actor, "integration:view") || can(ctx.actor, "request:triage"), `${ctx.actor.name} is not allowed to resend approvals.`);
  const r = getReq(db, a.id); must(r.flag && r.flag.status !== "ACKED", "That approval has already reached Lumen Press's system.");
  pushFlag(db, r, ctx.now);
  must((r.flag!.status as string) === "ACKED", "Lumen Press's server still did not answer. It stays queued; try again when the connection is back.");
}
export function setPrinterOnline(db: DB, ctx: Ctx, a: { online: boolean }) {
  must(can(ctx.actor, "integration:view") || can(ctx.actor, "request:triage"), `${ctx.actor.name} is not allowed to change this.`);
  db.printer = { online: a.online };
  log(db, ctx, "PRINTER_LINK_CHANGED", undefined, `Demo: Lumen Press's server marked ${a.online ? "reachable" : "unreachable"}`);
}
export function setProcesses(db: DB, ctx: Ctx, a: { id: string; processes: string[]; scanned?: boolean }) {
  must(can(ctx.actor, "proof:register") || can(ctx.actor, "request:triage") || can(ctx.actor, "qa:review"), `${ctx.actor.name} is not allowed to change the process list.`);
  const r = getReq(db, a.id); must(!approvedVersion(r), "The process list is locked once a proof is approved. It travels with the approval.");
  r.processes = a.processes; r.updatedAt = ctx.now;
  log(db, ctx, "PROCESSES_SET", r.id, `${a.scanned ? "Read from the proof footer: " : ""}${a.processes.join(", ") || "none"}`);
}
export const POST_STEPS = ["Final artwork ready", "Imposition and 1-bit plate file ready", "Epson proof printed"];
export function tickPost(db: DB, ctx: Ctx, a: { id: string; step: string; on: boolean }) {
  need(ctx, "proof:register"); const r = getReq(db, a.id);
  must(POST_STEPS.includes(a.step), "Unknown step."); must(approvedVersion(r), "These steps start once the customer has approved.");
  r.post ??= {};
  if (a.on) r.post[a.step] = { by: ctx.actor.id, byName: ctx.actor.name, at: ctx.now }; else delete r.post[a.step];
  r.updatedAt = ctx.now; log(db, ctx, "POST_STEP", r.id, `${ctx.actor.name} ${a.on ? "finished" : "reopened"}: ${a.step}`);
}
const FULFIL = ["IN_PRODUCTION", "DISPATCHED", "DELIVERED"] as const;
export function setFulfilment(db: DB, ctx: Ctx, a: { id: string; state: (typeof FULFIL)[number] }) {
  must(can(ctx.actor, "release:download") || can(ctx.actor, "admin:view"), `${ctx.actor.name} is not allowed to update production status.`);
  const r = getReq(db, a.id); must(r.status === "PRODUCTION_RELEASED", "Only released orders have a production status.");
  must(FULFIL.indexOf(a.state) >= FULFIL.indexOf(r.fulfil ?? "IN_PRODUCTION"), "Production status only moves forward.");
  r.fulfil = a.state; r.updatedAt = ctx.now;
  log(db, ctx, "FULFILMENT_SET", r.id, `${ctx.actor.name} marked the order ${a.state.toLowerCase().replace("_", " ")}`);
  mail(db, ctx, db.customers.find((c) => c.id === r.customerId)?.name ?? "Customer", `${r.title}: ${a.state === "DELIVERED" ? "delivered" : a.state === "DISPATCHED" ? "dispatched" : "now in production"}`, r.id, `ful-${r.id}-${a.state}`);
}
export function assignPrepress(db: DB, ctx: Ctx, a: { id: string; userId: string }) {
  must(can(ctx.actor, "request:triage") || can(ctx.actor, "qa:review"), `${ctx.actor.name} is not allowed to assign prepress work.`);
  const r = getReq(db, a.id); const u = db.users.find((x) => x.id === a.userId);
  must(u && u.role === "PREPRESS" && u.active !== false, "Choose someone from prepress.");
  must(["PREPRESS_QUEUED", "CHANGES_REQUESTED", "CUSTOMER_REJECTED"].includes(r.status), "This order is not waiting for prepress.");
  r.assigneeId = u.id; r.updatedAt = ctx.now;
  log(db, ctx, "PREPRESS_ASSIGNED", r.id, `${ctx.actor.name} assigned ${r.versions.length ? `revision v${r.versions.length + 1}` : "the job"} to ${u.name}`);
  mail(db, ctx, u.name, `${r.id} was assigned to you: ${r.title}`, r.id, `assign-${r.id}-${u.id}-${r.versions.length}`);
}

export function qaDecision(db: DB, ctx: Ctx, a: { id: string; versionId: string; pass: boolean; checks: Record<string, boolean>; note?: string }) {
  need(ctx, "qa:review");
  const r = getReq(db, a.id); const v = getVer(r, a.versionId);
  must(v.status === "QA_PENDING" && !v.supersededBy, "This version is not waiting for QA.");
  if (v.createdBy === ctx.actor.id) throw new Blocked("QA must be done by someone other than the person who made the proof.");
  if (a.pass) must(QA_CHECKS.every((c) => a.checks[c]), "Tick every checklist item before passing QA.");
  else must((a.note ?? "").trim().length >= 10, "Say what failed so prepress can fix it (at least 10 characters).");
  v.qa = { by: ctx.actor.id, byName: ctx.actor.name, at: ctx.now, checks: a.checks, note: a.note?.trim() };
  if (a.pass) {
    v.status = "AWAITING_CUSTOMER"; setStatus(r, "CUSTOMER_APPROVAL_PENDING", ctx);
    v.link = { token: sha256(`${v.id}|${ctx.now}|${db.counters.id}`).slice(0, 24), expiresAt: new Date(new Date(ctx.now).getTime() + 14 * 86400_000).toISOString() };
    log(db, ctx, "QA_PASSED", r.id, `v${v.n} cleared for customer review`);
    log(db, ctx, "APPROVAL_REQUESTED", r.id, `v${v.n} sent to ${customerOf(db, r)} (link bound to ${v.sha256.slice(0, 12)}…)`);
    const link = `/review/${v.link.token}`; const cu = db.customers.find((c) => c.id === r.customerId)!;
    mail(db, ctx, customerOf(db, r), `Please review ${r.title} — proof v${v.n}`, r.id, `appr-${v.id}`, link, undefined, "EMAIL");
    if (cu.notify?.whatsapp) for (const u of holders(cu, v, db.users)) mail(db, ctx, `${u.name} · WhatsApp +91 ${u.mobile}`, `Proof ready: ${r.title} v${v.n}. Review link attached.`, r.id, `wa-${v.id}-${u.id}`, link, undefined, "WHATSAPP");
    if (cu.notify?.group) mail(db, ctx, `WhatsApp group “${cu.notify.group}”`, `Posted the review link for ${r.title} v${v.n} to the group (through the bridge laptop).`, r.id, `grp-${v.id}`, link, undefined, "GROUP");
  } else {
    v.status = "QA_FAILED"; setStatus(r, "PREPRESS_IN_PROGRESS", ctx);
    log(db, ctx, "QA_FAILED", r.id, `v${v.n}: ${a.note!.trim()}`);
    mail(db, ctx, "Prepress", `${r.id} v${v.n} failed QA`, r.id, `qafail-${v.id}`);
  }
}

// ───────────────────────────── customer decision ─────────────────────────────
export const activeDelegation = (db: DB, u: User, now: string) =>
  db.delegations.find((d) => d.toId === u.id && !d.revokedAt && d.until > now && db.users.find((x) => x.id === d.fromId)?.active !== false);
export const normMobile = (s: string) => {
  const d = s.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(d) ? d : null;
};

export function decide(db: DB, ctx: Ctx, a: { id: string; versionId: string; decision: DecisionKind; comment: string; reasons?: string[] }) {
  need(ctx, "proof:decide");
  const r = getReq(db, a.id); const v = getVer(r, a.versionId);
  if (ctx.actor.customerId !== r.customerId) {
    log(db, ctx, "ACCESS_DENIED", r.id, `${ctx.actor.name} attempted a decision on another customer's proof`);
    throw new Blocked("You do not have access to this proof.");
  }
  must(ctx.actor.active !== false, "This account is switched off. Ask your sales contact.");
  const deleg = ctx.actor.canApprove ? undefined : activeDelegation(db, ctx.actor, ctx.now);
  must(ctx.actor.canApprove || deleg, "You are a reviewer on this account. You can pin comments, but only an approver can decide. Ask an approver to delegate to you.");
  if (v.supersededBy) {
    const by = r.versions.find((x) => x.id === v.supersededBy)!;
    log(db, ctx, "STALE_DECISION_BLOCKED", r.id, `${a.decision} attempted on superseded v${v.n} (current is v${by.n})`);
    throw new Blocked(`v${v.n} was superseded by v${by.n}. Review the latest proof instead.`);
  }
  if (previewApprovable(db, v)) skipQa(db, ctx, r, v, { id: v.preview!.by, name: v.preview!.byName }, " (they shared the draft, the customer decided on it)");
  if (v.status !== "AWAITING_CUSTOMER") {
    log(db, ctx, "STALE_DECISION_BLOCKED", r.id, `${a.decision} attempted on v${v.n} in state ${v.status}`);
    throw new Blocked(`v${v.n} is no longer open for a decision (${v.status.toLowerCase().replace(/_/g, " ")}). A decision cannot be reversed — ask for a new revision.`);
  }
  if (a.decision !== "APPROVED") { must((a.reasons ?? []).length > 0, "Choose at least one reason, for example Colour or Layout."); must(a.comment.trim().length >= 10, "Tell us what to change (at least 10 characters)."); }
  const approverId = deleg?.fromId ?? ctx.actor.id;
  if (a.decision === "APPROVED" && v.decisions.some((d) => d.decision === "APPROVED" && (d.onBehalfOfId ?? d.by) === approverId))
    throw new Blocked(`${deleg ? deleg.fromName : "You"} already approved v${v.n}. Another approver still needs to sign off.`);
  const cust = db.customers.find((c) => c.id === r.customerId)!;
  let hat = "";
  if (chainOf(cust).length) { // named chain: only chain members decide, and in sequence only the one whose turn it is
    const steps = chainState(cust, v, db.users); const mine = steps.find((s) => s.userId === approverId); const turn = steps.find((s) => s.state === "turn");
    if (!mine) {
      log(db, ctx, "CHAIN_ORDER_BLOCKED", r.id, `${ctx.actor.name} is not on ${cust.name}'s approval chain; ${a.decision} on v${v.n} refused`);
      throw new Blocked(`${cust.name} approves through a named chain (${steps.map((s) => s.label).join(", ")}) and you are not on it. Ask your sales contact.`);
    }
    if (mine.state === "waiting") {
      log(db, ctx, "CHAIN_ORDER_BLOCKED", r.id, `${mine.label} (${ctx.actor.name}) tried to decide v${v.n} before ${turn?.label}`);
      throw new Blocked(`${turn?.label} (${turn?.name}) goes first. Approvals here run in order: ${steps.map((s) => s.label).join(" → ")}.`);
    }
    hat = mine.label;
  }
  v.decisions.push({
    id: nid(db, "D"), by: ctx.actor.id, byName: ctx.actor.name, role: ctx.actor.role, decision: a.decision, comment: a.comment.trim(), at: ctx.now, hash: v.sha256,
    method: `Mobile number …${ctx.actor.mobile?.slice(-4) ?? "n/a"}, no OTP`, termsVersion: "TERMS-2026.1",
    onBehalfOf: deleg?.fromName, onBehalfOfId: deleg?.fromId, delegationId: deleg?.id, reasons: a.decision === "APPROVED" ? undefined : a.reasons,
  });
  const who = `${ctx.actor.name}${deleg ? ` for ${deleg.fromName} (${deleg.id})` : ""}${hat ? ` as ${hat}` : ""}`;
  if (a.decision !== "APPROVED") // everyone else who signs off for this company sees why, in the same words
    for (const u of db.users.filter((x) => x.customerId === r.customerId && x.canApprove && x.active !== false && x.id !== approverId))
      mail(db, ctx, u.name, `${r.id} v${v.n}: ${hat || ctx.actor.name} ${a.decision === "REJECTED" ? "rejected" : "asked for changes"}. “${a.comment.trim().slice(0, 80)}”`, r.id, `rej-${v.id}-${u.id}`);
  if (a.decision === "APPROVED") {
    const have = new Set(v.decisions.filter((d) => d.decision === "APPROVED").map((d) => d.onBehalfOfId ?? d.by)).size;
    if (have < cust.approvalsRequired) {
      log(db, ctx, "PROOF_APPROVAL_PARTIAL", r.id, `v${v.n} (${v.sha256.slice(0, 16)}…) approved by ${who}: ${have} of ${cust.approvalsRequired} approvals`);
      mail(db, ctx, cust.name, `${r.id} v${v.n}: ${have} of ${cust.approvalsRequired} approvals in`, r.id, `part-${v.id}-${have}`);
      return;
    }
  }
  v.status = a.decision;
  if (a.decision === "APPROVED") { // every approver gets the approved PDF in their inbox, so nobody can later say it said something else
    mail(db, ctx, cust.name, `${r.id} approved: ${v.filename} attached (SHA-256 ${v.sha256.slice(0, 12)}…)`, r.id, `approved-${v.id}`, undefined, { name: v.filename, size: v.size, sha256: v.sha256 });
    r.flag = { status: "PENDING", attempts: 0 }; pushFlag(db, r, ctx.now);
  }
  setStatus(r, a.decision === "APPROVED" ? "PRODUCTION_PREPARATION" : a.decision === "REJECTED" ? "CUSTOMER_REJECTED" : "CHANGES_REQUESTED", ctx);
  log(db, ctx, `PROOF_${a.decision}`, r.id, `v${v.n} (${v.sha256.slice(0, 16)}…) ${a.decision.toLowerCase().replace("_", " ")} by ${who}${a.decision !== "APPROVED" && a.reasons?.length ? ` [${a.reasons.join(", ")}]` : ""}${a.comment.trim() ? ` — “${a.comment.trim()}”` : ""}`);
  mail(db, ctx, "Prepress & Sales", `${r.id} v${v.n}: customer ${a.decision.toLowerCase().replace("_", " ")}`, r.id, `dec-${v.id}`);
}

export function addPin(db: DB, ctx: Ctx, a: { id: string; versionId: string; x: number; y: number; w?: number; h?: number; text: string }) {
  const r = getReq(db, a.id); const v = getVer(r, a.versionId);
  must(a.text.trim().length >= 2, "Write a comment.");
  must(a.w == null || (a.w >= 1 && a.w <= 100 && (a.h ?? 0) >= 1 && (a.h ?? 0) <= 100), "Draw a larger box.");
  v.pins.push({ id: nid(db, "P"), x: a.x, y: a.y, w: a.w, h: a.h, text: a.text.trim(), by: ctx.actor.id, byName: ctx.actor.name, at: ctx.now, internal: ctx.actor.role !== "CUSTOMER" });
  log(db, ctx, "ANNOTATION_ADDED", r.id, `v${v.n}: ${a.text.trim()}`);
}
export function addComment(db: DB, ctx: Ctx, a: { id: string; text: string; internal: boolean }) {
  const r = getReq(db, a.id);
  must(a.text.trim().length >= 2, "Write a message.");
  r.comments.push({ id: nid(db, "C"), by: ctx.actor.id, byName: ctx.actor.name, role: ctx.actor.role, text: a.text.trim(), internal: a.internal && ctx.actor.role !== "CUSTOMER", at: ctx.now });
  log(db, ctx, a.internal ? "INTERNAL_NOTE" : "COMMENT_ADDED", r.id, a.text.trim());
}

/** Scenario: someone tries to swap bytes under an existing version. Always refused. */
export function attemptReplace(db: DB, ctx: Ctx, a: { id: string; versionId: string; file: FileMeta }) {
  need(ctx, "proof:register");
  const r = getReq(db, a.id); const v = getVer(r, a.versionId);
  const same = v.sha256 === a.file.sha256;
  log(db, ctx, "TAMPER_BLOCKED", r.id, `Replace v${v.n} (${v.sha256.slice(0, 12)}…) with ${a.file.name} (${a.file.sha256.slice(0, 12)}…) refused`);
  throw new Blocked(same ? `That file is byte-identical to v${v.n}; there is nothing to replace.` : `v${v.n} is locked. Different bytes can never replace it — register them as v${r.versions.length + 1} instead, which restarts QA and customer approval.`);
}

// ───────────────────────────── production ─────────────────────────────
export function registerArtifact(db: DB, ctx: Ctx, a: { id: string; file: FileMeta; transform: string; prepflowJobId?: string; checks: Record<string, boolean> }) {
  need(ctx, "artifact:register");
  const r = getReq(db, a.id);
  must(["PRODUCTION_PREPARATION", "PRODUCTION_RELEASE_REVIEW"].includes(r.status), "Production files can only be added after customer approval.");
  const av = approvedVersion(r);
  must(av, "There is no current approved proof to link to.");
  must(a.transform.trim().length >= 3, "Name the workflow that produced this file.");
  must(PROD_CHECKS.every((c) => a.checks[c]), "Confirm every technical check before registering.");
  must(!r.artifacts.some((x) => x.sha256 === a.file.sha256), "This exact file is already registered.");
  const art: Artifact = { id: nid(db, "PA"), filename: a.file.name, size: a.file.size, sha256: a.file.sha256, transform: a.transform.trim(), prepflowJobId: a.prepflowJobId, derivedFromProof: av.id, proofHash: av.sha256, checks: a.checks, registeredBy: ctx.actor.id, at: ctx.now };
  r.artifacts.push(art); setStatus(r, "PRODUCTION_RELEASE_REVIEW", ctx);
  log(db, ctx, "ARTIFACT_REGISTERED", r.id, `${art.filename} (${art.sha256.slice(0, 16)}…) derived from proof v${av.n} (${av.sha256.slice(0, 12)}…) via ${art.transform}`);
  mail(db, ctx, "Production release authority", `${r.id} is ready for release review`, r.id, `rel-${art.id}`);
}

export function authorizeRelease(db: DB, ctx: Ctx, a: { id: string; validFor: string }) {
  need(ctx, "release:authorize");
  const r = getReq(db, a.id);
  must(r.status === "PRODUCTION_RELEASE_REVIEW", "Nothing is waiting for release on this order.");
  const av = approvedVersion(r);
  const arts = r.artifacts.filter((x) => av && x.derivedFromProof === av.id && x.proofHash === av.sha256 && PROD_CHECKS.every((c) => x.checks[c]));
  if (!av || !arts.length) {
    log(db, ctx, "RELEASE_BLOCKED", r.id, "No production file with verified provenance to the approved proof");
    throw new Blocked("Release blocked: no production file is linked to the current approved proof with all checks passed.");
  }
  must(a.validFor.trim().length >= 2, "Say which job, press or order this release is valid for.");
  const files = arts.map((x) => ({ id: x.id, filename: x.filename, sha256: x.sha256 }));
  const manifest = { order: r.id, itemCode: r.itemCode, proofVersion: av.n, proofSha256: av.sha256, files, authorizedBy: ctx.actor.id, at: ctx.now, validFor: a.validFor.trim() };
  const rel = {
    id: nid(db, "REL"), versionId: av.id, versionN: av.n, proofHash: av.sha256, artifacts: files, manifestHash: sha256(JSON.stringify(manifest)),
    authorizedBy: ctx.actor.id, authorizedByName: ctx.actor.name, at: ctx.now, validFor: a.validFor.trim(), status: "RELEASED" as const, downloads: [],
  };
  r.releases.push(rel); r.fulfil = "IN_PRODUCTION"; setStatus(r, "PRODUCTION_RELEASED", ctx);
  log(db, ctx, "RELEASE_AUTHORIZED", r.id, `${rel.id}: ${files.length} file(s) from proof v${av.n} · manifest ${rel.manifestHash.slice(0, 16)}… · valid for ${rel.validFor}`);
  mail(db, ctx, "Production", `${r.id} released to production`, r.id, `rel-ok-${rel.id}`);
  return rel.id;
}

export function recordDownload(db: DB, ctx: Ctx, a: { id: string; releaseId: string; artifactId: string; purpose: string }) {
  need(ctx, "release:download");
  const r = getReq(db, a.id); const rel = r.releases.find((x) => x.id === a.releaseId);
  must(rel, "Release not found.");
  if (rel.status !== "RELEASED") {
    log(db, ctx, "DOWNLOAD_BLOCKED", r.id, `${rel.id} is revoked`);
    throw new Blocked("This release was withdrawn. Ask the release authority for the current one.");
  }
  const f = rel.artifacts.find((x) => x.id === a.artifactId); must(f, "File is not part of this release.");
  rel.downloads.push({ id: nid(db, "DL"), artifactId: f.id, filename: f.filename, by: ctx.actor.id, byName: ctx.actor.name, at: ctx.now, sha256: f.sha256, purpose: a.purpose });
  log(db, ctx, "RELEASE_DOWNLOADED", r.id, `${f.filename} (${f.sha256.slice(0, 16)}…) — ${a.purpose}`);
  return f;
}

export function withdrawRelease(db: DB, ctx: Ctx, a: { id: string; releaseId: string; reason: string; artworkChanges: boolean }) {
  need(ctx, "release:authorize");
  const r = getReq(db, a.id); const rel = r.releases.find((x) => x.id === a.releaseId);
  must(rel && rel.status === "RELEASED", "Only an active release can be withdrawn.");
  must(a.reason.trim().length >= 10, "Give a reason (at least 10 characters).");
  rel.status = "REVOKED"; rel.revokedReason = a.reason.trim(); rel.revokedAt = ctx.now;
  setStatus(r, a.artworkChanges ? "PREPRESS_QUEUED" : "PRODUCTION_PREPARATION", ctx);
  log(db, ctx, "RELEASE_WITHDRAWN", r.id, `${rel.id} withdrawn — ${a.reason.trim()} · ${a.artworkChanges ? "artwork must change: new proof + approval required" : "production file to be re-made from the same approved proof"}`);
  mail(db, ctx, "Production & Prepress", `${r.id}: release ${rel.id} withdrawn — stop using it`, r.id, `wd-${rel.id}`);
}

// ───────────────────────────── control ─────────────────────────────
export function hold(db: DB, ctx: Ctx, a: { id: string; reason: string }) {
  need(ctx, "request:triage");
  const r = getReq(db, a.id);
  must(!["ON_HOLD", "CANCELLED", "PRODUCTION_RELEASED"].includes(r.status), "This order cannot be put on hold now.");
  must(a.reason.trim().length >= 5, "Give a reason.");
  r.holdFrom = r.status; setStatus(r, "ON_HOLD", ctx); log(db, ctx, "ON_HOLD", r.id, a.reason.trim());
}
export function resume(db: DB, ctx: Ctx, a: { id: string }) {
  need(ctx, "request:triage");
  const r = getReq(db, a.id); must(r.status === "ON_HOLD" && r.holdFrom, "Order is not on hold.");
  setStatus(r, r.holdFrom, ctx); r.holdFrom = undefined; log(db, ctx, "RESUMED", r.id, "Hold lifted");
}
export function cancel(db: DB, ctx: Ctx, a: { id: string; reason: string }) {
  need(ctx, "request:triage");
  const r = getReq(db, a.id);
  must(!["CANCELLED", "PRODUCTION_RELEASED"].includes(r.status), "Withdraw the release before cancelling.");
  must(a.reason.trim().length >= 5, "Give a reason.");
  setStatus(r, "CANCELLED", ctx); log(db, ctx, "CANCELLED", r.id, a.reason.trim());
}

// ───────────────────────────── integrations (mock adapters) ─────────────────────────────
const SVC_ID = "svc-prepflow";
export function prepflowIngest(db: DB, ctx: Ctx, e: Omit<IntegrationEvent, "id" | "status" | "requestId" | "note" | "at">, opts: { incomplete?: boolean } = {}) {
  need(ctx, "integration:view");
  const base = { ...e, id: nid(db, "IE"), at: ctx.now };
  const svc = db.users.find((u) => u.id === SVC_ID)!;
  const sctx: Ctx = { actor: svc, now: ctx.now };
  if (db.events.some((x) => x.externalEventId === e.externalEventId && x.status !== "DUPLICATE")) {
    db.events.unshift({ ...base, status: "DUPLICATE", note: "Same external event id already processed — ignored, no second version created." });
    log(db, sctx, "PREPFLOW_EVENT_DUPLICATE", undefined, `${e.externalEventId} replayed; ignored (idempotent)`);
    return;
  }
  if (opts.incomplete) {
    db.events.unshift({ ...base, status: "INCOMPLETE", note: "File still being written by PrepFlow. Waiting for the file-ready signal." });
    log(db, sctx, "PREPFLOW_EVENT_INCOMPLETE", undefined, `${e.filename} not settled; import deferred`);
    return;
  }
  const wantStatus: Status = e.fileType === "CUSTOMER_PROOF_PDF" ? "PREPRESS_IN_PROGRESS" : "PRODUCTION_PREPARATION";
  const cands = db.requests.filter((r) => r.itemCode === e.erpItemCode && (r.status === wantStatus || (wantStatus === "PRODUCTION_PREPARATION" && r.status === "PRODUCTION_RELEASE_REVIEW")));
  if (cands.length !== 1) {
    const note = cands.length ? `Ambiguous: ${cands.length} open orders use ${e.erpItemCode}.` : `No open order is waiting on ${e.erpItemCode}. Held for a human to match.`;
    db.events.unshift({ ...base, status: "QUARANTINED", note });
    log(db, sctx, "PREPFLOW_EVENT_QUARANTINED", undefined, `${e.filename}: ${note}`);
    return;
  }
  const row: IntegrationEvent = { ...base, status: "ASSOCIATED", requestId: cands[0].id, note: `Matched on item code ${e.erpItemCode}.` };
  db.events.unshift(row);
  try { applyEvent(db, sctx, cands[0], e); } catch (err) {
    row.status = "QUARANTINED"; row.requestId = undefined; row.note = (err as Error).message;
    log(db, sctx, "PREPFLOW_EVENT_QUARANTINED", undefined, `${e.filename}: ${row.note}`);
  }
}
function applyEvent(db: DB, sctx: Ctx, r: Request, e: Pick<IntegrationEvent, "fileType" | "filename" | "size" | "sha256" | "externalJobId" | "revisionHint">) {
  const file = { name: e.filename, size: e.size, mime: "application/pdf", sha256: e.sha256 };
  if (e.fileType === "CUSTOMER_PROOF_PDF") registerProof(db, sctx, { id: r.id, file, summary: `Imported from PrepFlow (${e.revisionHint}); awaiting QA`, source: "PREPFLOW", prepflowJobId: e.externalJobId });
  else registerArtifact(db, sctx, { id: r.id, file, transform: `PrepFlow ${e.externalJobId}`, prepflowJobId: e.externalJobId, checks: Object.fromEntries(PROD_CHECKS.map((c) => [c, true])) });
}
export function resolveEvent(db: DB, ctx: Ctx, a: { eventId: string; requestId: string }) {
  need(ctx, "proof:register");
  const ev = db.events.find((x) => x.id === a.eventId); must(ev && ev.status === "QUARANTINED", "Event is not waiting for a match.");
  const r = getReq(db, a.requestId);
  const svc = db.users.find((u) => u.id === SVC_ID)!;
  applyEvent(db, { actor: svc, now: ctx.now }, r, ev);
  ev.status = "RESOLVED"; ev.requestId = r.id; ev.note = `Matched by ${ctx.actor.name}.`;
  log(db, ctx, "PREPFLOW_EVENT_RESOLVED", r.id, `${ev.filename} attached by ${ctx.actor.name}`);
}
export function settleEvent(db: DB, ctx: Ctx, a: { eventId: string }) {
  need(ctx, "integration:view");
  const ev = db.events.find((x) => x.id === a.eventId); must(ev && ev.status === "INCOMPLETE", "Event is not waiting for the file.");
  db.events = db.events.filter((x) => x.id !== ev.id);
  prepflowIngest(db, ctx, ev);
}
export function erpSync(db: DB, ctx: Ctx) {
  need(ctx, "integration:view");
  db.erp = { lastSync: ctx.now, status: "OK" };
  log(db, ctx, "SAP_SYNC", undefined, `Item list refreshed (mock): ${db.items.length} items`);
}
export function tamperDemo(db: DB, ctx: Ctx, a: { seq: number }) {
  need(ctx, "admin:view");
  const e = db.audit.find((x) => x.seq === a.seq); must(e, "No such event.");
  e.detail = e.detail + " (edited)"; // simulates someone editing the store behind the app's back
}

export function logDenied(db: DB, ctx: Ctx, a: { id: string }) {
  log(db, ctx, "ACCESS_DENIED", undefined, `${ctx.actor.name} tried to open ${a.id} without access`);
}

// ───────────────────────────── contacts, delegation, approval policy ─────────────────────────────
export function addContact(db: DB, ctx: Ctx, a: { customerId: string; name: string; mobile: string; email?: string; canApprove: boolean }) {
  need(ctx, "contacts:manage");
  if (ctx.actor.role === "SALES") must(ctx.actor.customerIds?.includes(a.customerId), "That customer is not assigned to you.");
  const c = db.customers.find((x) => x.id === a.customerId); must(c, "Customer not found.");
  must(a.name.trim().length >= 2, "Enter the contact's name.");
  const m = normMobile(a.mobile); must(m, "Enter a 10-digit Indian mobile number that starts with 6, 7, 8 or 9.");
  const dup = db.users.find((u) => u.mobile === m); must(!dup, `That number is already registered to ${dup?.name}.`);
  const u: User = { id: nid(db, "U"), name: a.name.trim(), role: "CUSTOMER", title: `${a.canApprove ? "Approver" : "Reviewer"} · ${c.name}`, customerId: c.id, hue: (a.name.length * 47) % 360, mobile: m, email: a.email?.trim() || undefined, canApprove: a.canApprove, active: true };
  db.users.push(u);
  log(db, ctx, "CONTACT_ADDED", undefined, `${u.name} (…${m.slice(-4)}) added to ${c.name} as ${a.canApprove ? "approver" : "reviewer"}`);
  return u.id;
}
const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24);
/** A company that is not on the list yet: created from the Customer dropdown, optionally with its first approver so they can sign in. */
export function addCustomer(db: DB, ctx: Ctx, a: { name: string; domain?: string; contact?: { name: string; mobile: string; email?: string } }) {
  need(ctx, "contacts:manage");
  const name = a.name.trim().replace(/\s+/g, " "); must(name.length >= 2 && name.length <= 60, "Enter the company name (2 to 60 characters).");
  must(!db.customers.some((c) => c.name.toLowerCase() === name.toLowerCase()), `${name} is already a customer.`);
  const domain = a.domain?.trim().toLowerCase().replace(/^@/, "") ?? ""; must(!domain || /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain), "The email domain should look like company.com.");
  let id = `c-${slug(name) || "customer"}`; for (let n = 2; db.customers.some((c) => c.id === id); n++) id = `c-${slug(name) || "customer"}-${n}`;
  const top = Math.max(10000, ...db.customers.map((c) => +c.erpCode.replace(/\D/g, "") || 0));
  db.customers.push({ id, name, erpCode: `C${top + 1}`, approvalsRequired: 1, domain });
  if (ctx.actor.role === "SALES") (ctx.actor.customerIds ??= []).push(id); // a salesperson who adds a company looks after it
  log(db, ctx, "CUSTOMER_ADDED", undefined, `${name} added as a customer`);
  if (a.contact && (a.contact.name.trim() || a.contact.mobile.trim())) addContact(db, ctx, { customerId: id, name: a.contact.name, mobile: a.contact.mobile, email: a.contact.email, canApprove: true });
  return id;
}
/** An item the customer sells that is not in the item list yet: created from the Item code dropdown. */
export function addItem(db: DB, ctx: Ctx, a: { customerId: string; code: string; description: string }) {
  must(ctx.actor.role !== "CUSTOMER" && (can(ctx.actor, "item:map") || can(ctx.actor, "request:create")), `${ctx.actor.name} is not allowed to add item codes.`);
  const c = db.customers.find((x) => x.id === a.customerId); must(c, "Choose a customer first.");
  if (ctx.actor.role === "SALES") must(ctx.actor.customerIds?.includes(c.id), "That customer is not assigned to you.");
  const code = a.code.trim().toUpperCase(); must(/^[A-Z0-9][A-Z0-9._-]{2,23}$/.test(code), "Use 3 to 24 letters, numbers, dots or dashes for the item code, for example KST-CAN-330B.");
  const dup = db.items.find((i) => i.code === code); must(!dup, `${code} already exists (${dup?.description}).`);
  must(a.description.trim().length >= 3, "Describe the item, for example “Berry Blast can sleeve 330ml”.");
  db.items.push({ code, description: a.description.trim(), customerId: c.id });
  log(db, ctx, "ITEM_ADDED", undefined, `${code} (${a.description.trim()}) added for ${c.name}`);
  return code;
}
const LIST_FIXED: Record<ListKey, number> = { material: 60, process: 40, steps: 40, purpose: 40, escalate: 40, stepName: 24, owner: 40 };
/** A choice that is not in an open list (material, process, step…): created from the dropdown and kept for next time. */
export function addListOption(db: DB, ctx: Ctx, a: { list: ListKey; value: string; builtin: string[] }) {
  must(ctx.actor.role !== "CUSTOMER" && ctx.actor.role !== "SERVICE", `${ctx.actor.name} is not allowed to change shared lists.`);
  must(a.list in LIST_FIXED, "Unknown list."); const v = a.value.trim().replace(/\s+/g, " ");
  must(v.length >= 2 && v.length <= LIST_FIXED[a.list], `Use 2 to ${LIST_FIXED[a.list]} characters.`);
  const have = [...a.builtin, ...(db.lists?.[a.list] ?? [])]; const dup = have.find((x) => x.toLowerCase() === v.toLowerCase()); must(!dup, `“${dup}” is already in the list.`);
  ((db.lists ??= {})[a.list] ??= []).push(v);
  log(db, ctx, "OPTION_ADDED", undefined, `“${v}” added to the ${a.list} list`);
  return v;
}
export function setContact(db: DB, ctx: Ctx, a: { userId: string; canApprove?: boolean; active?: boolean }) {
  need(ctx, "contacts:manage");
  const u = db.users.find((x) => x.id === a.userId && x.role === "CUSTOMER"); must(u, "Contact not found.");
  if (ctx.actor.role === "SALES") must(ctx.actor.customerIds?.includes(u.customerId!), "That customer is not assigned to you.");
  const after = { canApprove: a.canApprove ?? u.canApprove, active: a.active ?? u.active };
  const left = db.users.filter((x) => x.customerId === u.customerId && x.id !== u.id && x.canApprove && x.active !== false).length + (after.canApprove && after.active !== false ? 1 : 0);
  must(left >= 1, "Every company needs at least one active approver. Add another approver first.");
  u.canApprove = after.canApprove; u.active = after.active;
  if (u.active === false) for (const d of db.delegations) if (!d.revokedAt && (d.fromId === u.id || d.toId === u.id)) d.revokedAt = ctx.now;
  log(db, ctx, "CONTACT_CHANGED", undefined, `${u.name}: ${u.active === false ? "switched off" : u.canApprove ? "approver" : "reviewer"}`);
}
export function setShowEffort(db: DB, ctx: Ctx, a: { customerId: string; on: boolean }) {
  need(ctx, "contacts:manage");
  const c = db.customers.find((x) => x.id === a.customerId); must(c, "Customer not found.");
  if (ctx.actor.role === "SALES") must(ctx.actor.customerIds?.includes(c.id), "That customer is not assigned to you.");
  c.showEffort = a.on;
  log(db, ctx, "EFFORT_VISIBILITY_CHANGED", undefined, `${c.name}: ${a.on ? "can now see" : "can no longer see"} the hours invested in their artwork`);
}
export function setChannels(db: DB, ctx: Ctx, a: { customerId: string; whatsapp: boolean; group?: string }) {
  need(ctx, "contacts:manage");
  const c = db.customers.find((x) => x.id === a.customerId); must(c, "Customer not found.");
  if (ctx.actor.role === "SALES") must(ctx.actor.customerIds?.includes(c.id), "That customer is not assigned to you.");
  const g = a.group?.trim() || undefined; must(!a.group || a.group.trim().length >= 3, "Give the WhatsApp group a name of at least 3 characters.");
  c.notify = { whatsapp: a.whatsapp, group: g };
  log(db, ctx, "CHANNELS_CHANGED", undefined, `${c.name}: email${a.whatsapp ? " + WhatsApp" : ""}${g ? ` + group “${g}”` : ""}`);
}
/** Sales nudges whoever holds a proof. WhatsApp returns the message so the browser can open a real chat. */
export function chase(db: DB, ctx: Ctx, a: { id: string; channel: "EMAIL" | "WHATSAPP" }) {
  must(can(ctx.actor, "request:triage"), `${ctx.actor.name} is not allowed to send follow-ups.`);
  const r = getReq(db, a.id); const v = liveVersion(r); const cu = db.customers.find((c) => c.id === r.customerId)!;
  must(r.status === "CUSTOMER_APPROVAL_PENDING" && v?.status === "AWAITING_CUSTOMER" && v.link, "This proof is not waiting on the customer.");
  const who = holders(cu, v, db.users); must(who.length, "Nobody is holding this proof.");
  if (a.channel === "WHATSAPP") must(who.some((u) => u.mobile), "None of them has a mobile number on file.");
  const stamp = ctx.now.slice(0, 16); const out: { name: string; mobile: string; text: string; link: string }[] = [];
  for (const u of who) {
    const text = `Hello ${u.name.split(" ")[0]}, the proof for ${r.title} (v${v.n}) is waiting for your decision. It takes a minute: ${"{link}"}`;
    mail(db, ctx, a.channel === "WHATSAPP" ? `${u.name} · WhatsApp +91 ${u.mobile}` : u.name, `Reminder from ${ctx.actor.name}: ${r.title} v${v.n} is waiting for you`, r.id, `chase-${a.channel}-${v.id}-${u.id}-${stamp}`, `/review/${v.link!.token}`, undefined, a.channel);
    if (a.channel === "WHATSAPP" && u.mobile) out.push({ name: u.name, mobile: u.mobile, text, link: `/review/${v.link!.token}` });
  }
  log(db, ctx, "CHASE_SENT", r.id, `${ctx.actor.name} nudged ${who.map((u) => u.name).join(", ")} by ${a.channel === "EMAIL" ? "email" : "WhatsApp"} about v${v.n}`);
  return out;
}
/** A draft the owner or an admin shared with the customer can be decided by the customer: internal QA is waived, and the audit trail says so. */
export function previewApprovable(db: DB, v: Version) {
  if (!v.preview || v.supersededBy || v.status !== "QA_PENDING") return false;
  const by = db.users.find((u) => u.id === v.preview!.by)?.role; return by === "OWNER" || by === "ADMIN";
}
function skipQa(db: DB, ctx: Ctx, r: Request, v: Version, who: { id: string; name: string }, how: string) {
  v.qaSkipped = { at: ctx.now, by: who.id, byName: who.name }; v.status = "AWAITING_CUSTOMER"; setStatus(r, "CUSTOMER_APPROVAL_PENDING", ctx);
  v.link = { token: sha256(`${v.id}|${ctx.now}|${db.counters.id}`).slice(0, 24), expiresAt: new Date(new Date(ctx.now).getTime() + 14 * 86400_000).toISOString() };
  log(db, ctx, "QA_SKIPPED", r.id, `${who.name} sent v${v.n} to the customer before internal QA${how}`);
  log(db, ctx, "APPROVAL_REQUESTED", r.id, `v${v.n} sent to ${customerOf(db, r)} (link bound to ${v.sha256.slice(0, 12)}…)`);
}
/** Staff share a proof with named customer contacts. Before QA passes it is a preview: they can look and comment, but cannot decide. */
export function shareProof(db: DB, ctx: Ctx, a: { id: string; vid: string; toIds: string[]; channel: "EMAIL" | "WHATSAPP"; note?: string; askApproval?: boolean }) {
  must(can(ctx.actor, "request:triage"), `${ctx.actor.name} is not allowed to share proofs.`);
  const r = getReq(db, a.id); if (ctx.actor.role === "SALES") must(ctx.actor.customerIds?.includes(r.customerId), "That customer is not assigned to you.");
  const v = r.versions.find((x) => x.id === a.vid); must(v, "Proof not found.");
  must(!v.supersededBy, "That version was replaced. Share the current one.");
  must(["QA_PENDING", "AWAITING_CUSTOMER", "APPROVED"].includes(v.status), "Only a version that is in QA, with the customer, or approved can be shared.");
  const to = db.users.filter((u) => a.toIds.includes(u.id) && u.customerId === r.customerId && u.active !== false); must(to.length && to.length === new Set(a.toIds).size, "Choose at least one active contact from this customer.");
  if (a.channel === "WHATSAPP") must(to.every((u) => u.mobile), "Everyone chosen needs a mobile number on file for WhatsApp.");
  let asked = false;
  if (a.askApproval && v.status === "QA_PENDING") { // management override: the customer is asked now, and the audit trail says QA was skipped and by whom
    must(ctx.actor.role === "OWNER" || ctx.actor.role === "ADMIN", "Only the owner or an admin can ask the customer to approve before QA has passed.");
    skipQa(db, ctx, r, v, ctx.actor, ""); asked = true;
  }
  const note = a.note?.trim().slice(0, 300) || ""; const link = v.link ? `/review/${v.link.token}` : `/orders/${r.id}/proof/${v.id}`;
  if (!v.link && !v.preview) v.preview = { at: ctx.now, by: ctx.actor.id, byName: ctx.actor.name };
  const stamp = ctx.now.slice(0, 16); const out: { name: string; mobile: string; text: string; link: string }[] = [];
  for (const u of to) {
    const text = `Hello ${u.name.split(" ")[0]}, ${ctx.actor.name} from Lumen Press shared the ${v.link ? "proof" : "draft proof"} for ${r.title} (v${v.n}) with you.${asked ? " Please review and approve it." : ""}${note ? ` ${note}` : ""} ${"{link}"}`;
    mail(db, ctx, a.channel === "WHATSAPP" ? `${u.name} · WhatsApp +91 ${u.mobile}` : u.name, `${ctx.actor.name} shared ${r.title} v${v.n} with you`, r.id, `share-${a.channel}-${v.id}-${u.id}-${stamp}`, link, undefined, a.channel);
    if (a.channel === "WHATSAPP" && u.mobile) out.push({ name: u.name, mobile: u.mobile, text, link });
  }
  log(db, ctx, "PROOF_SHARED", r.id, `${ctx.actor.name} shared v${v.n} with ${to.map((u) => u.name).join(", ")} by ${a.channel === "EMAIL" ? "email" : "WhatsApp"}${v.link ? "" : " (preview, no decision yet)"}`);
  return out;
}
export function setApprovalRule(db: DB, ctx: Ctx, a: { customerId: string; mode: ApprovalMode; n?: number; steps?: ApprovalStep[]; handoverHours?: number }) {
  need(ctx, "contacts:manage");
  const c = db.customers.find((x) => x.id === a.customerId); must(c, "Customer not found.");
  if (ctx.actor.role === "SALES") must(ctx.actor.customerIds?.includes(c.id), "That customer is not assigned to you.");
  const approvers = db.users.filter((u) => u.customerId === c.id && u.canApprove && u.active !== false);
  const hours = a.handoverHours ?? 0; must(Number.isInteger(hours) && hours >= 0 && hours <= 240, "Hand-over time must be between 0 and 240 hours.");
  let what: string;
  if (a.mode === "ANY") {
    const n = a.n ?? 1; must(n >= 1 && n <= 3, "Choose 1, 2 or 3 approvals.");
    must(n <= approvers.length, `${c.name} has only ${approvers.length} active approver${approvers.length === 1 ? "" : "s"}. Add more approvers first.`);
    c.mode = "ANY"; c.chain = undefined; c.approvalsRequired = n; what = `any ${n} approver${n > 1 ? "s" : ""}`;
  } else {
    const steps = (a.steps ?? []).map((s) => ({ userId: s.userId, label: s.label.trim() }));
    must(steps.length >= 2 && steps.length <= 6, "A chain needs 2 to 6 steps.");
    must(steps.every((s) => s.label), "Give every step a name, for example Legal.");
    must(new Set(steps.map((s) => s.userId)).size === steps.length, "Each person can hold only one step.");
    must(steps.every((s) => approvers.some((u) => u.id === s.userId)), "Every step needs an active approver from this company.");
    c.mode = a.mode; c.chain = steps; c.approvalsRequired = steps.length;
    what = `${a.mode === "SEQUENTIAL" ? "in order" : "all at once"}: ${steps.map((s) => `${s.label} (${db.users.find((u) => u.id === s.userId)!.name})`).join(a.mode === "SEQUENTIAL" ? " → " : ", ")}`;
  }
  c.handoverHours = hours;
  log(db, ctx, "APPROVAL_POLICY_CHANGED", undefined, `${c.name}: ${what}${hours ? `; forward to the next person after ${hours} h of silence` : ""}. Applies to proofs decided from now on.`);
}
export function delegate(db: DB, ctx: Ctx, a: { toId: string; until: string; reason: string }) {
  must(ctx.actor.role === "CUSTOMER" && ctx.actor.canApprove, "Only an approver can delegate approvals.");
  const to = db.users.find((u) => u.id === a.toId); must(to && to.customerId === ctx.actor.customerId && to.id !== ctx.actor.id && to.active !== false, "Choose a colleague from your company.");
  const until = new Date(a.until + "T23:59:00+05:30"); must(!isNaN(+until) && +until > Date.parse(ctx.now), "Pick an end date in the future.");
  must(+until - Date.parse(ctx.now) <= 31 * 86400_000, "A delegation can last up to 31 days.");
  must(a.reason.trim().length >= 5, "Give a reason, for example “On leave”.");
  const d = { id: nid(db, "DEL"), customerId: ctx.actor.customerId!, fromId: ctx.actor.id, fromName: ctx.actor.name, toId: to.id, toName: to.name, until: until.toISOString(), reason: a.reason.trim(), createdAt: ctx.now };
  db.delegations.push(d);
  log(db, ctx, "DELEGATION_CREATED", undefined, `${ctx.actor.name} delegated approvals to ${to.name} until ${a.until} — ${d.reason}`);
}
export function revokeDelegation(db: DB, ctx: Ctx, a: { id: string }) {
  const d = db.delegations.find((x) => x.id === a.id && !x.revokedAt); must(d, "That delegation is not active.");
  must(d.fromId === ctx.actor.id || can(ctx.actor, "contacts:manage"), "Only the person who delegated can end it.");
  d.revokedAt = ctx.now; log(db, ctx, "DELEGATION_ENDED", undefined, `${d.fromName} → ${d.toName} ended`);
}

// ───────────────────────────── SLA, discovery, email intake ─────────────────────────────
export function setSla(db: DB, ctx: Ctx, a: Sla) {
  need(ctx, "admin:view");
  must(Object.values(a.hours).every((h) => h > 0 && h <= 200), "Each target must be between 1 and 200 working hours.");
  must(a.remindPct >= 10 && a.remindPct <= 95, "Send the reminder between 10% and 95% of the target.");
  must(a.start >= 0 && a.end <= 24 && a.start < a.end, "Working day must start before it ends.");
  db.sla = a; log(db, ctx, "SLA_CHANGED", undefined, `Targets (working hours): ${SLA_STAGES.map((s) => `${s.id} ${a.hours[s.id]}`).join(", ")}; reminder at ${a.remindPct}%; escalate to ${a.escalateTo}`);
}
const SLA_WHO = (db: DB, r: Request, key: string) => (key === "customer" ? customerOf(db, r) : SLA_STAGES.find((s) => s.id === key)!.who);
export function slaSweep(db: DB, ctx: Ctx) {
  need(ctx, "request:triage");
  const sla = db.sla ?? DEFAULT_SLA; let reminded = 0, escalated = 0, nudged = 0, forwarded = 0;
  for (const r of db.requests) {
    // customer-side hand-over: nudge whoever is holding the proof, then forward it to the next person on the chain
    const cu = db.customers.find((c) => c.id === r.customerId)!; const lv = liveVersion(r);
    if (cu.handoverHours && chainOf(cu).length && r.status === "CUSTOMER_APPROVAL_PENDING" && lv?.status === "AWAITING_CUSTOMER") {
      const steps = chainState(cu, lv, db.users); const done = steps.filter((s) => s.state === "done");
      const since = Date.parse(done.map((s) => s.at!).sort().at(-1) ?? r.statusSince); const hrs = (Date.parse(ctx.now) - since) / 36e5;
      const holders = steps.filter((s) => s.state === "turn");
      if (hrs >= cu.handoverHours) for (const s of holders) {
        if (mail(db, ctx, s.name, `Reminder: ${r.id} v${lv.n} is waiting for your ${s.label} approval`, r.id, `nudge-${lv.id}-${s.userId}-${done.length}`)) { nudged++; log(db, ctx, "HANDOVER_NUDGE", r.id, `${s.name} (${s.label}) has had v${lv.n} for ${hrs.toFixed(0)} h`); }
      }
      const nx = nextAfterTurn(steps);
      if (hrs >= cu.handoverHours * 2 && nx && holders.length && !holders.some((h) => h.userId === nx.userId)) {
        const owner = db.users.find((u) => u.id === r.ownerId)?.name ?? "Sales";
        const a = mail(db, ctx, nx.name, `${r.id} v${lv.n} is still with ${holders.map((h) => h.label).join(", ")} after ${hrs.toFixed(0)} h. Forwarded to you (${nx.label}) so it does not stall.`, r.id, `fwd-${lv.id}-${done.length}`);
        const b = mail(db, ctx, owner, `${r.id} v${lv.n} forwarded to ${nx.label} (${nx.name}); ${holders.map((h) => h.name).join(", ")} has not acted`, r.id, `fwd-own-${lv.id}-${done.length}`);
        if (a || b) { forwarded++; log(db, ctx, "HANDOVER_FORWARDED", r.id, `v${lv.n} forwarded to ${nx.name} (${nx.label}); ${holders.map((h) => h.name).join(", ")} silent for ${hrs.toFixed(0)} h`); }
      }
    }
    const st = slaOf(r, sla, Date.parse(ctx.now)); if (!st || st.state === "ok") continue;
    const stamp = `${r.id}-${r.statusSince}`;
    if (st.state === "soon" || st.state === "breached") {
      if (mail(db, ctx, SLA_WHO(db, r, st.key), `Reminder: ${r.id} has used ${Math.round(st.pct)}% of its ${st.target} h target`, r.id, `sla-rem-${stamp}`)) { reminded++; log(db, ctx, "SLA_REMINDER", r.id, `${st.key}: ${st.used.toFixed(1)} of ${st.target} working hours used`); }
    }
    if (st.state === "breached" && mail(db, ctx, sla.escalateTo, `Escalation: ${r.id} is past its ${st.target} h target (${st.key})`, r.id, `sla-esc-${stamp}`)) {
      escalated++; log(db, ctx, "SLA_ESCALATED", r.id, `${st.key} target ${st.target} h passed (${st.used.toFixed(1)} h). Escalated to ${sla.escalateTo}`);
    }
  }
  return { reminded, escalated, nudged, forwarded };
}
export function answerDiscovery(db: DB, ctx: Ctx, a: { id: string } & Omit<DiscoveryAnswer, "by" | "at">) {
  need(ctx, "discovery:edit");
  db.discovery[a.id] = { value: a.value, note: a.note.trim(), owner: a.owner, blocked: a.blocked, by: ctx.actor.name, at: ctx.now };
  log(db, ctx, "DISCOVERY_UPDATED", undefined, `${a.id}: ${a.value ?? "note only"}${a.blocked ? " (blocked)" : ""}`);
}
export function createFromEmail(db: DB, ctx: Ctx, a: NewRequest & { from: string; subject: string; body: string }) {
  need(ctx, "item:map");
  must(/.+@.+\..+/.test(a.from), "Enter the sender's email address.");
  const id = createRequest(db, ctx, { ...a, source: "EMAIL" });
  const r = getReq(db, id);
  r.comments.push({ id: nid(db, "C"), by: ctx.actor.id, byName: ctx.actor.name, role: ctx.actor.role, text: `Registered from an email.\nFrom: ${a.from}\nSubject: ${a.subject}\n\n${a.body}`.slice(0, 1800), internal: false, at: ctx.now });
  log(db, ctx, "EMAIL_INTAKE", id, `From ${a.from} — ${a.subject}`);
  return id;
}
export function logSignIn(db: DB, ctx: Ctx, a: { method: string }) { log(db, ctx, "SIGNED_IN", undefined, a.method); }
