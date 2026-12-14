"use client";
import { FileCode2, FolderCheck, FolderInput } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { DropZone, type Picked } from "@/components/DropZone";
import { Btn, Chip, Empty, Notice, PageHead, Panel, Segmented, Textarea, report, toast } from "@/components/ui";
import { createRequest, dropForApproval } from "@/lib/engine";
import { bytes, fmtDateTime, short } from "@/lib/format";
import { can, isInternal } from "@/lib/perm";
import { act, useApp } from "@/lib/store";
import { PROCESSES } from "@/lib/processes";
import { parseJobs, SAMPLE_XML, type XmlJob } from "@/lib/xml";

const NA = "To be confirmed";
type Tab = "xml" | "approval" | "approved";

export default function Folders() {
  const app = useApp(); const [tab, setTab] = useState<Tab>("xml"); const [xml, setXml] = useState(""); const [jobs, setJobs] = useState<XmlJob[] | null>(null); const [files, setFiles] = useState<Picked[]>([]);
  const pick = useRef<HTMLInputElement>(null);
  if (!app) return null;
  const { db, user } = app; const now = new Date();
  if (!isInternal(user)) return <Panel><Empty title="Not available for your role" /></Panel>;
  const maker = can(user, "request:create") || can(user, "proof:register"); const prepress = user.role === "PREPRESS";
  const read = (text: string) => { const r = parseJobs(text, db.customers, now, [...PROCESSES, ...(db.lists?.steps ?? [])]); setJobs(r.jobs); if (r.error) toast(r.error, "err"); };
  const sample = () => { const t = SAMPLE_XML.replace("{{DUE}}", new Date(now.getTime() + 10 * 864e5).toISOString().slice(0, 10)); setXml(t); read(t); };
  const create = () => {
    let made = 0; const todo = (jobs ?? []).filter((j) => !j.problems.length);
    for (const j of todo) if (act(createRequest, { quick: true, customerId: j.customerId!, title: j.title, brand: j.customer, product: j.product, itemCode: j.itemCode, processes: j.processes, due: new Date(`${j.due}T12:00:00+05:30`).toISOString(), priority: j.urgent ? "URGENT" : "NORMAL", spec: { size: NA, substrate: NA, process: NA, colors: NA, finish: NA, netContent: NA, barcode: NA, notes: "" }, sources: [] }).ok) made++;
    report({ ok: made > 0, error: "No orders were created." }, `${made} order${made === 1 ? "" : "s"} created and waiting in the prepress queue.`);
    if (made) { setJobs(null); setXml(""); }
  };
  const drop = (f: Picked) => { if (report(act(dropForApproval, { file: f }), `${f.name} picked up. The prepress lead checks it next.`)) setFiles((x) => x.filter((y) => y.sha256 !== f.sha256)); };
  const approved = db.requests.flatMap((r) => { const v = r.versions.find((x) => x.status === "APPROVED" && !x.supersededBy); return v ? [{ r, v, at: v.decisions.filter((d) => d.decision === "APPROVED").at(-1)?.at ?? v.createdAt }] : []; }).sort((a, b) => b.at.localeCompare(a.at));
  const picked = db.audit.filter((e) => e.action === "FOLDER_PICKED").slice(-6).reverse();
  const ok = (jobs ?? []).filter((j) => !j.problems.length).length;

  return (
    <>
      <PageHead title="Folders" sub="The three folders Lumen Press's automation already uses. New jobs arrive as XML, finished proofs go in For Approval, and approved work comes out in Approved." />
      <div className="mb-4"><Segmented label="Folders" value={tab} onChange={setTab} options={[{ id: "xml", label: "New jobs (XML)" }, { id: "approval", label: "For Approval", count: picked.length || undefined }, { id: "approved", label: "Approved", count: approved.length }]} /></div>

      {tab === "xml" && (
        <div className="grid gap-5">
          <Panel className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="flex items-center gap-2 text-[17px] font-bold"><FileCode2 size={19} className="text-cyan" />Create orders from XML</h2><p className="mt-0.5 text-sm text-mute">Paste the XML from Lumen Press's automation, or choose the file. Each job becomes an order in the prepress queue, with no typing.</p></div>
              <div className="flex flex-wrap gap-2"><Btn onClick={sample}>Use sample XML</Btn><Btn onClick={() => pick.current?.click()}>Choose XML file</Btn><input ref={pick} type="file" accept=".xml,text/xml" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) { const t = await f.text(); setXml(t); read(t); } e.target.value = ""; }} /></div></div>
            <Textarea aria-label="Job XML" className="mt-4 min-h-44 font-mono text-[13px]" value={xml} onChange={(e) => { setXml(e.target.value); setJobs(null); }} placeholder="<ArtworkJob> … </ArtworkJob>" />
            <div className="mt-3 flex justify-end"><Btn disabled={!xml.trim()} onClick={() => read(xml)}>Read the XML</Btn></div>
          </Panel>
          {jobs && (
            <Panel className="overflow-x-auto scroll-thin">
              <table className="w-full min-w-[760px] text-left text-sm"><thead className="border-b border-line bg-plate/60 text-[13px] text-mute"><tr>{["Job", "Customer", "Needed by", "Steps after printing", "Check"].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
                <tbody className="divide-y divide-line-2">{jobs.map((j, i) => (
                  <tr key={i} className="align-top"><td className="px-4 py-3"><b>{j.title || "No title"}</b>{j.urgent && <Chip tone="magenta" className="ml-2">Urgent</Chip>}<span className="block font-mono text-xs text-mute">{j.itemCode ?? "No item code"}</span></td><td className="px-4 py-3">{j.customer}</td><td className="px-4 py-3">{j.due}</td>
                    <td className="px-4 py-3"><div className="flex max-w-[260px] flex-wrap gap-1">{j.processes.map((p) => <span key={p} className="rounded-md bg-plate px-2 py-0.5 text-xs font-semibold">{p}</span>)}</div></td>
                    <td className="px-4 py-3">{j.problems.length ? <ul className="grid gap-1 text-[13px] text-magenta">{j.problems.map((p) => <li key={p}>{p}</li>)}</ul> : <Chip tone="green">Ready</Chip>}</td></tr>))}</tbody></table>
              <div className="flex items-center justify-between gap-3 border-t border-line-2 p-4"><span className="text-sm text-mute">{ok} of {jobs.length} ready. Jobs with a problem are skipped.</span><Btn v="primary" disabled={!ok || !maker} onClick={create}>Create {ok} order{ok === 1 ? "" : "s"}</Btn></div>
            </Panel>
          )}
        </div>
      )}

      {tab === "approval" && (
        <div className="grid gap-5">
          <Panel className="p-5">
            <h2 className="flex items-center gap-2 text-[17px] font-bold"><FolderInput size={19} className="text-cyan" />Drop a proof in For Approval</h2>
            <p className="mt-0.5 mb-4 text-sm text-mute">Name the file with the order number or item code, for example <span className="font-mono">KST-LBL-1_proof_v2.pdf</span>. We match it to the open order, fingerprint it and register the next version.</p>
            {!prepress && <div className="mb-4"><Notice tone="yellow" title="Prepress drops the files" icon={<FolderInput size={18} />}>You can watch the folder here. Files are dropped by the prepress operator who made them.</Notice></div>}
            <DropZone multiple files={files} onChange={setFiles} sampleName={`${db.requests.find((r) => r.status === "PREPRESS_QUEUED" && r.itemCode)?.itemCode ?? "ITEM-CODE"}_proof_v1.pdf`} label="Drop proofs here or choose from your computer" />
            {files.length > 0 && <ul className="mt-4 grid gap-2">{files.map((f) => <li key={f.sha256} className="flex flex-wrap items-center gap-3 rounded-lg bg-plate px-3 py-2 text-sm"><span className="min-w-0 flex-1"><b className="break-all">{f.name}</b><span className="block font-mono text-xs text-mute">{bytes(f.size)} · {short(f.sha256, 10)}</span></span><Btn size="sm" v="primary" disabled={!prepress} onClick={() => drop(f)}>Pick up</Btn></li>)}</ul>}
          </Panel>
          <section aria-label="Recent pick-ups"><h2 className="mb-2 text-[17px] font-bold">Recently picked up</h2><Panel>{picked.length === 0 ? <Empty title="Nothing picked up yet" body="Each file dropped in For Approval appears here with the order it matched." /> : <ul className="divide-y divide-line-2">{picked.map((e) => <li key={e.seq} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm"><span className="min-w-0 flex-1">{e.detail}<span className="block text-xs text-mute">{e.actorName} · {fmtDateTime(e.at)}</span></span>{e.requestId && <Link href={`/orders/${e.requestId}`} className="font-mono text-xs text-cyan hover:underline">{e.requestId}</Link>}</li>)}</ul>}</Panel></section>
        </div>
      )}

      {tab === "approved" && (
        <Panel>
          {approved.length === 0 ? <Empty title="Nothing approved yet" body="When the last approver signs, the approved file is placed here automatically and cannot be edited." /> : (
            <ul className="divide-y divide-line-2">{approved.map(({ r, v, at }) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5"><FolderCheck size={19} className="shrink-0 text-green" />
                <span className="min-w-0 flex-1"><Link href={`/orders/${r.id}`} className="font-mono text-[13px] font-semibold hover:underline">Approved/{db.customers.find((c) => c.id === r.customerId)?.name}/{r.id}/{v.filename}</Link><span className="block text-xs text-mute">v{v.n} · {bytes(v.size)} · approved {fmtDateTime(at)} · SHA-256 {short(v.sha256, 12)}</span></span>
                <Chip tone="green">Locked</Chip></li>))}</ul>
          )}
        </Panel>
      )}
    </>
  );
}
