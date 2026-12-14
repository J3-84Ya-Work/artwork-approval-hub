// One journey, from the customer's order to dispatched goods. Everything that answers "where is it?" or "what is next?"
// reads this list: the side menu, the dashboard pipeline, the order progress bar and the How it works page.
import type { Party, Role, Status } from "./types";

export interface Stage {
  id: string; n: number;
  label: string; you: string; // factory name / plain name for customers
  party: Party; statuses: Status[]; bar: string;
  who: string; youWho: string; // caption under a count on the dashboard
  short: string; youShort: string; // one line on the How it works strip
}

export const JOURNEY: Stage[] = [
  { id: "order", n: 1, label: "Order", you: "Order", party: "SALES", statuses: ["NEEDS_INFORMATION", "ITEM_MAPPING_PENDING"], bar: "bg-cyan",
    who: "with sales", youWho: "we are on it", short: "Placed and matched to an item", youShort: "You send your files" },
  { id: "prepare", n: 2, label: "Prepare", you: "Proof", party: "PREPRESS", statuses: ["PREPRESS_QUEUED", "PREPRESS_IN_PROGRESS", "CHANGES_REQUESTED", "CUSTOMER_REJECTED", "INTERNAL_QA_REVIEW"], bar: "bg-cyan",
    who: "with prepress and QA", youWho: "we are on it", short: "Proof made, then checked", youShort: "We make and check your proof" },
  { id: "approve", n: 3, label: "Approve", you: "Your decision", party: "CUSTOMER", statuses: ["CUSTOMER_APPROVAL_PENDING"], bar: "bg-yellow",
    who: "with the customer", youWho: "waiting on you", short: "The customer decides", youShort: "You approve or ask for changes" },
  { id: "handover", n: 4, label: "Hand over", you: "Approved", party: "PREPRESS", statuses: ["PRODUCTION_PREPARATION"], bar: "bg-violet",
    who: "with prepress", youWho: "we are on it", short: "Approval sent to Lumen Press, press file made", youShort: "Your approval is locked and the file prepared" },
  { id: "release", n: 5, label: "Release", you: "Press", party: "PRODUCTION", statuses: ["PRODUCTION_RELEASE_REVIEW"], bar: "bg-violet",
    who: "with release", youWho: "we are on it", short: "Verified, then released", youShort: "Checked before it goes to print" },
  { id: "dispatch", n: 6, label: "Dispatch", you: "Delivery", party: "NONE", statuses: ["PRODUCTION_RELEASED"], bar: "bg-green",
    who: "printing and dispatch", youWho: "on its way", short: "Printed, dispatched, delivered", youShort: "Printed and on its way to you" },
];
export const stageOf = (s: Status) => JOURNEY.findIndex((x) => x.statuses.includes(s));

/** Pages that sit outside the flow: where everyone starts, and the records behind it. */
export const START = ["/workflow", "/", "/orders"];

/** What each role sees in the side menu, stage by stage, in the order the work happens. */
export const NAV: Partial<Record<Role, { flow: Partial<Record<number, string[]>>; records: string[] }>> = {
  CUSTOMER: { flow: { 1: ["/orders/new"], 3: ["/contacts"], 6: ["/dispatch"] }, records: ["/trust"] },
  SALES: { flow: { 1: ["/orders/new", "/folders"], 3: ["/follow-ups", "/contacts"], 4: ["/handoff"], 6: ["/dispatch"] }, records: ["/trust"] },
  PREPRESS: { flow: { 2: ["/prepress", "/folders"], 4: ["/handoff"] }, records: ["/integrations", "/trust"] },
  QA: { flow: { 2: ["/prepress"], 4: ["/handoff"] }, records: ["/integrations", "/audit", "/trust"] },
  RELEASE: { flow: { 4: ["/handoff"], 5: ["/release"], 6: ["/dispatch"] }, records: ["/audit", "/trust"] },
  PRODUCTION: { flow: { 6: ["/release", "/dispatch"] }, records: ["/trust"] },
  ADMIN: { flow: { 2: ["/prepress"], 3: ["/follow-ups", "/contacts"], 4: ["/handoff"], 6: ["/dispatch"] }, records: ["/integrations", "/audit", "/admin", "/trust"] },
  OWNER: { flow: { 1: ["/orders/new", "/folders"], 2: ["/prepress"], 3: ["/follow-ups", "/contacts"], 4: ["/handoff"], 5: ["/release"], 6: ["/dispatch"] }, records: ["/integrations", "/audit", "/admin", "/trust"] },
};

/** The name of a page in the side menu. Some pages are called something different for different people. */
export function pageLabel(href: string, role: Role): string {
  switch (href) {
    case "/workflow": return "How it works";
    case "/": return "Dashboard";
    case "/orders": return "Orders";
    case "/orders/new": return "New order";
    case "/folders": return "Folders";
    case "/prepress": return "Prepress board";
    case "/follow-ups": return "Follow-ups";
    case "/contacts": return role === "CUSTOMER" ? "People and approvals" : "Customer contacts";
    case "/handoff": return "Approved list";
    case "/release": return role === "PRODUCTION" ? "Released files" : "Production release";
    case "/dispatch": return role === "CUSTOMER" ? "Track delivery" : "Dispatch";
    case "/integrations": return "Integrations";
    case "/discovery": return "Discovery";
    case "/trust": return "Security";
    case "/audit": return "Audit trail";
    case "/admin": return "Admin";
    default: return href;
  }
}
