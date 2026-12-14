"use client";
import { effortOf, fmtH, inr } from "@/lib/effort";
import { CircleCheck, CircleX, FileText, GitCompare, History, MessageSquare, PackageCheck, Pencil, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { ChainProgress, DueTag, FULFIL_OPTIONS, FulfilChip, PressLine, SlaTag, Thumb, VersionChip } from "@/components/bits";
import { ActionBar, ProofModal } from "@/components/RequestActions";
import { Avatar, Btn, Checkbox, Chip, Dropdown, Empty, Hash, LinkBtn, Modal, MultiSelect, Panel, PartyChip, Segmented, StatusChip, Textarea, report, toast } from "@/components/ui";
import { addComment, approvedVersion, logDenied, POST_STEPS, setFulfilment, setProcesses, startPrepress, tickPost } from "@/lib/engine";
import { sampleFirstProof } from "@/lib/demo";
import { NewVersion } from "@/components/NewVersion";
import { useList } from "@/lib/lists";
import { RETENTION_DAYS } from "@/lib/handoff";
import { PROCESSES, scanProcesses } from "@/lib/processes";
import { ago, bytes, cn, copyText, downloadText, fmtDate, fmtDateTime, short } from "@/lib/format";
import { receipt } from "@/lib/receipt";
import { can, isInternal } from "@/lib/perm";
import { ACTION_LABEL, nextFor, REFUSED, versionsFor, visibleRequests } from "@/lib/select";
import { act, useApp } from "@/lib/store";
import { chainOf, chainState, modeOf } from "@/lib/chain";
import type { Customer, DB, Request, Version } from "@/lib/types";

type Tab = "versions" | "discussion" | "files" | "history";

export default function RequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const app = useApp();
  const [tab, setTab] = useState<Tab>("versions");
  const r = app?.db.requests.find((x) => x.id === id);
  const allowed = app && r && visibleRequests(app.db, app.user).some((x) => x.id === id);
  const denied = !!app && !allowed;
  useEffect(() => { if (denied) act(logDenied, { id }); }, [denied, id]);
  if (!app) return null;
  const { db, user } = app;
  if (!r || !allowed) {
    return <Panel><Empty title="Order not found" body="It does not exist, or it belongs to another company. If you followed a link, ask the sender to check it. This attempt has been recorded." action={<LinkBtn href="/orders">Back to requests</LinkBtn>} /></Panel>;
  }
  const na = nextFor(user, r);
  const vs = versionsFor(user, r);
  const cust = db.customers.find((c) => c.id === r.customerId)!;
  const internal = isInternal(user);
  const sales = db.users.find((u) => u.id === r.ownerId); const pp = db.users.find((u) => u.id === r.assigneeId);
  const comments = r.comments.filter((c) => internal || !c.internal);
  const done = r.status === "PRODUCTION_RELEASED" || r.status === "CANCELLED";

  return (
    <>
      <nav className="mb-3 text-sm text-mute"><Link href="/orders" className="font-semibold hover:text-ink hover:underline">Orders</Link> <span aria-hidden>/</span> <span className="font-mono">{r.id}</span></nav>
      <header className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[28px] leading-tight font-extrabold tracking-tight">{r.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-mute">
            <StatusChip s={r.status} /><FulfilChip r={r} />{r.priority === "URGENT" && <Chip tone="magenta">Urgent</Chip>}
            {internal && <span className="font-semibold text-ink-3">{cust.name}</span>}
            {r.itemCode ? <span className="font-mono text-ink-3">{r.itemCode}</span> : internal && <Chip tone="yellow">No item code yet</Chip>}
            {r.source === "EMAIL" && internal && <Chip tone="violet">Via email</Chip>}<SlaTag r={r} />
            <DueTag iso={r.due} done={r.status === "PRODUCTION_RELEASED"} />
          </div>
        </div>
        <ActionBar r={r} />
      </header>

      {internal && approvedVersion(r) && r.status !== "PRODUCTION_RELEASED" && (
        <Panel className="mb-5 p-4 sm:p-5" aria-label="Prepress steps after approval">
          <h2 className="text-[15px] font-bold">Prepress steps after approval</h2><p className="mb-3 text-sm text-mute">Tick each one as it is done. Production release comes after these.</p>
          <div className="grid gap-3 sm:grid-cols-3">{POST_STEPS.map((st) => { const d = r.post?.[st]; return (
            <Checkbox key={st} checked={!!d} disabled={!can(user, "proof:register")} onChange={(v) => report(act(tickPost, { id: r.id, step: st, on: v }), v ? `${st}: done.` : `${st}: reopened.`)} hint={d ? `${d.byName} · ${fmtDate(d.at)}` : undefined}><b>{st}</b></Checkbox>); })}</div>
        </Panel>
      )}
      {/* who must act */}
      <Panel className={cn("mb-5 flex flex-wrap items-center gap-4 p-4 sm:p-5", !done && na.party === "CUSTOMER" ? "bg-yellow-soft/60 ring-yellow/50" : "")}>
        <div className="min-w-[240px] flex-1">
          <p className="text-[13px] font-semibold text-mute">{done ? "Status" : "Next move"}</p>
          <p className="mt-0.5 text-lg font-bold tracking-tight">{na.label}</p>
          {r.status === "NEEDS_INFORMATION" && r.infoRequest && <p className="mt-1 text-sm text-ink-3">“{r.infoRequest}”</p>}
        </div>
        {!done && <div className="flex items-center gap-2 text-sm"><span className="text-mute">Waiting on</span><PartyChip p={na.party} /><span className="text-mute">since {ago(r.statusSince)}</span></div>}
      </Panel>
      <Panel className="mb-6 px-4 py-5 sm:px-8"><PressLine r={r} /></Panel>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          <div className="mb-4"><Segmented<Tab> label="Order sections" value={tab} onChange={setTab} options={[
            { id: "versions", label: "Versions", count: vs.length },
            { id: "discussion", label: "Discussion", count: comments.length },
            { id: "files", label: "Files" },
            ...(internal ? [{ id: "history" as const, label: "History" }] : []),
          ]} /></div>
          {tab === "versions" && <Versions r={r} db={db} vs={vs} internal={internal} />}
          {tab === "discussion" && <Discussion r={r} comments={comments} internal={internal} />}
          {tab === "files" && <Files r={r} db={db} internal={internal} />}
          {tab === "history" && <HistoryTab r={r} db={db} />}
        </div>

        <aside className="grid content-start gap-4">
          <Panel className="p-5">
            <h2 className="mb-3 text-[15px] font-bold">Details</h2>
            <dl className="grid gap-3 text-sm">
              {(internal ? [
                ["Customer", cust.name],
                ["Item code", r.itemCode ? `${r.itemCode} (${r.itemSource === "SAP_MOCK" ? "from the item list" : "entered by hand"})` : r.customerRef ? `Not mapped · customer ref ${r.customerRef}` : "Not mapped"],
                ["Sales owner", sales?.name ?? "Unassigned"], ["Prepress", pp?.name ?? "Not picked up"],
                ["Customer PO", r.poRef ?? "None"], ["Created", fmtDate(r.createdAt)], ["Needed by", fmtDate(r.due)],
                ["Approvals", approvalLine(cust)],
                ["Processes", (r.processes ?? []).join(", ") || "Not set"],
                ["Prepress time", effortLine(r)],
                ["Hand-off", handoffLine(r)],
                ...(approvedVersion(r) ? [["Cloud copy until", fmtDate(new Date(Date.parse(approvedVersion(r)!.decisions.at(-1)!.at) + RETENTION_DAYS * 864e5).toISOString())]] : []),
              ] : [
                ["Company", cust.name], ["Item code", r.itemCode ?? "Being confirmed"], ["Your contact", sales?.name ?? "Your account manager"],
                ["Your PO", r.poRef ?? "None"], ["Ordered", fmtDate(r.createdAt)], ["Needed by", fmtDate(r.due)],
                ["Approvals", approvalLine(cust)], ["After printing", (r.processes ?? []).join(", ") || "None listed"],
              ]).map(([k, v]) => <div key={k} className="grid grid-cols-[96px_1fr] gap-2"><dt className="text-mute">{k}</dt><dd className="font-semibold break-words">{v}</dd></div>)}
            </dl>
            {internal && r.status === "PRODUCTION_RELEASED" && (can(user, "release:download") || can(user, "admin:view")) && (
              <div className="mt-4 grid gap-1.5"><span className="text-[13px] font-semibold">Production status</span><Dropdown aria-label="Production status" value={r.fulfil ?? "IN_PRODUCTION"} searchable={false} options={FULFIL_OPTIONS} onChange={(v) => report(act(setFulfilment, { id: r.id, state: v as "IN_PRODUCTION" }), "Production status updated. The customer is told.")} /></div>
            )}
            {internal && !approvedVersion(r) && (can(user, "proof:register") || can(user, "request:triage") || can(user, "qa:review")) && <ProcessesEditor r={r} />}
          </Panel>
          <Panel className="p-5">
            <h2 className="mb-3 text-[15px] font-bold">Specification</h2>
            <dl className="grid gap-3 text-sm">
              {([["Size", r.spec.size], ["Material", r.spec.substrate], ["Process", r.spec.process], ["Colours", r.spec.colors], ["Finish", r.spec.finish], ["Net content", r.spec.netContent], ["Barcode", r.spec.barcode]] as const).map(([k, v]) => (
                <div key={k} className="grid grid-cols-[96px_1fr] gap-2"><dt className="text-mute">{k}</dt><dd className="font-semibold break-words">{v}</dd></div>
              ))}
              {r.spec.notes && <div className="rounded-lg bg-plate p-3 text-[13px]">{r.spec.notes}</div>}
            </dl>
          </Panel>
        </aside>
      </div>
    </>
  );
}

