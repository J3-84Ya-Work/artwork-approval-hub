import { approvedVersion, liveVersion } from "./engine";
import { chainOf, chainState } from "./chain";
import type { Customer, DB, Party, Request, Status, User } from "./types";

export { JOURNEY as STAGES, stageOf } from "./journey";

export const STATUS_LABEL: Record<Status, string> = {
  NEEDS_INFORMATION: "Needs information", ITEM_MAPPING_PENDING: "Item mapping", PREPRESS_QUEUED: "In prepress queue",
  PREPRESS_IN_PROGRESS: "Prepress working", INTERNAL_QA_REVIEW: "Internal QA", CUSTOMER_APPROVAL_PENDING: "Awaiting customer",
  CHANGES_REQUESTED: "Changes requested", CUSTOMER_REJECTED: "Rejected", PRODUCTION_PREPARATION: "Approved · preparing files",
  PRODUCTION_RELEASE_REVIEW: "Ready for release", PRODUCTION_RELEASED: "Released", ON_HOLD: "On hold", CANCELLED: "Cancelled",
};
export type Tone = "cyan" | "yellow" | "magenta" | "green" | "violet" | "ink";
export const STATUS_TONE: Record<Status, Tone> = {
  NEEDS_INFORMATION: "yellow", ITEM_MAPPING_PENDING: "cyan", PREPRESS_QUEUED: "cyan", PREPRESS_IN_PROGRESS: "cyan",
  INTERNAL_QA_REVIEW: "violet", CUSTOMER_APPROVAL_PENDING: "yellow", CHANGES_REQUESTED: "magenta", CUSTOMER_REJECTED: "magenta",
  PRODUCTION_PREPARATION: "green", PRODUCTION_RELEASE_REVIEW: "violet", PRODUCTION_RELEASED: "green", ON_HOLD: "ink", CANCELLED: "ink",
};
export const PARTY_LABEL: Record<Party, string> = {
  CUSTOMER: "Customer", SALES: "Sales", PREPRESS: "Prepress", QA: "QA lead", PRODUCTION: "Production release", NONE: "Done",
};

/** Who must act next, and what they must do. This is the "who is blocking" answer shown everywhere. */
export function nextAction(r: Request): { party: Party; label: string; cta: string } {
  const v = liveVersion(r); const av = approvedVersion(r);
  switch (r.status) {
    case "NEEDS_INFORMATION": return { party: "CUSTOMER", label: "Answer the question from sales", cta: "Reply" };
    case "ITEM_MAPPING_PENDING": return { party: "SALES", label: "Map the item code", cta: "Map item" };
    case "PREPRESS_QUEUED": return { party: "PREPRESS", label: "Pick up the job", cta: "Start prepress" };
    case "PREPRESS_IN_PROGRESS": return { party: "PREPRESS", label: `Register proof v${r.versions.length + 1} from PrepFlow`, cta: "Register proof" };
    case "INTERNAL_QA_REVIEW": return { party: "QA", label: `Run the QA checklist on v${v?.n}`, cta: "Review v" + v?.n };
    case "CUSTOMER_APPROVAL_PENDING": return { party: "CUSTOMER", label: `Approve, reject or request changes on v${v?.n}`, cta: "Review v" + v?.n };
    case "CHANGES_REQUESTED": return { party: "PREPRESS", label: `Make revision v${r.versions.length + 1}`, cta: "Start revision" };
    case "CUSTOMER_REJECTED": return { party: "PREPRESS", label: `Make revision v${r.versions.length + 1}`, cta: "Start revision" };
    case "PRODUCTION_PREPARATION": return { party: "PREPRESS", label: `Register the press file for approved v${av?.n}`, cta: "Add press file" };
    case "PRODUCTION_RELEASE_REVIEW": return { party: "PRODUCTION", label: "Verify provenance and release", cta: "Review release" };
    case "PRODUCTION_RELEASED": return { party: "NONE", label: "Released — production can download", cta: "Open" };
    case "ON_HOLD": return { party: "SALES", label: "On hold — resume when ready", cta: "Open" };
    case "CANCELLED": return { party: "NONE", label: "Cancelled", cta: "Open" };
  }
}

export const partyOfUser = (u: User): Party =>
  ({ CUSTOMER: "CUSTOMER", SALES: "SALES", PREPRESS: "PREPRESS", QA: "QA", RELEASE: "PRODUCTION", PRODUCTION: "PRODUCTION", ADMIN: "NONE", OWNER: "NONE", SERVICE: "NONE" } as const)[u.role];

