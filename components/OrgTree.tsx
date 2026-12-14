"use client";
// Sign-in as an org chart: who reports to whom on the factory side, and how approvals are ordered at each customer.
import { ArrowDown, ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import { chainOf, modeOf } from "@/lib/chain";
import { cn } from "@/lib/format";
import { roleLabel } from "@/lib/perm";
import { signIn } from "@/lib/store";
import type { DB, User } from "@/lib/types";
import { Avatar } from "./ui";

const DOES: Record<string, string> = {
  OWNER: "Sees every customer, order, hour and audit entry, and can place an order for any customer. Cannot approve proofs or release files.",
  ADMIN: "Sets approval rules, SLA targets, storage and roles. Reads the audit trail.",
  SALES: "Owns the customers: orders, follow-ups with customers, and raising the sales order once approval is delivered.",
  QA: "Checks every proof before the customer sees it, and hands waiting work to the team.",
  PREPRESS: "Works the prepress board and prepares proofs.",
  RELEASE: "Verifies the approval and press file, then releases to production.",
  PRODUCTION: "Prints from the released file and updates dispatch status.",
};
const LEVEL: Record<string, string> = { OWNER: "Owner", ADMIN: "Manager", SALES: "Team lead", QA: "Team lead", RELEASE: "Team lead", PREPRESS: "Team member", PRODUCTION: "Team member" };

interface Node { user: User; kids: Node[]; compact?: boolean }

function factory(db: DB): Node | null {
  const of = (role: string) => db.users.filter((u) => u.role === role && u.active !== false);
  const leaf = (u: User, compact = false): Node => ({ user: u, kids: [], compact });
  const owner = of("OWNER")[0]; if (!owner) return null;
  const heads: Node[] = [
    ...of("SALES").map((u) => leaf(u)),
    ...of("QA").map((u) => ({ user: u, kids: of("PREPRESS").map((p) => leaf(p, true)) })),
    ...of("RELEASE").map((u) => ({ user: u, kids: of("PRODUCTION").map((p) => leaf(p)) })),
  ];
  const admin = of("ADMIN")[0];
  return { user: owner, kids: admin ? [{ user: admin, kids: heads }] : heads };
}

function Person({ n, closed, toggle, depth }: { n: Node; closed: boolean; toggle: () => void; depth: number }) {
  const u = n.user; const root = depth === 0;
  return (
    <div className={cn("flex items-stretch overflow-hidden rounded-xl ring-1", root ? "bg-ink text-white ring-ink" : "bg-sheet ring-line")}>
      <button type="button" onClick={() => signIn(u.id)} aria-label={`Sign in as ${u.name}, ${roleLabel(u)}`} className={cn("flex min-w-0 flex-1 items-start gap-3 p-3 text-left", root ? "hover:bg-ink-2" : "hover:bg-cyan-soft")}>
        <Avatar u={u} size={n.compact ? 28 : 36} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2"><b className="text-[14px]">{u.name}</b><span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", root ? "bg-white/15 text-white" : "bg-plate text-ink-3")}>{LEVEL[u.role]}</span></span>
          <span className={cn("block text-xs", root ? "text-ink-mute" : "text-mute")}>{roleLabel(u)}</span>
          {!n.compact && <span className={cn("mt-1 block text-[12.5px] leading-snug", root ? "text-white/80" : "text-ink-3")}>{DOES[u.role]}</span>}
        </span>
      </button>
      {n.kids.length > 0 && (
        <button type="button" onClick={toggle} aria-expanded={!closed} aria-label={`${closed ? "Show" : "Hide"} ${n.kids.length} ${n.kids.length === 1 ? "person" : "people"} under ${u.name}`}
          className={cn("flex w-14 shrink-0 flex-col items-center justify-center gap-0.5 border-l text-[11px] font-semibold", root ? "border-white/15 text-white/80 hover:bg-ink-2" : "border-line-2 text-mute hover:bg-plate")}>
          <ChevronDown size={16} className={cn("transition-transform", closed && "-rotate-90")} />{n.kids.length}
        </button>
      )}
    </div>
  );
}

