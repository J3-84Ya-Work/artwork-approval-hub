"use client";
import { useState } from "react";
import { approvedVersion, cancel, hold, mapItem, PROD_CHECKS, provideInfo, registerArtifact, registerProof, requestInfo, resume, startPrepress } from "@/lib/engine";
import { can } from "@/lib/perm";
import { actionHref } from "@/lib/select";
import { act, useApp } from "@/lib/store";
import type { Request } from "@/lib/types";
import { DropZone, type Picked } from "./DropZone";
import { AddItemModal } from "./Quick";
import { Btn, Checkbox, Field, LinkBtn, Modal, Notice, Select, Input, Textarea, report } from "./ui";

type M = null | "map" | "info" | "reply" | "proof" | "press" | "hold" | "cancel";

export function ActionBar({ r }: { r: Request }) {
  const app = useApp();
  const [m, setM] = useState<M>(null);
  if (!app) return null;
  const { user } = app;
  const close = () => setM(null);
  const s = r.status;
  const btns: React.ReactNode[] = [];

  if (user.role === "CUSTOMER" && s === "NEEDS_INFORMATION") btns.push(<Btn key="reply" v="primary" onClick={() => setM("reply")}>Reply to sales</Btn>);
  if (user.role === "CUSTOMER" && s === "CUSTOMER_APPROVAL_PENDING") btns.push(<LinkBtn key="rev" v="primary" href={actionHref(r)}>Review proof v{r.versions.at(-1)?.n}</LinkBtn>);
  if (can(user, "item:map") && ["ITEM_MAPPING_PENDING", "NEEDS_INFORMATION", "PREPRESS_QUEUED"].includes(s)) btns.push(<Btn key="map" v={r.itemCode ? "secondary" : "primary"} onClick={() => setM("map")}>{r.itemCode ? "Change item code" : "Map ERP item"}</Btn>);
  if (can(user, "request:triage") && ["ITEM_MAPPING_PENDING", "PREPRESS_QUEUED"].includes(s)) btns.push(<Btn key="info" onClick={() => setM("info")}>Ask customer a question</Btn>);
  if (can(user, "proof:register") && ["PREPRESS_QUEUED", "CHANGES_REQUESTED", "CUSTOMER_REJECTED"].includes(s))
    btns.push(<Btn key="start" v="primary" onClick={() => report(act(startPrepress, { id: r.id }), "Prepress started.")}>{r.versions.length ? "Start revision" : "Start prepress"}</Btn>);
  if (can(user, "proof:register") && s === "PREPRESS_IN_PROGRESS") btns.push(<Btn key="proof" v="primary" onClick={() => setM("proof")}>Register proof v{r.versions.length + 1}</Btn>);
  if (can(user, "proof:register") && ["INTERNAL_QA_REVIEW", "CUSTOMER_APPROVAL_PENDING"].includes(s)) btns.push(<Btn key="reissue" onClick={() => setM("proof")}>Issue v{r.versions.length + 1}</Btn>);
  if (can(user, "artifact:register") && ["PRODUCTION_PREPARATION", "PRODUCTION_RELEASE_REVIEW"].includes(s) && user.role !== "SERVICE") btns.push(<Btn key="press" v={s === "PRODUCTION_PREPARATION" ? "primary" : "secondary"} onClick={() => setM("press")}>Add press file</Btn>);
  if (user.role === "QA" && s === "INTERNAL_QA_REVIEW") btns.push(<LinkBtn key="qa" v="primary" href={actionHref(r)}>Open QA checklist</LinkBtn>);
  if (can(user, "release:authorize") && s === "PRODUCTION_RELEASE_REVIEW") btns.push(<LinkBtn key="rel" v="primary" href={`/release?id=${r.id}`}>Review release</LinkBtn>);
  if (can(user, "request:triage") && s === "ON_HOLD") btns.push(<Btn key="res" v="primary" onClick={() => report(act(resume, { id: r.id }), "Order resumed.")}>Resume</Btn>);
  if (can(user, "request:triage") && !["ON_HOLD", "CANCELLED", "PRODUCTION_RELEASED"].includes(s)) btns.push(<Btn key="hold" v="ghost" onClick={() => setM("hold")}>Put on hold</Btn>, <Btn key="can" v="ghost" className="text-magenta" onClick={() => setM("cancel")}>Cancel</Btn>);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">{btns}</div>
      <MapModal r={r} open={m === "map"} onClose={close} />
      <TextModal open={m === "info"} onClose={close} title="Ask the customer a question" sub="They are notified by email and see it on the order. The order pauses until they reply." label="Your question" cta="Send question" placeholder="Which varnish finish should the gold area use?" run={(t) => act(requestInfo, { id: r.id, message: t })} done="Question sent." />
      <TextModal open={m === "reply"} onClose={close} title="Reply to sales" sub={r.infoRequest ? `They asked: “${r.infoRequest}”` : undefined} label="Your answer" cta="Send reply" run={(t) => act(provideInfo, { id: r.id, message: t })} done="Reply sent." />
      <TextModal open={m === "hold"} onClose={close} title="Put this order on hold" sub="Deadlines stop being chased while it is on hold. Nothing is deleted." label="Reason" cta="Put on hold" run={(t) => act(hold, { id: r.id, reason: t })} done="Order on hold." />
      <TextModal open={m === "cancel"} onClose={close} title="Cancel this order" sub="History and files stay on record. This cannot be undone." label="Reason" cta="Cancel order" danger run={(t) => act(cancel, { id: r.id, reason: t })} done="Order cancelled." />
      <ProofModal r={r} open={m === "proof"} onClose={close} />
      <PressModal r={r} open={m === "press"} onClose={close} />
    </>
  );
}

