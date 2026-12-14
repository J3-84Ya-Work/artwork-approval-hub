"use client";
import { Download, ShieldAlert, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Avatar, Btn, Empty, Input, PageHead, Panel, Select, report } from "@/components/ui";
import { auditHash, tamperDemo } from "@/lib/engine";
import { cn, downloadText, fmtDateTime, short } from "@/lib/format";
import { can, ROLE_LABEL } from "@/lib/perm";
import { ACTION_LABEL, REFUSED } from "@/lib/select";
import { act, useApp } from "@/lib/store";
import type { AuditEvent } from "@/lib/types";

function verify(events: AuditEvent[]) {
  let prev = "GENESIS";
  for (const e of events) {
    if (e.prev !== prev || e.hash !== auditHash(e.prev, e.seq, e.at, e.actor, e.action, e.requestId, e.detail)) return { ok: false as const, at: e.seq };
    prev = e.hash;
  }
  return { ok: true as const, n: events.length, head: prev };
}

export default function Audit() {
  const app = useApp();
  const [q, setQ] = useState(""); const [kind, setKind] = useState("all"); const [limit, setLimit] = useState(40); const [seq, setSeq] = useState("10");
  const res = useMemo(() => (app ? verify(app.db.audit) : null), [app]);
  if (!app || !res) return null;
  const { db, user } = app;
  if (!can(user, "audit:read")) return <Panel><Empty title="Not available for your role" body="The audit trail is visible to QA, production release and admins. Customers see the decision history on each order." /></Panel>;
  const all = [...db.audit].reverse().filter((e) => (kind === "all" || (kind === "refused" ? REFUSED.has(e.action) : e.action.startsWith(kind))) && (!q || `${e.detail} ${e.actorName} ${e.requestId} ${e.action}`.toLowerCase().includes(q.toLowerCase())));
  const csv = () => downloadText("audit-trail.csv", ["seq,at,actor,role,action,request,detail,hash", ...db.audit.map((e) => [e.seq, e.at, e.actorName, e.role, e.action, e.requestId ?? "", `"${e.detail.replace(/"/g, '""')}"`, e.hash].join(","))].join("\n"));

  return (
    <>
      <PageHead title="Audit trail" sub="Append-only. Each entry carries the hash of the one before it, so a quiet edit anywhere breaks the chain and shows here."
        actions={<Btn onClick={csv}><Download size={16} />Export CSV</Btn>} />
      <Panel className={cn("mb-5 flex flex-wrap items-center gap-4 p-5", res.ok ? "bg-green-soft ring-green/40" : "bg-magenta-soft ring-magenta/40")}>
        {res.ok ? <ShieldCheck size={28} className="text-green" /> : <ShieldAlert size={28} className="text-magenta" />}
        <div className="min-w-[240px] flex-1">
          <p className="text-lg font-bold">{res.ok ? `Chain intact · ${res.n} events verified` : `Chain broken at event #${res.at}`}</p>
          <p className="text-sm text-ink-3">{res.ok ? <>Latest hash <span className="font-mono">{short(res.head, 12)}</span>. In production, the head hash is also exported to storage outside the app’s reach.</> : "The stored hash no longer matches the content. Someone changed this entry or an earlier one after it was written."}</p>
        </div>
        {can(user, "admin:view") && (
          <div className="flex items-center gap-2 rounded-lg bg-sheet/80 p-2 text-sm"><span className="px-1 text-mute">Demo: edit event #</span><Input aria-label="Event number" className="h-8 w-16" value={seq} onChange={(e) => setSeq(e.target.value)} /><Btn size="sm" v="danger" onClick={() => report(act(tamperDemo, { seq: +seq }), "Entry edited behind the app’s back. See the chain.")}>Tamper</Btn></div>
        )}
      </Panel>

      <div className="mb-3 flex flex-wrap gap-2">
        <Input aria-label="Search the audit trail" placeholder="Search actor, order or detail" className="max-w-xs" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select aria-label="Filter by type" className="max-w-52" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="all">All events</option><option value="refused">Refused by the system</option><option value="PROOF_">Proof decisions and versions</option><option value="RELEASE_">Release and downloads</option><option value="PREPFLOW_">PrepFlow events</option>
        </Select>
      </div>
      <Panel className="overflow-x-auto scroll-thin">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="border-b border-line bg-plate/60 text-[13px] text-mute"><tr>{["#", "When", "Who", "What", "Order", "Hash"].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-line-2">
            {all.slice(0, limit).map((e) => (
              <tr key={e.seq} className={cn("align-top", !res.ok && e.seq === (res as { at: number }).at && "bg-magenta-soft")}>
                <td className="px-4 py-3 font-mono text-xs text-mute">{e.seq}</td>
                <td className="px-4 py-3 whitespace-nowrap text-mute">{fmtDateTime(e.at)}</td>
                <td className="px-4 py-3"><div className="flex items-center gap-2"><Avatar u={db.users.find((u) => u.id === e.actor) ?? { name: e.actorName, hue: 0 }} size={24} /><span><b className="block leading-tight">{e.actorName}</b><span className="text-xs text-mute">{ROLE_LABEL[e.role]}</span></span></div></td>
                <td className="max-w-[420px] px-4 py-3"><p className={cn("font-semibold", REFUSED.has(e.action) && "text-magenta")}>{ACTION_LABEL[e.action] ?? e.action}</p><p className="mt-0.5 text-xs break-words text-mute">{e.detail}</p></td>
                <td className="px-4 py-3">{e.requestId ? <Link href={`/orders/${e.requestId}`} className="font-mono text-xs text-cyan hover:underline">{e.requestId}</Link> : <span className="text-mute">—</span>}</td>
                <td className="px-4 py-3 font-mono text-xs text-mute" title={e.hash}>{short(e.hash, 6)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {all.length > limit && <div className="border-t border-line-2 p-3 text-center"><Btn size="sm" onClick={() => setLimit(limit + 60)}>Show more ({all.length - limit} left)</Btn></div>}
      </Panel>
    </>
  );
}