function Branch({ nodes, depth, shut, flip }: { nodes: Node[]; depth: number; shut: Set<string>; flip: (id: string) => void }) {
  const compact = nodes.length > 1 && nodes.every((n) => n.compact);
  return (
    <ul className={cn(compact ? "grid gap-2 sm:grid-cols-2" : "grid gap-2.5", depth > 0 && "mt-2.5 ml-4 border-l-2 border-line pl-4")}>
      {nodes.map((n) => (
        <li key={n.user.id} className={cn("relative", depth > 0 && "before:absolute before:top-[30px] before:-left-4 before:h-0.5 before:w-4 before:bg-line")}>
          <Person n={n} depth={depth} closed={shut.has(n.user.id)} toggle={() => flip(n.user.id)} />
          {n.kids.length > 0 && !shut.has(n.user.id) && <Branch nodes={n.kids} depth={depth + 1} shut={shut} flip={flip} />}
        </li>
      ))}
    </ul>
  );
}

export function FactoryTree({ db }: { db: DB }) {
  const [shut, setShut] = useState<Set<string>>(new Set()); const root = factory(db);
  const flip = (id: string) => setShut((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  if (!root) return null;
  return <div role="tree" aria-label="Lumen Press team, from the owner down"><Branch nodes={[root]} depth={0} shut={shut} flip={flip} /></div>;
}

// ───────── customers: company → approvers in the order they sign → reviewers ─────────
function Contact({ u, onPick, tag }: { u: User; onPick: (mobile: string) => void; tag?: ReactNode }) {
  return (
    <button type="button" onClick={() => onPick(u.mobile!)} className="flex w-full items-center gap-3 rounded-lg bg-sheet p-2.5 text-left ring-1 ring-line hover:bg-cyan-soft">
      <Avatar u={u} size={30} />
      <span className="min-w-0 flex-1"><b className="block truncate text-[13px]">{u.name}</b><span className="block font-mono text-[11px] text-mute">+91 {u.mobile!.slice(0, 5)} {u.mobile!.slice(5)}</span></span>
      {tag}
    </button>
  );
}

export function CustomerTree({ db, onPick }: { db: DB; onPick: (mobile: string) => void }) {
  return (
    <ul className="grid gap-4" aria-label="Customer companies">
      {db.customers.map((c) => {
        const people = db.users.filter((u) => u.customerId === c.id && u.role === "CUSTOMER" && u.active !== false);
        const chain = chainOf(c); const mode = modeOf(c);
        const approvers = chain.length ? chain.map((s) => ({ u: people.find((p) => p.id === s.userId), label: s.label })).filter((x): x is { u: User; label: string } => !!x.u) : people.filter((p) => p.canApprove).map((u) => ({ u, label: "Approver" }));
        const reviewers = people.filter((p) => !p.canApprove);
        const seq = mode === "SEQUENTIAL";
        return (
          <li key={c.id} className="rounded-xl bg-plate/60 p-3 ring-1 ring-line">
            <div className="mb-2.5 flex flex-wrap items-baseline gap-x-3"><b className="text-[15px]">{c.name}</b><span className="text-xs text-mute">{chain.length ? (seq ? `${chain.length} approvals, in this order` : `${chain.length} approvals, all at once`) : `${c.approvalsRequired} ${c.approvalsRequired === 1 ? "approval" : "approvals"} needed`}</span></div>
            <ul className="ml-3 grid gap-1.5 border-l-2 border-line pl-4">
              {approvers.map((a, i) => (
                <li key={a.u.id} className="relative before:absolute before:top-5 before:-left-4 before:h-0.5 before:w-4 before:bg-line">
                  {seq && i > 0 && <ArrowDown size={13} className="mb-1 ml-3 text-mute" aria-hidden />}
                  <Contact u={a.u} onPick={onPick} tag={<span className="rounded-full bg-green-soft px-2 py-0.5 text-[11px] font-semibold text-[#0b6045]">{seq ? `${i + 1}. ` : ""}{a.label}</span>} />
                </li>
              ))}
              {reviewers.map((u) => (
                <li key={u.id} className="relative before:absolute before:top-5 before:-left-4 before:h-0.5 before:w-4 before:bg-line"><Contact u={u} onPick={onPick} tag={<span className="rounded-full bg-cyan-soft px-2 py-0.5 text-[11px] font-semibold text-[#065f80]">Reviewer</span>} /></li>
              ))}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}