// ───────── tabs ─────────
const OUTCOME: Record<string, [string, "cyan" | "yellow" | "magenta" | "green" | "violet" | "ink"]> = {
  QA_PENDING: ["In QA", "violet"], QA_FAILED: ["Failed QA", "magenta"], AWAITING_CUSTOMER: ["Awaiting decision", "yellow"],
  CHANGES_REQUESTED: ["Changes requested", "magenta"], REJECTED: ["Rejected", "magenta"], APPROVED: ["Approved", "green"],
};
/** One pill per version, in order: the whole rework story at a glance. */
function ReworkStrip({ vs }: { vs: Version[] }) {
  const reworks = vs.filter((v) => v.status === "CHANGES_REQUESTED" || v.status === "REJECTED").length;
  const final = vs.at(-1)?.status === "APPROVED";
  return (
    <Panel className="mb-4 p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="text-[15px] font-bold">{reworks ? `Reworked ${reworks} ${reworks === 1 ? "time" : "times"}${final ? " before approval" : " so far"}` : "Version history"}</h3>
        <span className="text-xs text-mute">{vs.length} versions. Each one is kept, with the reason.</span>
      </div>
      <ol className="flex flex-wrap items-stretch gap-2">
        {vs.map((v, k) => {
          const open = v.supersededBy && v.status === "AWAITING_CUSTOMER";
          const [label, tone] = open ? ["Replaced before a decision", "ink" as const] : OUTCOME[v.status];
          const d = v.decisions.filter((x) => x.decision !== "APPROVED").at(-1) ?? v.decisions.at(-1);
          const why = d?.comment || v.qa?.note;
          return (
            <li key={v.id} className="flex items-stretch gap-2">
              {k > 0 && <span className="grid place-items-center text-mute" aria-hidden>›</span>}
              <a href={`#ver-${v.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(`ver-${v.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }); }}
                className="block w-[200px] rounded-lg bg-plate p-3 text-left ring-1 ring-line hover:ring-cyan">
                <p className="flex items-center gap-2"><b className="text-base">v{v.n}</b><Chip tone={tone}>{label}</Chip></p>
                <p className="mt-1 text-xs text-mute">{fmtDate(d?.at ?? v.createdAt)}{d ? ` · ${d.onBehalfOf ?? d.byName}` : ""}</p>
                {d?.reasons?.length ? <p className="mt-1.5 flex flex-wrap gap-1">{d.reasons.map((x) => <span key={x} className="rounded-md bg-magenta-soft px-1.5 py-0.5 text-[11px] font-semibold text-[#9c1558]">{x}</span>)}</p> : null}
                {why && <p className="mt-1 line-clamp-2 text-[13px] text-ink-3">“{why}”</p>}
              </a>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

const effortLine = (r: Request) => { const e = effortOf(r, Date.now()); return e.hours ? `${fmtH(e.hours)} over ${e.rounds} ${e.rounds === 1 ? "round" : "rounds"}${e.reworkHours ? ` (${fmtH(e.reworkHours)} on rework)` : ""} · ${inr(e.cost)}` : "Not started"; };
const handoffLine = (r: Request) => (r.flag?.status === "ACKED" ? `Delivered to Lumen Press (${r.flag.ref}). A sales order can be raised.` : r.flag ? `Not delivered after ${r.flag.attempts} ${r.flag.attempts === 1 ? "try" : "tries"}. Resend from the Approved list.` : "Waiting for the customer's approval");
const approvalLine = (c: Customer) => (modeOf(c) === "ANY" ? `${c.approvalsRequired} needed per proof` : `${chainOf(c).map((x) => x.label).join(modeOf(c) === "SEQUENTIAL" ? " → " : " + ")}${modeOf(c) === "SEQUENTIAL" ? "" : ", all at once"}`);

function ProcessesEditor({ r }: { r: Request }) {
  const [open, setOpen] = useState(false); const [v, setV] = useState<string[]>([]); const steps = useList("steps", PROCESSES);
  const scan = () => { const found = scanProcesses(r.spec); setV(found); toast(found.length ? `Read ${found.length} step${found.length === 1 ? "" : "s"} from the proof footer.` : "No steps found on the footer. Choose them by hand.", found.length ? "ok" : "err"); };
  return (<>
    <Btn size="sm" className="mt-4" onClick={() => { setV(r.processes ?? []); setOpen(true); }}>Edit steps after printing</Btn>
    <Modal open={open} onClose={() => setOpen(false)} title="Steps after printing" sub="What happens to this job on the floor. It is locked once the customer approves, and travels with the approval.">
      <MultiSelect aria-label="Steps after printing" value={v} onChange={setV} create={{ label: "step", needsText: true, onCreate: (t) => { const x = steps.add(t); if (x && !v.includes(x)) setV([...v, x]); } }} options={steps.options.map((p) => ({ value: p, label: p }))} placeholder="Choose any that apply" />
      <p className="mt-3 text-[13px] text-mute">Prepress writes these as a code on the proof footer. In this mock-up the reader is simulated from the job's finish notes.</p>
      <div className="mt-5 flex flex-wrap justify-between gap-2"><Btn onClick={scan}>Read from the proof footer</Btn><span className="flex gap-2"><Btn onClick={() => setOpen(false)}>Back</Btn><Btn v="primary" onClick={() => { if (report(act(setProcesses, { id: r.id, processes: v }), "Steps saved.")) setOpen(false); }}>Save steps</Btn></span></div>
    </Modal>
  </>);
}

/** The empty Versions tab: where the first proof comes from, who has to act, and a demo shortcut. */
function NoProof({ r }: { r: Request }) {
  const app = useApp(); const router = useRouter(); const [open, setOpen] = useState(false);
  if (!app) return null;
  const { db, user } = app; const staff = user.role !== "CUSTOMER";
  const started = r.status === "PREPRESS_IN_PROGRESS"; const mapped = !!r.itemCode;
  const steps: [string, boolean][] = [["Item code confirmed", mapped], ["Prepress picks it up", started], ["First proof registered here", false]];
  const msg = r.status === "NEEDS_INFORMATION" ? "Waiting for the customer to answer sales before anything can start." : r.status === "ITEM_MAPPING_PENDING" ? "Sales needs to confirm the item code before prepress can start."
    : r.status === "PREPRESS_QUEUED" ? "In the prepress queue. Prepress picks it up, then registers the first proof here." : started ? "Prepress is working on it. The first proof is registered here, and every version is fingerprinted and locked." : "No proof has been registered for this order.";
  const canStart = can(user, "proof:register") && r.status === "PREPRESS_QUEUED"; const canRegister = can(user, "proof:register") && started;
  const demo = staff && ["ITEM_MAPPING_PENDING", "PREPRESS_QUEUED", "PREPRESS_IN_PROGRESS"].includes(r.status);
  const runDemo = () => { const res = sampleFirstProof(r.id); if (res.ok) { toast(`Sample proof v1 registered by ${db.users.find((u) => u.id === "u-dev")?.name ?? "prepress"}. It goes to QA next.`); router.refresh(); } else toast(res.error, "err"); };
  return (
    <Panel className="p-6 sm:p-8">
      <div className="mx-auto grid max-w-[560px] gap-5 text-center">
        <div><p className="text-lg font-extrabold tracking-tight">No proof yet</p><p className="mt-1 text-sm text-mute">{msg}</p></div>
        <ol className="mx-auto flex flex-wrap items-center justify-center gap-x-2 gap-y-2 text-[13px] font-semibold" aria-label="What happens before the first proof">
          {steps.map(([t, done], i) => (
            <li key={t} className={cn("flex items-center gap-2 rounded-full px-3 py-1.5 ring-1 ring-inset", done ? "bg-green-soft text-[#0b6045] ring-green/30" : i === steps.findIndex(([, d]) => !d) ? "bg-yellow-soft text-yellow-ink ring-yellow/40" : "bg-plate text-mute ring-line")}>
              <span className="grid size-[18px] place-items-center rounded-full bg-sheet text-[11px] font-extrabold">{done ? "✓" : i + 1}</span>{t}</li>
          ))}
        </ol>
        {(canStart || canRegister) && (
          <div className="flex flex-wrap justify-center gap-2">
            {canStart && <Btn v="primary" size="lg" onClick={() => report(act(startPrepress, { id: r.id }), "Prepress started.")}>Start prepress</Btn>}
            {canRegister && <Btn v="primary" size="lg" onClick={() => setOpen(true)}>Register the first proof</Btn>}
          </div>
        )}
        {demo && (
          <div className="rounded-xl border border-dashed border-line bg-plate/60 p-4">
            <p className="text-[13px] font-bold">Demo option</p>
            <p className="mt-0.5 mb-3 text-[13px] text-mute">Not sure where to start? This does the missing steps for you: sales confirms the item code, prepress picks the job up and registers a sample proof. You stay signed in as yourself.</p>
            <Btn onClick={runDemo}>Add a sample proof</Btn>
          </div>
        )}
        {!staff && <p className="text-[13px] text-mute">You will be told the moment a proof is ready for you to review.</p>}
      </div>
      <ProofModal r={r} open={open} onClose={() => setOpen(false)} />
    </Panel>
  );
}

function Versions({ r, db, vs, internal }: { r: Request; db: DB; vs: Version[]; internal: boolean }) {
  const cu = db.customers.find((c) => c.id === r.customerId)!; const need = cu.approvalsRequired;
  if (!vs.length) return <NoProof r={r} />;
  return (<>
    {internal && <NewVersion r={r} className="mb-4" />}
    {(vs.length > 1 || vs.some((v) => v.decisions.length)) && <ReworkStrip vs={vs} />}
    <ol className="grid gap-4">
      {[...vs].reverse().map((v) => {
        const prev = vs.find((x) => x.n === v.n - 1);
        const have = new Set(v.decisions.filter((d) => d.decision === "APPROVED").map((d) => d.onBehalfOfId ?? d.by)).size;
        const live = !v.supersededBy;
        return (
          <li key={v.id} id={`ver-${v.id}`}>
            <Panel className={cn("overflow-hidden", !live && "bg-sheet/70")}>
              <div className="grid gap-5 p-5 sm:grid-cols-[220px_1fr]">
                <Link href={`/orders/${r.id}/proof/${v.id}`} className={cn("block", !live && "opacity-70")} aria-label={`Open proof v${v.n}`}><Thumb r={r} version={v} /></Link>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-xl font-extrabold tracking-tight">v{v.n}</h3><VersionChip v={v} />{live && <Chip tone="cyan">Current</Chip>}{v.status === "AWAITING_CUSTOMER" && need > 1 && <Chip tone="yellow">{have} of {need} approvals</Chip>}
                    <span className="ml-auto text-xs text-mute">{fmtDateTime(v.createdAt)}</span>
                  </div>
                  <p className="mt-2 text-[15px]">{v.summary}</p>
                  {live && v.status === "AWAITING_CUSTOMER" && chainOf(cu).length > 0 && <ChainProgress className="mt-3 max-w-md" steps={chainState(cu, v, db.users)} sequential={modeOf(cu) === "SEQUENTIAL"} />}
                  <p className="mt-1 text-sm text-mute">{internal ? `${v.source === "PREPFLOW" ? `PrepFlow${v.prepflowJobId ? ` job ${v.prepflowJobId}` : ""}` : "Manual upload"} · ${v.createdByName} · ` : ""}{v.filename} · {bytes(v.size)}</p>
                  <Hash value={v.sha256} className="mt-3" />
                  {internal && v.qaSkipped && !v.qa && <p className="mt-3 flex items-center gap-2 text-sm"><TriangleAlert size={16} className="text-magenta" />Sent for approval <b>before internal QA</b> by <b>{v.qaSkipped.byName}</b> · {ago(v.qaSkipped.at)}</p>}
                  {internal && v.qa && <p className="mt-3 flex items-center gap-2 text-sm"><CircleCheck size={16} className={v.status === "QA_FAILED" ? "text-magenta" : "text-green"} />{v.status === "QA_FAILED" ? "Failed QA" : "Passed QA"} by <b>{v.qa.byName}</b> · {ago(v.qa.at)}{v.qa.note && <span className="text-mute"> — {v.qa.note}</span>}</p>}
                  {v.decisions.map((d) => (
                    <div key={d.id} className={cn("mt-3 rounded-lg p-3 text-sm", d.decision === "APPROVED" ? "bg-green-soft" : "bg-magenta-soft")}>
                      <p className="flex flex-wrap items-center gap-2 font-bold">{d.decision === "APPROVED" ? <CircleCheck size={16} className="text-green" /> : <CircleX size={16} className="text-magenta" />}
                        {d.decision === "APPROVED" ? "Approved" : d.decision === "REJECTED" ? "Rejected" : "Changes requested"} by {d.byName}{d.onBehalfOf && <span className="font-normal"> for {d.onBehalfOf}</span>}<span className="font-normal text-mute">· {fmtDateTime(d.at)}</span></p>
                      {d.reasons?.length ? <p className="mt-1 flex flex-wrap gap-1">{d.reasons.map((x) => <span key={x} className="rounded-md bg-magenta-soft px-1.5 py-0.5 text-[11px] font-semibold text-[#9c1558]">{x}</span>)}</p> : null}
                      {d.comment && <p className="mt-1 text-ink-3">“{d.comment}”</p>}
                      <p className="mt-1.5 font-mono text-[11px] text-mute">Bound to {short(d.hash, 12)} · {d.method} · {d.termsVersion}</p>
                    </div>
                  ))}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <LinkBtn size="sm" href={`/orders/${r.id}/proof/${v.id}`} v={live && v.status === "AWAITING_CUSTOMER" ? "primary" : "secondary"}><FileText size={15} />Open proof</LinkBtn>
                    {prev && <LinkBtn size="sm" href={`/orders/${r.id}/proof/${v.id}?compare=${prev.id}`}><GitCompare size={15} />What changed since v{prev.n}</LinkBtn>}
                    {internal && v.link && live && <CopyLink token={v.link.token} until={v.link.expiresAt} />}
                  </div>
                </div>
              </div>
            </Panel>
          </li>
        );
      })}
    </ol>
  </>);
}

function Discussion({ r, comments, internal }: { r: Request; comments: Request["comments"]; internal: boolean }) {
  const [t, setT] = useState(""); const [note, setNote] = useState(false);
  return (
    <Panel>
      {comments.length === 0 ? <Empty title="No messages yet" body="Questions and replies about this order appear here. Comments pinned on a proof stay with that version." /> : (
        <ul className="divide-y divide-line-2">
          {comments.map((c) => (
            <li key={c.id} className="flex gap-3 p-4"><Avatar u={{ name: c.byName, hue: 200 }} size={32} />
              <div className="min-w-0"><p className="text-sm"><b>{c.byName}</b> <span className="text-mute">{ago(c.at)}</span> {c.internal && <Chip tone="violet" className="ml-1">Internal only</Chip>}</p><p className="mt-1 text-[15px]">{c.text}</p></div></li>
          ))}
        </ul>
      )}
      <div className="grid gap-3 border-t border-line p-4">
        <Textarea aria-label="Write a message" value={t} onChange={(e) => setT(e.target.value)} placeholder={note ? "Note for the team. The customer will not see this." : "Write a message"} className="min-h-20" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          {internal ? <Checkbox checked={note} onChange={setNote}><b>Internal note, hidden from customer</b></Checkbox> : <span />}
          <Btn v="primary" size="sm" onClick={() => { if (report(act(addComment, { id: r.id, text: t, internal: note }), "Message posted.")) setT(""); }}><MessageSquare size={15} />Post</Btn>
        </div>
      </div>
    </Panel>
  );
}

function CopyLink({ token, until }: { token: string; until: string }) {
  const [ok, setOk] = useState(false);
  return <Btn size="sm" onClick={async () => { if (await copyText(`${location.origin}/review/${token}`)) { setOk(true); setTimeout(() => setOk(false), 1600); } else toast("Copy was blocked by the browser. Open the order in a new tab and try again.", "err"); }}>{ok ? "Link copied" : "Copy review link"}<span className="font-normal text-mute">valid to {fmtDate(until)}</span></Btn>;
}

function Files({ r, db, internal }: { r: Request; db: DB; internal: boolean }) {
  const av = r.versions.find((v) => v.status === "APPROVED" && !v.supersededBy);
  const fin = av?.decisions.filter((d) => d.decision === "APPROVED").at(-1);
  return (
    <div className="grid gap-5">
      <Panel>
        <h3 className="border-b border-line-2 px-5 py-3.5 text-[15px] font-bold">Source files from the customer</h3>
        <ul className="divide-y divide-line-2">
          {r.sources.map((f) => <li key={f.sha256} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm"><FileText size={18} className="text-mute" /><span className="min-w-0 flex-1"><b className="block truncate">{f.name}</b><span className="font-mono text-xs text-mute">{bytes(f.size)} · {short(f.sha256, 12)}</span></span></li>)}
        </ul>
      </Panel>
      {!internal && av && fin && (
        <Panel className="flex flex-wrap items-center gap-3 p-5"><CircleCheck size={20} className="text-green" /><div className="min-w-[220px] flex-1"><p className="font-bold">Approved proof v{av.n}</p><p className="font-mono text-xs text-mute">{av.filename} · {short(av.sha256, 12)}</p></div>
          <Btn size="sm" onClick={() => downloadText(`approval-receipt-${r.id}-v${av.n}.txt`, receipt(r, av, fin))}>Download approval receipt</Btn></Panel>
      )}
      {internal && <><Panel>
        <h3 className="border-b border-line-2 px-5 py-3.5 text-[15px] font-bold">Press-ready files</h3>
        {r.artifacts.length === 0 ? <Empty title="No press file yet" body="Added by prepress after the customer approves. It is linked to the approved proof by hash, and is usually a different file from the proof." /> : (
          <ul className="divide-y divide-line-2">
            {r.artifacts.map((a) => { const pv = r.versions.find((v) => v.id === a.derivedFromProof);
              return (
                <li key={a.id} className="grid gap-2 px-5 py-4 text-sm">
                  <p className="flex flex-wrap items-center gap-2"><PackageCheck size={18} className="text-violet" /><b>{a.filename}</b><span className="text-mute">{bytes(a.size)}</span></p>
                  <Hash value={a.sha256} label="Press file SHA-256" />
                  <p className="text-mute">Derived from approved proof v{pv?.n} <span className="font-mono">({short(a.proofHash, 8)})</span> via {a.transform}. {Object.values(a.checks).filter(Boolean).length} technical checks passed.</p>
                </li>
              ); })}
          </ul>
        )}
      </Panel>
      {r.releases.length > 0 && (
        <Panel>
          <h3 className="border-b border-line-2 px-5 py-3.5 text-[15px] font-bold">Releases</h3>
          <ul className="divide-y divide-line-2">{r.releases.map((rel) => (
            <li key={rel.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5 text-sm"><Chip tone={rel.status === "RELEASED" ? "green" : "magenta"}>{rel.status === "RELEASED" ? "Active" : "Withdrawn"}</Chip>
              <span className="font-mono">{rel.id}</span><span className="text-mute">from proof v{rel.versionN} · {rel.authorizedByName} · {fmtDateTime(rel.at)}</span>
              {rel.revokedReason && <span className="w-full text-magenta">Withdrawn: {rel.revokedReason}</span>}</li>
          ))}</ul>
          <div className="border-t border-line-2 p-4"><LinkBtn size="sm" href={`/release?id=${r.id}`}>Open in production release</LinkBtn></div>
        </Panel>
      )}</>}
      <p className="flex items-center gap-2 px-1 text-xs text-mute"><Pencil size={13} />Files are never edited in place. A change always creates a new version.</p>
    </div>
  );
}

function HistoryTab({ r, db }: { r: Request; db: DB }) {
  const ev = db.audit.filter((e) => e.requestId === r.id).reverse();
  return (
    <Panel>
      <div className="flex items-center gap-2 border-b border-line-2 px-5 py-3.5 text-[15px] font-bold"><History size={17} />Everything that happened, newest first</div>
      <ul className="divide-y divide-line-2">
        {ev.map((e) => (
          <li key={e.seq} className="grid gap-0.5 px-5 py-3 text-sm">
            <p><b>{e.actorName}</b> <span className={REFUSED.has(e.action) ? "font-semibold text-magenta" : "text-ink-3"}>{ACTION_LABEL[e.action] ?? e.action}</span> <span className="text-xs text-mute">· {fmtDateTime(e.at)}</span></p>
            <p className="text-mute">{e.detail}</p>
          </li>
        ))}
      </ul>
      <p className="border-t border-line-2 px-5 py-3 text-xs text-mute">Showing events for this order. The full hash-chained log is in Audit trail.</p>
    </Panel>
  );
}