export function visibleRequests(db: DB, u: User) {
  if (u.role === "CUSTOMER") return db.requests.filter((r) => r.customerId === u.customerId);
  if (u.role === "SALES") return db.requests.filter((r) => u.customerIds?.includes(r.customerId));
  return db.requests;
}
/** Requests whose next step belongs to this user's party (release role gets release step only). */
export function needsMyAction(r: Request, u: User, customers: Customer[] = [], users: User[] = []) {
  if (["ON_HOLD", "CANCELLED", "PRODUCTION_RELEASED"].includes(r.status)) return false;
  const p = nextAction(r).party;
  if (u.role === "ADMIN" || u.role === "PRODUCTION" || u.role === "OWNER") return false;
  if (u.role === "CUSTOMER" && r.status === "CUSTOMER_APPROVAL_PENDING") {
    if (!u.canApprove) return false; // reviewers can comment but not decide
    if (liveVersion(r)?.decisions.some((d) => d.decision === "APPROVED" && (d.onBehalfOfId ?? d.by) === u.id)) return false;
    const cu = customers.find((c) => c.id === r.customerId), lv = liveVersion(r);
    if (cu && lv && chainOf(cu).length) return chainState(cu, lv, users).some((s) => s.userId === u.id && s.state === "turn"); // named chain: only whoever's turn it is
  }
  return p === partyOfUser(u);
}

export function metrics(reqs: Request[], now: number) {
  const waits: number[] = [];
  let decided = 0, firstPass = 0, versions = 0, withVersions = 0;
  for (const r of reqs) {
    if (r.versions.length) { versions += r.versions.length; withVersions++; }
    for (const v of r.versions) for (const d of v.decisions) if (v.qa) waits.push(new Date(d.at).getTime() - new Date(v.qa.at).getTime());
    const first = r.versions[0]?.decisions[0];
    if (first) { decided++; if (first.decision === "APPROVED") firstPass++; }
  }
  waits.sort((a, b) => a - b);
  const open = reqs.filter((r) => !["PRODUCTION_RELEASED", "CANCELLED"].includes(r.status));
  return {
    medianDecisionMs: waits.length ? waits[Math.floor(waits.length / 2)] : null,
    firstPassRate: decided ? Math.round((firstPass / decided) * 100) : null,
    avgVersions: withVersions ? versions / withVersions : null,
    overdue: open.filter((r) => new Date(r.due).getTime() < now).length,
    open: open.length,
  };
}

export const actionHref = (r: Request) => {
  const v = liveVersion(r);
  return (r.status === "CUSTOMER_APPROVAL_PENDING" || r.status === "INTERNAL_QA_REVIEW") && v ? `/orders/${r.id}/proof/${v.id}` : `/orders/${r.id}`;
};

export const ACTION_LABEL: Record<string, string> = {
  REQUEST_CREATED: "placed the order", ITEM_MAPPED: "mapped the item code", ITEM_MAP_REJECTED: "tried a wrong-customer item (refused)", ITEM_REMAP_BLOCKED: "tried to change a locked item code (refused)",
  INFO_REQUESTED: "asked for more information", INFO_PROVIDED: "replied with information", PREPRESS_STARTED: "started prepress",
  PROOF_REGISTERED: "registered a proof version", PROOF_SHARED: "shared a proof with the customer", QA_SKIPPED: "sent the proof to the customer before internal QA", VERSION_SUPERSEDED: "superseded the earlier version", DUPLICATE_BLOCKED: "uploaded identical bytes (no new version)",
  QA_PASSED: "passed QA", QA_FAILED: "failed QA", APPROVAL_REQUESTED: "sent the proof for approval", PROOF_APPROVED: "approved the proof",
  PROOF_REJECTED: "rejected the proof", PROOF_CHANGES_REQUESTED: "requested changes", STALE_DECISION_BLOCKED: "tried a decision on a stale proof (refused)",
  ACCESS_DENIED: "was denied access", ANNOTATION_ADDED: "pinned a comment", COMMENT_ADDED: "commented", INTERNAL_NOTE: "left an internal note",
  TAMPER_BLOCKED: "tried to replace locked bytes (refused)", ARTIFACT_REGISTERED: "registered a production file", RELEASE_AUTHORIZED: "released to production",
  RELEASE_BLOCKED: "tried to release without provenance (refused)", RELEASE_DOWNLOADED: "downloaded a released file", DOWNLOAD_BLOCKED: "tried a withdrawn release (refused)",
  RELEASE_WITHDRAWN: "withdrew a release", ON_HOLD: "put the order on hold", RESUMED: "resumed the order", CANCELLED: "cancelled the order",
  PREPFLOW_EVENT_DUPLICATE: "PrepFlow replayed an event (ignored)", PREPFLOW_EVENT_INCOMPLETE: "PrepFlow file not settled yet", PREPFLOW_EVENT_QUARANTINED: "PrepFlow output held for matching",
  PREPFLOW_EVENT_RESOLVED: "matched a held PrepFlow output", SAP_SYNC: "refreshed the item list",
  PROOF_APPROVAL_PARTIAL: "gave one of the required approvals", CONTACT_ADDED: "added a customer contact", CONTACT_CHANGED: "changed a customer contact", APPROVAL_POLICY_CHANGED: "changed the approval rule",
  DELEGATION_CREATED: "delegated approvals", DELEGATION_ENDED: "ended a delegation", SLA_CHANGED: "changed the SLA rules", SLA_REMINDER: "SLA reminder sent", SLA_ESCALATED: "SLA target passed, escalated",
  DISCOVERY_UPDATED: "updated a discovery answer", EMAIL_INTAKE: "registered an order from email", SIGNED_IN: "signed in",
  PREPRESS_ASSIGNED: "assigned a job to prepress", APPROVAL_FLAG_ACKED: "approval delivered to Lumen Press's system", APPROVAL_FLAG_FAILED: "approval could not reach Lumen Press (queued)", PRINTER_LINK_CHANGED: "changed the demo connection switch", PROCESSES_SET: "set the process list", CHANNELS_CHANGED: "changed how a customer is reached", FOLDER_PICKED: "dropped a file in For Approval", FULFILMENT_SET: "updated production status", CUSTOMER_ADDED: "added a customer", ITEM_ADDED: "added an item code", OPTION_ADDED: "added a choice to a list", POST_STEP: "updated a prepress step after approval", CHASE_SENT: "nudged a customer about a proof", EFFORT_VISIBILITY_CHANGED: "changed whether the customer sees invested hours", CHAIN_ORDER_BLOCKED: "tried to decide out of turn (refused)", HANDOVER_NUDGE: "reminded the approver holding a proof", HANDOVER_FORWARDED: "forwarded a stalled proof to the next approver",
};
export const REFUSED = new Set(["CHAIN_ORDER_BLOCKED", "ITEM_MAP_REJECTED", "ITEM_REMAP_BLOCKED", "DUPLICATE_BLOCKED", "STALE_DECISION_BLOCKED", "ACCESS_DENIED", "TAMPER_BLOCKED", "RELEASE_BLOCKED", "DOWNLOAD_BLOCKED"]);

