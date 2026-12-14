"use client";
import { Database, Mail, Repeat2, Workflow, Paperclip } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Btn, Chip, Empty, PageHead, Panel, SectionTitle, Select, report, Notice } from "@/components/ui";
import { prepflowIngest, resolveEvent, erpSync, settleEvent } from "@/lib/engine";
import { ago, fmtDateTime, short } from "@/lib/format";
import { can } from "@/lib/perm";
import { sha256 } from "@/lib/sha256";
import { act, useApp } from "@/lib/store";
import type { IntegrationEvent } from "@/lib/types";
import type { Tone } from "@/lib/select";

const TONE: Record<IntegrationEvent["status"], [Tone, string]> = {
  ASSOCIATED: ["green", "Imported"], RESOLVED: ["green", "Matched by a person"], QUARANTINED: ["yellow", "Held for matching"], DUPLICATE: ["ink", "Duplicate ignored"], INCOMPLETE: ["cyan", "Still being written"],
};
const rnd = () => Math.random().toString(36).slice(2, 8);

export default function Integrations() {
  const app = useApp();
  const [job, setJob] = useState(""); const [kind, setKind] = useState<"CUSTOMER_PROOF_PDF" | "PRODUCTION_PDF">("CUSTOMER_PROOF_PDF");
  const [pick, setPick] = useState<Record<string, string>>({});
  if (!app) return null;
  const { db, user } = app;
  if (!can(user, "integration:view")) return <Panel><Empty title="Not available for your role" body="Integration health is visible to prepress, QA and admins." /></Panel>;
  const open = db.requests.filter((r) => r.itemCode && (kind === "CUSTOMER_PROOF_PDF" ? r.status === "PREPRESS_IN_PROGRESS" : ["PRODUCTION_PREPARATION", "PRODUCTION_RELEASE_REVIEW"].includes(r.status)));
  const target = open.find((r) => r.id === job) ?? open[0];
  const inProg = db.requests.filter((r) => r.status === "PREPRESS_IN_PROGRESS");
  const mk = (over: Partial<IntegrationEvent> = {}, unknown = false) => {
    const id = rnd(); const name = `${(target?.product ?? "Unmatched").replace(/\s+/g, "_")}_${kind === "CUSTOMER_PROOF_PDF" ? "proof" : "PRESS"}_${id}.pdf`;
    return { externalEventId: `evt-${id}`, externalJobId: `PF-JOB-${1300 + Math.floor(Math.random() * 600)}`, erpItemCode: unknown ? "UNKNOWN-001" : target?.itemCode ?? "UNKNOWN-001", fileType: kind, filename: name, size: 2_000_000 + Math.floor(Math.random() * 5_000_000), sha256: sha256(`prepflow:${id}`), revisionHint: "R0" + (1 + (target?.versions.length ?? 0)), ...over };
  };
  const last = db.events.find((e) => e.status !== "DUPLICATE");
  const ok = can(user, "proof:register");

  return (
    <>
      <PageHead title="Integrations" sub="PrepFlow and Lumen Press's own system are simulated in this mock-up. The behaviour is real: events are idempotent, half-written files wait, and uncertain matches go to a person." />
      <Notice tone="yellow" title="No live connection" icon={<Workflow size={18} />}>Which PrepFlow interface is available (API, hot folder, JDF) and how Lumen Press's system receives the approval flag must be confirmed on the client’s side first. The adapters here are the contract the real ones must meet.</Notice>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <Panel className="p-5">
          <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-lg bg-cyan-soft text-cyan"><Workflow size={20} /></span><div><h2 className="font-bold">PrepFlow connector</h2><p className="text-sm text-mute">Mock adapter · {db.events.length} events seen</p></div><Chip tone="green" className="ml-auto">Healthy</Chip></div>
          <p className="mt-4 text-sm font-semibold">Simulate PrepFlow output</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <Select aria-label="File type" value={kind} onChange={(e) => { setKind(e.target.value as typeof kind); setJob(""); }}><option value="CUSTOMER_PROOF_PDF">Customer proof PDF</option><option value="PRODUCTION_PDF">Press-ready PDF</option></Select>
            <Select aria-label="Job" value={target?.id ?? ""} onChange={(e) => setJob(e.target.value)}>{open.length ? open.map((r) => <option key={r.id} value={r.id}>{r.itemCode} — {r.product}</option>) : <option value="">No job waiting for this file type</option>}</Select>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn v="primary" size="sm" disabled={!target} onClick={() => report(act(prepflowIngest, mk()), "PrepFlow output received.")}>Drop a finished output</Btn>
            <Btn size="sm" disabled={!last} onClick={() => last && report(act(prepflowIngest, { externalEventId: last.externalEventId, externalJobId: last.externalJobId, erpItemCode: last.erpItemCode, fileType: last.fileType, filename: last.filename, size: last.size, sha256: last.sha256, revisionHint: last.revisionHint }), "Same event sent again.")}><Repeat2 size={15} />Replay last event</Btn>
            <Btn size="sm" disabled={!target} onClick={() => report(act((d, c, a) => prepflowIngest(d, c, a, { incomplete: true }), mk()), "File still being written.")}>Drop a half-written file</Btn>
            <Btn size="sm" onClick={() => report(act(prepflowIngest, mk({}, true)), "Output with an unknown item code received.")}>Unknown item code</Btn>
          </div>
        </Panel>
        <Panel className="p-5">
          <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-lg bg-violet-soft text-violet"><Database size={20} /></span><div><h2 className="font-bold">Item list</h2><p className="text-sm text-mute">Mock · {db.items.length} items, {db.customers.length} customers</p></div><Chip tone={db.erp.status === "OK" ? "green" : "yellow"} className="ml-auto">{db.erp.status === "OK" ? "In sync" : "Stale"}</Chip></div>
          <p className="mt-4 text-sm text-ink-3">Last refreshed {ago(db.erp.lastSync)}. We agreed to keep this system independent of ERP: items arrive with the XML Lumen Press drops in, and the only thing sent back is the approval flag.</p>
          <div className="mt-3"><Btn size="sm" onClick={() => report(act(erpSync, undefined), "Item list refreshed (simulated).")}>Refresh the list</Btn></div>
          <div className="mt-4 max-h-36 overflow-auto rounded-lg ring-1 ring-line scroll-thin"><table className="w-full text-left text-xs"><tbody className="divide-y divide-line-2">{db.items.slice(0, 8).map((i) => <tr key={i.code}><td className="px-3 py-1.5 font-mono">{i.code}</td><td className="px-3 py-1.5">{i.description}</td></tr>)}</tbody></table></div>
        </Panel>
      </div>

      <section className="mt-8">
        <SectionTitle>PrepFlow event log</SectionTitle>
        <Panel className="overflow-x-auto scroll-thin">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-line bg-plate/60 text-[13px] text-mute"><tr>{["Received", "File", "Item code", "Result", "Order"].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line-2">
              {db.events.slice(0, 14).map((e) => (
                <tr key={e.id} className="align-top">
                  <td className="px-4 py-3 whitespace-nowrap text-mute">{fmtDateTime(e.at)}</td>
                  <td className="px-4 py-3"><b className="block max-w-[280px] truncate">{e.filename}</b><span className="font-mono text-xs text-mute">{e.externalEventId} · {short(e.sha256, 8)}</span></td>
                  <td className="px-4 py-3 font-mono text-xs">{e.erpItemCode}</td>
                  <td className="max-w-[300px] px-4 py-3"><Chip tone={TONE[e.status][0]}>{TONE[e.status][1]}</Chip><p className="mt-1 text-xs text-mute">{e.note}</p>
                    {e.status === "QUARANTINED" && (
                      <div className="mt-2 flex flex-wrap gap-2"><Select aria-label="Match to order" className="h-8 w-52 text-xs" value={pick[e.id] ?? ""} onChange={(x) => setPick({ ...pick, [e.id]: x.target.value })} disabled={!ok}><option value="">Match to an order…</option>{inProg.map((r) => <option key={r.id} value={r.id}>{r.id} · {r.title}</option>)}</Select>
                        <Btn size="sm" v="primary" disabled={!ok || !pick[e.id]} onClick={() => report(act(resolveEvent, { eventId: e.id, requestId: pick[e.id] }), "Attached. v1 registered and sent to QA.")}>Attach</Btn></div>
                    )}
                    {e.status === "INCOMPLETE" && <Btn size="sm" className="mt-2" onClick={() => report(act(settleEvent, { eventId: e.id }), "File settled and imported.")}>File is complete</Btn>}
                  </td>
                  <td className="px-4 py-3">{e.requestId ? <Link href={`/orders/${e.requestId}`} className="font-mono text-xs text-cyan hover:underline">{e.requestId}</Link> : <span className="text-mute">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </section>

      <section className="mt-8">
        <SectionTitle>Outbox <span className="text-sm font-medium text-mute">· simulated email, de-duplicated</span></SectionTitle>
        <Panel>
          <ul className="divide-y divide-line-2">
            {[...db.mail].sort((x, y) => y.at.localeCompare(x.at)).slice(0, 20).map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm"><Mail size={16} className={m.channel === "WHATSAPP" || m.channel === "GROUP" ? "text-green" : "text-mute"} /><span className="min-w-0 flex-1"><b>{m.subject}</b><span className="block text-xs text-mute">{m.channel === "WHATSAPP" ? "WhatsApp" : m.channel === "GROUP" ? "WhatsApp group (bridge)" : "Email"} to {m.to}</span></span>
                {m.attach && <span className="inline-flex items-center gap-1 rounded-md bg-plate px-2 py-0.5 text-xs font-semibold"><Paperclip size={12} />{m.attach.name}</span>}{m.link && <Link href={m.link} className="text-xs font-semibold text-cyan hover:underline">Review link</Link>}{m.requestId && <Link href={`/orders/${m.requestId}`} className="font-mono text-xs text-cyan hover:underline">{m.requestId}</Link>}<span className="text-xs text-mute">{ago(m.at)}</span></li>
            ))}
          </ul>
        </Panel>
      </section>
    </>
  );
}
