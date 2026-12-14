"use client";
import { CheckCheck, Copy, RefreshCw, Send, TriangleAlert, WifiOff } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Btn, Chip, Empty, Modal, PageHead, Panel, Segmented, Switch, report, toast } from "@/components/ui";
import { retryFlag, setPrinterOnline } from "@/lib/engine";
import { copyText, fmtDateTime } from "@/lib/format";
import { flagPayload, handoffState, type HandoffState } from "@/lib/handoff";
import { can } from "@/lib/perm";
import { act, useApp } from "@/lib/store";
import type { Request } from "@/lib/types";

type Tab = "READY" | "UNDELIVERED" | "WAITING";

export default function Handoff() {
  const app = useApp(); const [tab, setTab] = useState<Tab>("READY"); const [view, setView] = useState<Request | null>(null);
  if (!app) return null;
  const { db, user } = app;
  if (user.role === "CUSTOMER") return <Panel><Empty title="Not available for your role" body="This list is for the factory. You can see each order's approval on its own page." /></Panel>;
  const online = db.printer?.online !== false; const demo = can(user, "integration:view") || can(user, "request:triage");
  const rows = (s: HandoffState) => db.requests.filter((r) => handoffState(r) === s).sort((a, b) => (b.flag?.ackedAt ?? b.flag?.lastAttempt ?? b.updatedAt).localeCompare(a.flag?.ackedAt ?? a.flag?.lastAttempt ?? a.updatedAt));
  const ready = rows("READY"), bad = rows("UNDELIVERED"), waiting = rows("WAITING");
  const list = tab === "READY" ? ready : tab === "UNDELIVERED" ? bad : waiting;
  const cust = (r: Request) => db.customers.find((c) => c.id === r.customerId)?.name;
  const retryAll = () => { let sent = 0; for (const r of bad) if (act(retryFlag, { id: r.id }).ok) sent++; report({ ok: sent > 0, error: "Lumen Press's server still did not answer. Everything stays queued." }, `${sent} approval${sent === 1 ? "" : "s"} delivered.`); };
  const payload = view ? JSON.stringify(flagPayload(db, view), null, 2) : "";

  return (
    <>
      <PageHead title="Approved list" sub="Artwork the customer has fully approved, and whether Lumen Press's own system has the approval. Work starts, and a sales order can be raised, only once it is delivered."
        actions={bad.length > 0 ? <Btn v="primary" onClick={retryAll}><RefreshCw size={16} />Resend {bad.length} waiting</Btn> : undefined} />
      <Panel className={`mb-5 flex flex-wrap items-center gap-4 p-4 ${online ? "" : "bg-magenta-soft ring-magenta/40"}`}>
        <span className={`grid size-10 place-items-center rounded-xl ${online ? "bg-green-soft text-green" : "bg-sheet text-magenta"}`}>{online ? <CheckCheck size={20} /> : <WifiOff size={20} />}</span>
        <div className="min-w-[240px] flex-1"><p className="font-bold">{online ? "Lumen Press's system is reachable" : "Lumen Press's system is not reachable"}</p>
          <p className="text-sm text-mute">{online ? "Each approval is delivered the moment the last approver signs off." : "Approvals are kept safely and retried. Nothing is lost, but work cannot start until they arrive."}</p></div>
        {demo && <Switch checked={!online} onChange={(off) => report(act(setPrinterOnline, { online: !off }), off ? "Demo: Lumen Press's server is now unreachable." : "Demo: Lumen Press's server is reachable again.")} hint="Demo control, for showing the retry path.">Pretend Lumen Press's server is down</Switch>}
      </Panel>
      <div className="mb-4"><Segmented label="Approval hand-off" value={tab} onChange={setTab} options={[{ id: "READY", label: "Ready to start", count: ready.length }, { id: "UNDELIVERED", label: "Not delivered", count: bad.length }, { id: "WAITING", label: "Waiting for the customer", count: waiting.length }]} /></div>
      <Panel className="overflow-x-auto scroll-thin">
        {list.length === 0 ? <Empty title={tab === "READY" ? "Nothing is ready yet" : tab === "UNDELIVERED" ? "Every approval has reached Lumen Press" : "No proofs are with customers"} body={tab === "UNDELIVERED" ? "If Lumen Press's server is ever unreachable, approvals wait here and are resent." : undefined} /> : (
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="border-b border-line bg-plate/60 text-[13px] text-mute"><tr>{["Order", "Customer", tab === "WAITING" ? "Proof" : "Approved", "Processes", "Status", ""].map((h, i) => <th key={i} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line-2">
              {list.map((r) => { const v = r.versions.find((x) => x.status === "APPROVED" && !x.supersededBy); const lv = r.versions.at(-1); const last = v?.decisions.filter((d) => d.decision === "APPROVED").at(-1); return (
                <tr key={r.id} className="align-top">
                  <td className="px-4 py-3"><Link href={`/orders/${r.id}`} className="font-bold hover:underline">{r.title}</Link><span className="block font-mono text-xs text-mute">{r.id}</span></td>
                  <td className="px-4 py-3">{cust(r)}</td>
                  <td className="px-4 py-3 text-[13px]">{v ? <><b>v{v.n}</b> by {last?.onBehalfOf ?? last?.byName}<span className="block text-mute">{last && fmtDateTime(last.at)}</span></> : lv ? <><b>v{lv.n}</b> awaiting a decision</> : "No proof yet"}</td>
                  <td className="px-4 py-3"><div className="flex max-w-[260px] flex-wrap gap-1">{(r.processes ?? []).length ? r.processes!.map((p) => <span key={p} className="rounded-md bg-plate px-2 py-0.5 text-xs font-semibold">{p}</span>) : <span className="text-mute">Not set</span>}</div></td>
                  <td className="px-4 py-3">{r.flag?.status === "ACKED" ? <><Chip tone="green">Delivered</Chip><span className="mt-1 block font-mono text-xs text-mute">{r.flag.ref}</span></> : r.flag ? <><Chip tone="magenta">Not delivered</Chip><span className="mt-1 block max-w-[220px] text-xs text-magenta">{r.flag.attempts} {r.flag.attempts === 1 ? "try" : "tries"}. {r.flag.error}</span></> : <Chip tone="yellow">With customer</Chip>}</td>
                  <td className="px-4 py-3"><div className="flex justify-end gap-1.5">
                    {r.flag && <Btn size="sm" onClick={() => setView(r)}><Send size={14} />Message</Btn>}
                    {r.flag && r.flag.status !== "ACKED" && <Btn size="sm" v="primary" onClick={() => report(act(retryFlag, { id: r.id }), `Approval for ${r.title} delivered.`)}><RefreshCw size={14} />Resend</Btn>}
                  </div></td>
                </tr>); })}
            </tbody>
          </table>
        )}
      </Panel>
      <p className="mt-3 flex items-start gap-2 px-1 text-sm text-mute"><TriangleAlert size={16} className="mt-0.5 shrink-0" />The delivery to Lumen Press's server is simulated in this mock-up. In production it is one signed call to their existing system, which then updates ERP.</p>

      <Modal wide open={!!view} onClose={() => setView(null)} title="Message sent to Lumen Press's system" sub={view ? `${view.title} · ${view.id}` : ""}>
        <pre className="scroll-thin max-h-[52dvh] overflow-auto rounded-xl bg-ink p-4 font-mono text-[12.5px] leading-relaxed text-[#cfe9f5]">{payload}</pre>
        <p className="mt-3 text-sm text-mute">It carries the approved file's fingerprint, who approved it, and the process list, so planning can start from one place.</p>
        <div className="mt-4 flex justify-end gap-2"><Btn onClick={() => setView(null)}>Close</Btn><Btn v="primary" onClick={async () => toast((await copyText(payload)) ? "Message copied." : "Copy was blocked by the browser. Select the text and copy it instead.", "ok")}><Copy size={15} />Copy message</Btn></div>
      </Modal>
    </>
  );
}
