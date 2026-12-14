// What Lumen Press's own system receives when a proof is fully approved, and where that stands.
import { approvedVersion } from "./engine";
import type { DB, Request } from "./types";

export const RETENTION_DAYS = 30; // the cloud copy goes after this; the emailed approved PDF stays with the customer
export type HandoffState = "READY" | "UNDELIVERED" | "WAITING" | "OTHER";
export function handoffState(r: Request): HandoffState {
  if (r.flag?.status === "ACKED") return "READY";
  if (r.flag) return "UNDELIVERED";
  return r.status === "CUSTOMER_APPROVAL_PENDING" ? "WAITING" : "OTHER";
}
export function flagPayload(db: DB, r: Request) {
  const v = approvedVersion(r); const c = db.customers.find((x) => x.id === r.customerId);
  return {
    event: "ARTWORK_APPROVED", order: r.id, customer: c?.name, item: r.itemCode ?? null, title: r.title,
    approvedVersion: v ? { n: v.n, file: v.filename, sha256: v.sha256, size: v.size } : null,
    approvedBy: v?.decisions.filter((d) => d.decision === "APPROVED").map((d) => ({ name: d.onBehalfOf ?? d.byName, at: d.at })) ?? [],
    processes: r.processes ?? [], salesOrderAllowed: r.flag?.status === "ACKED",
  };
}
