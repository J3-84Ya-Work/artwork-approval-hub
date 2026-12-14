export type Role = "CUSTOMER" | "SALES" | "PREPRESS" | "QA" | "RELEASE" | "PRODUCTION" | "ADMIN" | "OWNER" | "SERVICE";
export type Party = "CUSTOMER" | "SALES" | "PREPRESS" | "QA" | "PRODUCTION" | "NONE";

export interface User {
  id: string;
  name: string;
  role: Role;
  title: string;
  customerId?: string; // customer-side users
  customerIds?: string[]; // sales: assigned customers
  hue: number;
  mobile?: string; // 10 digits, customer contacts sign in with this (no OTP in this mock-up)
  email?: string;
  canApprove?: boolean; // customer side: approver (true) or reviewer (false)
  active?: boolean; // false = left the company / blocked from signing in
  bench?: boolean; // demo-only team member: shows on boards and in assignment lists, not on the sign-in screen
}
export interface ApprovalStep { userId: string; label: string } // label = the hat they wear: Legal, Marketing, Purchase…
export type ApprovalMode = "ANY" | "PARALLEL" | "SEQUENTIAL"; // ANY = any N approvers; the other two use the named chain
export interface Customer {
  id: string; name: string; erpCode: string; approvalsRequired: number; domain: string;
  notify?: { whatsapp: boolean; group?: string }; // email is always on; WhatsApp 1:1 and a customer group are optional
  showEffort?: boolean; // show this customer the hours the factory has invested in their artwork
  mode?: ApprovalMode; chain?: ApprovalStep[]; handoverHours?: number; // handoverHours: nudge a silent approver, then forward to the next person (0 = off)
}
export interface SapItem { code: string; description: string; customerId: string }

export type Status =
  | "NEEDS_INFORMATION" | "ITEM_MAPPING_PENDING" | "PREPRESS_QUEUED" | "PREPRESS_IN_PROGRESS"
  | "INTERNAL_QA_REVIEW" | "CUSTOMER_APPROVAL_PENDING" | "CHANGES_REQUESTED" | "CUSTOMER_REJECTED"
  | "PRODUCTION_PREPARATION" | "PRODUCTION_RELEASE_REVIEW" | "PRODUCTION_RELEASED" | "ON_HOLD" | "CANCELLED";

export type VersionStatus = "QA_PENDING" | "QA_FAILED" | "AWAITING_CUSTOMER" | "APPROVED" | "REJECTED" | "CHANGES_REQUESTED";
export type DecisionKind = "APPROVED" | "REJECTED" | "CHANGES_REQUESTED";

export interface Decision {
  id: string; by: string; byName: string; role: Role; decision: DecisionKind; comment: string;
  at: string; hash: string; method: string; termsVersion: string;
  onBehalfOf?: string; onBehalfOfId?: string; delegationId?: string; reasons?: string[];
}
export interface Pin { id: string; x: number; y: number; w?: number; h?: number; // w and h (percent) turn the pin into a marked box
  text: string; by: string; byName: string; at: string; internal: boolean }
export interface Version {
  id: string; n: number; filename: string; size: number; mime: string; sha256: string;
  source: "PREPFLOW" | "UPLOAD"; prepflowJobId?: string; createdBy: string; createdByName: string; createdAt: string;
  parent?: string; summary: string; status: VersionStatus; supersededBy?: string;
  qa?: { by: string; byName: string; at: string; checks: Record<string, boolean>; note?: string };
  decisions: Decision[]; pins: Pin[];
  omit: string[]; // demo rendering only: elements missing from the generated preview
  link?: { token: string; expiresAt: string }; // opaque customer review link, bound to this version
  qaSkipped?: { at: string; by: string; byName: string }; // the owner or an admin sent it for approval before internal QA ran
  preview?: { at: string; by: string; byName: string }; // staff shared this version with the customer before QA passed: they can look and comment, not decide
}
export interface Artifact {
  id: string; filename: string; size: number; sha256: string; transform: string; prepflowJobId?: string;
  derivedFromProof: string; proofHash: string; checks: Record<string, boolean>; registeredBy: string; at: string;
}
export interface Download { id: string; artifactId: string; filename: string; by: string; byName: string; at: string; sha256: string; purpose: string }
export interface Release {
  id: string; versionId: string; versionN: number; proofHash: string;
  artifacts: { id: string; filename: string; sha256: string }[];
  manifestHash: string; authorizedBy: string; authorizedByName: string; at: string; validFor: string;
  status: "RELEASED" | "REVOKED"; revokedReason?: string; revokedAt?: string; downloads: Download[];
}
export interface Comment { id: string; by: string; byName: string; role: Role; text: string; internal: boolean; at: string }
export interface SourceAsset { name: string; size: number; sha256: string; mime: string }