function TextModal({ open, onClose, title, sub, label, cta, placeholder, run, done, danger }: { open: boolean; onClose: () => void; title: string; sub?: string; label: string; cta: string; placeholder?: string; run: (t: string) => { ok: boolean; error?: string }; done: string; danger?: boolean }) {
  const [t, setT] = useState("");
  return (
    <Modal open={open} onClose={onClose} title={title} sub={sub}>
      <Field label={label}>{(id) => <Textarea id={id} value={t} onChange={(e) => setT(e.target.value)} placeholder={placeholder} autoFocus />}</Field>
      <div className="mt-5 flex justify-end gap-2"><Btn onClick={onClose}>Back</Btn><Btn v={danger ? "danger" : "primary"} onClick={() => { if (report(run(t), done)) { setT(""); onClose(); } }}>{cta}</Btn></div>
    </Modal>
  );
}

function MapModal({ r, open, onClose }: { r: Request; open: boolean; onClose: () => void }) {
  const app = useApp(); const [code, setCode] = useState(""); const [im, setIm] = useState<string | null>(null);
  if (!app) return null;
  const items = app.db.items.filter((i) => i.customerId === r.customerId);
  const w = r.product.toLowerCase().split(" ")[0];
  const similar = items.filter((i) => i.description.toLowerCase().includes(w));
  const pick = code || r.itemCode || (similar.length === 1 ? similar[0].code : "");
  return (
    <>
    <Modal open={open} onClose={onClose} title="Map the item code" sub="Pick from the item list. Only this customer’s items are listed.">
      {similar.length > 1 && <div className="mb-4"><Notice tone="yellow" title={`${similar.length} items look like “${r.product}”`}>Check pack size and variant before choosing. One artwork can serve several items, but each mapping is recorded.</Notice></div>}
      <Field label="Item">{(id) => (
        <Select id={id} value={pick} create={{ label: "item code", onCreate: (t) => setIm(t) }} onChange={(e) => setCode(e.target.value)}>
          <option value="">Choose an item…</option>
          {items.map((i) => <option key={i.code} value={i.code}>{i.code} — {i.description}</option>)}
        </Select>
      )}</Field>
      <p className="mt-2 text-xs text-mute">Customer reference on order: <span className="font-mono">{r.customerRef ?? "none"}</span></p>
      <div className="mt-5 flex justify-end gap-2"><Btn onClick={onClose}>Back</Btn><Btn v="primary" disabled={!pick} onClick={() => { if (report(act(mapItem, { id: r.id, code: pick }), `Mapped to ${pick}.`)) onClose(); }}>Map item</Btn></div>
    </Modal>
    <AddItemModal open={im !== null} typed={im ?? ""} customerId={r.customerId} customerName={app.db.customers.find((c) => c.id === r.customerId)?.name ?? ""} onClose={() => setIm(null)} onCreated={(c) => setCode(c)} />
    </>
  );
}

