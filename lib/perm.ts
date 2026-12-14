import type { Role, User } from "./types";

export type Perm =
  | "request:create" | "item:map" | "request:triage" | "proof:register" | "qa:review" | "proof:decide"
  | "artifact:register" | "release:authorize" | "release:download" | "audit:read" | "integration:view"
  | "admin:view" | "comment:internal" | "contacts:manage" | "discovery:edit";

export const PERMS: Record<Role, Perm[]> = {
  CUSTOMER: ["request:create", "proof:decide"],
  SALES: ["request:create", "item:map", "request:triage", "comment:internal", "contacts:manage", "discovery:edit"],
  PREPRESS: ["proof:register", "artifact:register", "integration:view", "comment:internal", "discovery:edit"],
  QA: ["qa:review", "audit:read", "integration:view", "comment:internal"],
  RELEASE: ["release:authorize", "release:download", "audit:read", "comment:internal"],
  PRODUCTION: ["release:download"],
  ADMIN: ["audit:read", "integration:view", "admin:view", "request:triage", "comment:internal", "contacts:manage", "discovery:edit"],
  // Owner sees and runs the whole plant and can place an order for any customer, but cannot approve proofs, register files or release. Those stay with the people accountable for them.
  OWNER: ["request:create", "audit:read", "integration:view", "admin:view", "request:triage", "comment:internal", "contacts:manage", "discovery:edit"],
  SERVICE: ["proof:register", "artifact:register"],
};

export const ROLE_LABEL: Record<Role, string> = {
  CUSTOMER: "Customer approver", SALES: "Sales", PREPRESS: "Prepress operator", QA: "Prepress lead / QA",
  RELEASE: "Production release authority", PRODUCTION: "Production viewer", ADMIN: "Manufacturer admin", OWNER: "Owner", SERVICE: "Integration service",
};

export const can = (u: User, p: Perm) => PERMS[u.role].includes(p);
export const isInternal = (u: User) => u.role !== "CUSTOMER";
export const roleLabel = (u: User) => (u.role === "CUSTOMER" ? (u.canApprove ? "Customer approver" : "Customer reviewer") : ROLE_LABEL[u.role]);