// ── what a customer is allowed to see: plain words, no internal stage names ──
export const CUSTOMER_STATUS: Record<Status, [string, Tone]> = {
  NEEDS_INFORMATION: ["We need information", "yellow"], ITEM_MAPPING_PENDING: ["With the factory", "cyan"], PREPRESS_QUEUED: ["With the factory", "cyan"],
  PREPRESS_IN_PROGRESS: ["Preparing your proof", "cyan"], INTERNAL_QA_REVIEW: ["Preparing your proof", "cyan"], CUSTOMER_APPROVAL_PENDING: ["Waiting for your decision", "yellow"],
  CHANGES_REQUESTED: ["Revision in progress", "cyan"], CUSTOMER_REJECTED: ["Revision in progress", "cyan"], PRODUCTION_PREPARATION: ["Approved", "green"],
  PRODUCTION_RELEASE_REVIEW: ["Approved", "green"], PRODUCTION_RELEASED: ["Approved · in production", "green"], ON_HOLD: ["On hold", "ink"], CANCELLED: ["Cancelled", "ink"],
};
export function custNext(r: Request): { party: Party; label: string; cta: string } {
  if (r.status === "NEEDS_INFORMATION" || r.status === "CUSTOMER_APPROVAL_PENDING") return nextAction(r);
  const label = r.status === "PRODUCTION_RELEASED" ? "Approved and released to production"
    : r.status === "PRODUCTION_PREPARATION" || r.status === "PRODUCTION_RELEASE_REVIEW" ? "Approved. We are preparing it for the press."
    : r.status === "CHANGES_REQUESTED" || r.status === "CUSTOMER_REJECTED" ? "We are preparing a revised proof"
    : r.status === "ON_HOLD" ? "On hold" : r.status === "CANCELLED" ? "Cancelled" : "We are preparing your proof";
  return { party: r.status === "PRODUCTION_RELEASED" || r.status === "CANCELLED" ? "NONE" : "PREPRESS", label, cta: "Open" };
}
export const nextFor = (u: User, r: Request) => (u.role === "CUSTOMER" ? custNext(r) : nextAction(r));
/** Customers only see versions that were sent to them (a review link) or that staff shared as a preview. */
export const versionsFor = (u: User, r: Request) => (u.role === "CUSTOMER" ? r.versions.filter((v) => v.link || v.preview) : r.versions);
export const CUSTOMER_ACTIONS = new Set(["REQUEST_CREATED", "PROOF_SHARED", "INFO_REQUESTED", "INFO_PROVIDED", "APPROVAL_REQUESTED", "PROOF_APPROVED", "PROOF_REJECTED", "PROOF_CHANGES_REQUESTED", "PROOF_APPROVAL_PARTIAL", "COMMENT_ADDED", "ANNOTATION_ADDED", "RELEASE_AUTHORIZED", "ON_HOLD", "RESUMED", "CANCELLED"]);