/** The "approved" signal pushed to Lumen Press's own system. Work starts only once it is ACKED. */
export interface ApprovalFlag { status: "PENDING" | "ACKED" | "FAILED"; attempts: number; lastAttempt?: string; ackedAt?: string; ref?: string; error?: string }
/** One stretch of prepress work on one round of an order. Opens when someone starts, closes when they send the proof on. */
export interface WorkSession { by: string; byName: string; from: string; to?: string; round: number }
export interface Request {
  id: string; customerId: string; title: string; brand: string; product: string;
  customerRef?: string; itemCode?: string; itemSource?: "SAP_MOCK" | "MANUAL";
  source?: "PORTAL" | "SALES" | "EMAIL" | "PREPRESS"; status: Status; holdFrom?: Status; priority: "NORMAL" | "URGENT";
  due: string; createdAt: string; updatedAt: string; statusSince: string;
  createdBy: string; ownerId?: string; assigneeId?: string; poRef?: string; infoRequest?: string;
  palette: [string, string];
  spec: { size: string; substrate: string; process: string; colors: string; finish: string; netContent: string; barcode: string; notes: string };
  post?: Record<string, { by: string; byName: string; at: string }>; // prepress steps after approval, ticked off one by one
  fulfil?: "IN_PRODUCTION" | "DISPATCHED" | "DELIVERED"; // what happens to the printed goods after release; the customer can follow it
  work?: WorkSession[]; processes?: string[]; flag?: ApprovalFlag; sources: SourceAsset[]; versions: Version[]; artifacts: Artifact[]; releases: Release[]; comments: Comment[];
}

export interface AuditEvent {
  seq: number; id: string; at: string; actor: string; actorName: string; role: Role;
  action: string; requestId?: string; detail: string; prev: string; hash: string;
}
export interface IntegrationEvent {
  id: string; externalEventId: string; externalJobId: string; erpItemCode: string; fileType: "CUSTOMER_PROOF_PDF" | "PRODUCTION_PDF";
  filename: string; size: number; sha256: string; revisionHint: string; at: string;
  status: "ASSOCIATED" | "QUARANTINED" | "DUPLICATE" | "INCOMPLETE" | "RESOLVED";
  requestId?: string; note: string;
}
export interface Mail { id: string; at: string; to: string; subject: string; requestId?: string; key: string; link?: string; attach?: { name: string; size: number; sha256: string }; channel?: "EMAIL" | "WHATSAPP" | "GROUP" }
export interface Delegation { id: string; customerId: string; fromId: string; fromName: string; toId: string; toName: string; until: string; reason: string; createdAt: string; revokedAt?: string }
export interface Sla { hours: Record<string, number>; remindPct: number; escalateTo: string; start: number; end: number }
export interface DiscoveryAnswer { value?: "YES" | "NO" | "UNKNOWN"; note: string; owner: string; blocked: boolean; by?: string; at?: string }

export type ListKey = "material" | "process" | "steps" | "purpose" | "escalate" | "stepName" | "owner";
export interface DB {
  customers: Customer[]; users: User[]; items: SapItem[]; requests: Request[];
  audit: AuditEvent[]; events: IntegrationEvent[]; mail: Mail[];
  erp: { lastSync: string; status: "OK" | "STALE" };
  delegations: Delegation[]; sla: Sla; discovery: Record<string, DiscoveryAnswer>;
  /** option lists people have added from a dropdown ("Add a new material"), on top of the built-in ones */
  lists?: Partial<Record<ListKey, string[]>>;
  counters: { request: number; id: number };
  printer?: { online: boolean }; // demo switch: is Lumen Press's own server reachable from the cloud?
}
export interface Ctx { actor: User; now: string }