export function ProofModal({ r, open, onClose }: { r: Request; open: boolean; onClose: () => void }) {
  const [file, setFile] = useState<Picked[]>([]); const [sum, setSum] = useState(""); const [src, setSrc] = useState<"PREPFLOW" | "UPLOAD">("PREPFLOW"); const [job, setJob] = useState("");
  const n = r.versions.length + 1;
  const go = () => {
    if (!file[0]) return report({ ok: false, error: "Add the proof file first." }, "");
    const res = act(registerProof, { id: r.id, file: file[0], summary: sum || (n === 1 ? "First proof from the supplied brief" : ""), source: src, prepflowJobId: src === "PREPFLOW" ? job || undefined : undefined });
    if (report(res, `v${n} registered and sent to QA.`)) { setFile([]); setSum(""); onClose(); }
  };
  return (
    <Modal open={open} onClose={onClose} wide title={`Register proof v${n}`} sub="The exact bytes are fingerprinted and locked as an immutable version. Any earlier version becomes superseded.">
      <div className="grid gap-4">
        <DropZone files={file} onChange={setFile} sampleName={`${r.product.replace(/\s+/g, "_")}_proof_v${n}.pdf`} label="Drop the proof PDF here" />
        <Field label="What changed in this version?" hint={n === 1 ? "Optional for the first proof." : "Required. The customer sees this summary."}>{(id) => <Textarea id={id} value={sum} onChange={(e) => setSum(e.target.value)} placeholder="Added net weight statement to the front panel" />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Where did it come from?">{(id) => <Select id={id} value={src} onChange={(e) => setSrc(e.target.value as "PREPFLOW" | "UPLOAD")}><option value="PREPFLOW">PrepFlow output</option><option value="UPLOAD">Manual upload</option></Select>}</Field>
          {src === "PREPFLOW" && <Field label="PrepFlow job ID" hint="Optional.">{(id) => <Input id={id} value={job} onChange={(e) => setJob(e.target.value)} placeholder="PF-JOB-1234" />}</Field>}
        </div>
      </div>
      <div className="mt-5 flex justify-end gap-2"><Btn onClick={onClose}>Back</Btn><Btn v="primary" onClick={go}>Register and send to QA</Btn></div>
    </Modal>
  );
}

function PressModal({ r, open, onClose }: { r: Request; open: boolean; onClose: () => void }) {
  const [file, setFile] = useState<Picked[]>([]); const [tf, setTf] = useState("PrepFlow · Print-ready PDF/X-4 + step & repeat"); const [job, setJob] = useState("");
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const av = approvedVersion(r);
  const go = () => {
    if (!file[0]) return report({ ok: false, error: "Add the press file first." }, "");
    if (report(act(registerArtifact, { id: r.id, file: file[0], transform: tf, prepflowJobId: job || undefined, checks }), "Press file registered. Ready for release review.")) { setFile([]); setChecks({}); onClose(); }
  };
  return (
    <Modal open={open} onClose={onClose} wide title="Add the press-ready file" sub={av ? `Linked by hash to the approved proof v${av.n}. It will usually be a different file from the proof, and that is expected.` : undefined}>
      <div className="grid gap-4">
        <DropZone files={file} onChange={setFile} sampleName={`${r.product.replace(/\s+/g, "_")}_PRESS_PDFX4.pdf`} label="Drop the press-ready file here" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Workflow that produced it">{(id) => <Input id={id} value={tf} onChange={(e) => setTf(e.target.value)} />}</Field>
          <Field label="PrepFlow job ID" hint="Optional.">{(id) => <Input id={id} value={job} onChange={(e) => setJob(e.target.value)} />}</Field>
        </div>
        <fieldset className="grid gap-2"><legend className="mb-1 text-[13px] font-semibold">Technical checks</legend>
          {PROD_CHECKS.map((c) => (<Checkbox key={c} checked={!!checks[c]} onChange={(v) => setChecks({ ...checks, [c]: v })}>{c}</Checkbox>))}
        </fieldset>
      </div>
      <div className="mt-5 flex justify-end gap-2"><Btn onClick={onClose}>Back</Btn><Btn v="primary" onClick={go}>Register press file</Btn></div>
    </Modal>
  );
}
