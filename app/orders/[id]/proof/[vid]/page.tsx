"use client";
import { ArrowLeft, Box, Check, CircleCheck, CircleX, Download, Info, Lock, MapPin, Minus, Plus, ShieldCheck, SquareDashed, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Fragment, Suspense, use, useState } from "react";
import { ChainProgress, VersionChip } from "@/components/bits";
import { ChipToggles } from "@/components/controls";
import { Preview3D } from "@/components/Preview3D";
import { REASONS } from "@/lib/reasons";
import { ProofArt, type Mark } from "@/components/ProofArt";
import { Btn, Checkbox, Chip, Empty, Field, Hash, LinkBtn, Modal, Notice, Panel, Textarea, report } from "@/components/ui";
import { chainOf, chainState, modeOf } from "@/lib/chain";
import { activeDelegation, addPin, attemptReplace, decide, previewApprovable, QA_CHECKS, qaDecision } from "@/lib/engine";
import { receipt } from "@/lib/receipt";
import { bytes, cn, downloadText, fmtDateTime } from "@/lib/format";
import { can } from "@/lib/perm";
import { versionsFor, visibleRequests } from "@/lib/select";
import { act, useApp } from "@/lib/store";
import { DropZone, type Picked } from "@/components/DropZone";
import type { DecisionKind, Request, Version } from "@/lib/types";
import { AREAS } from "@/components/ProofArt";
import { NewVersion } from "@/components/NewVersion";
import { ShareProof } from "@/components/ShareProof";

function Viewer({ id, vid }: { id: string; vid: string }) {
  const app = useApp();
  const compareId = useSearchParams().get("compare");
  const [zoom, setZoom] = useState(1);
  const [pinMode, setPinMode] = useState(false);
  const [draft, setDraft] = useState<{ x: number; y: number; w?: number; h?: number } | null>(null);
  const [boxMode, setBoxMode] = useState(false); const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null); const [v3, setV3] = useState(false);
  const [text, setText] = useState("");
  const [hot, setHot] = useState<string | null>(null);
  const [dlg, setDlg] = useState<null | "approve" | DecisionKind | "replace">(null);
  const [stamp, setStamp] = useState(false);
  if (!app) return null;
  const { db, user } = app;
  const r = db.requests.find((x) => x.id === id);
  const vs = r ? versionsFor(user, r) : [];
  const v = vs.find((x) => x.id === vid);
  if (!r || !v || !visibleRequests(db, user).some((x) => x.id === id)) return <Panel><Empty title="Proof not found" body="It may belong to another company or the link is wrong." action={<LinkBtn href="/orders">Back to requests</LinkBtn>} /></Panel>;

  const cmp = compareId ? vs.find((x) => x.id === compareId) : undefined;
  const live = !v.supersededBy;
  const latest = vs.find((x) => x.id === v.supersededBy) ?? [...vs].reverse().find((x) => !x.supersededBy) ?? v;
  const pins = v.pins.filter((p) => user.role !== "CUSTOMER" || !p.internal);
  const marks = (a: Version, b: Version): Mark[] => [
    ...b.omit.filter((k) => !a.omit.includes(k)).map((key) => ({ key, kind: "removed" as const })),
    ...a.omit.filter((k) => !b.omit.includes(k)).map((key) => ({ key, kind: "added" as const })),
  ];
  const diff = cmp ? marks(cmp, v) : [];
  const slug = `${r.id}  ${r.product}  v${v.n}  ${v.sha256.slice(0, 12)}`;

  const at = (e: React.MouseEvent<HTMLDivElement>) => { const b = e.currentTarget.getBoundingClientRect(); return { x: Math.min(100, Math.max(0, ((e.clientX - b.left) / b.width) * 100)), y: Math.min(100, Math.max(0, ((e.clientY - b.top) / b.height) * 100)) }; };
  const down = (e: React.PointerEvent<HTMLDivElement>) => { if (!boxMode || draft) return; e.currentTarget.setPointerCapture(e.pointerId); const p = at(e); setDrag({ x0: p.x, y0: p.y, x1: p.x, y1: p.y }); };
  const move = (e: React.MouseEvent<HTMLDivElement>) => { if (drag) { const p = at(e); setDrag({ ...drag, x1: p.x, y1: p.y }); } };
  const up = () => { if (!drag) return; const w = Math.abs(drag.x1 - drag.x0), h = Math.abs(drag.y1 - drag.y0); if (w >= 2 && h >= 2) setDraft({ x: Math.min(drag.x0, drag.x1), y: Math.min(drag.y0, drag.y1), w, h }); setDrag(null); };
  const place = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!pinMode) return;
    const b = e.currentTarget.getBoundingClientRect();
    setDraft({ x: ((e.clientX - b.left) / b.width) * 100, y: ((e.clientY - b.top) / b.height) * 100 });
  };
  // Rendered inline as {renderPins()}, never as <Pins />. A component declared inside Viewer gets a new identity on every
  // keystroke, so React rebuilt the comment box each time and the cursor jumped to the start (text came out reversed).
  const renderPins = () => (
    <>
      {pins.map((p, i) => (
        <Fragment key={p.id}>{p.w ? <i className={cn("pointer-events-none absolute z-[9] rounded-sm border-2 bg-magenta/10", p.internal ? "border-violet" : "border-magenta", hot === p.id && "bg-magenta/25")} style={{ left: `${p.x}%`, top: `${p.y}%`, width: `${p.w}%`, height: `${p.h}%` }} /> : null}<button onMouseEnter={() => setHot(p.id)} onMouseLeave={() => setHot(null)} aria-label={`Comment ${i + 1}: ${p.text}`}
          style={{ left: `${p.x}%`, top: `${p.y}%` }} className={cn("absolute z-10 grid size-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-xs font-extrabold text-white shadow-lg ring-2 ring-white", p.internal ? "bg-violet" : "bg-magenta", hot === p.id && "scale-125")}>{i + 1}</button></Fragment>
      ))}
      {(drag || draft?.w) && (() => { const b = drag ? { x: Math.min(drag.x0, drag.x1), y: Math.min(drag.y0, drag.y1), w: Math.abs(drag.x1 - drag.x0), h: Math.abs(drag.y1 - drag.y0) } : draft!; return <i className="pointer-events-none absolute z-[15] rounded-sm border-2 border-dashed border-magenta bg-magenta/15" style={{ left: `${b.x}%`, top: `${b.y}%`, width: `${b.w}%`, height: `${b.h}%` }} />; })()}
      {draft && (
        <div style={{ "--l": `${Math.min(draft.x, 62)}%`, "--t": `${draft.y}%` } as React.CSSProperties} className="fixed inset-x-3 bottom-3 z-50 animate-pop rounded-xl bg-sheet p-3 shadow-2xl ring-1 ring-line sm:absolute sm:inset-x-auto sm:bottom-auto sm:top-[var(--t)] sm:left-[var(--l)] sm:w-64" onClick={(e) => e.stopPropagation()}>
          <Textarea autoFocus aria-label="Comment on this spot" className="min-h-16 text-sm" value={text} onChange={(e) => setText(e.target.value)} placeholder="What should change here?" />
          <div className="mt-2 flex justify-end gap-2"><Btn size="sm" onClick={() => { setDraft(null); setText(""); }}>Cancel</Btn>
            <Btn size="sm" v="primary" onClick={() => { if (report(act(addPin, { id: r.id, versionId: v.id, ...draft, text }), "Comment pinned.")) { setDraft(null); setText(""); setPinMode(false); setBoxMode(false); } }}>{draft?.w ? "Save markup" : "Pin comment"}</Btn></div>
        </div>
      )}
    </>
  );

  const tb = "grid size-8 place-items-center rounded-lg text-white/80 hover:bg-white/12 hover:text-white [@media(pointer:coarse)]:size-10";
  return (
    <>
      <nav className="mb-3 flex flex-wrap items-center gap-2 text-sm text-mute">
        <Link href={`/orders/${r.id}`} className="inline-flex items-center gap-1.5 font-semibold hover:text-ink"><ArrowLeft size={15} />{r.title}</Link>
        <span className="font-mono">{r.id}</span>
      </nav>
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_380px]">
        {/* ── light table ── */}
        <div className="light-table relative overflow-hidden rounded-2xl ring-1 ring-ink-3">
          <div className="sticky top-0 z-20 flex flex-wrap items-center gap-2 bg-ink/85 px-3 py-2 backdrop-blur">
            <div className="flex items-center gap-1" role="tablist" aria-label="Versions">
              {vs.map((x) => (
                <Link key={x.id} role="tab" aria-selected={x.id === v.id} href={`/orders/${r.id}/proof/${x.id}`} className={cn("flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-bold", x.id === v.id ? "bg-white text-ink" : "text-white/75 hover:bg-white/12")}>
                  v{x.n}{x.supersededBy && <Lock size={11} className="opacity-60" />}
                </Link>
              ))}
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-1">
              {vs.length > 1 && v.n > 1 && vs.some((x) => x.n === v.n - 1) && (cmp
                ? <Link href={`/orders/${r.id}/proof/${v.id}`} className="flex h-8 items-center gap-1.5 rounded-lg bg-cyan px-3 text-[13px] font-bold whitespace-nowrap text-white">Comparing with v{cmp.n}<X size={14} /></Link>
                : <Link href={`/orders/${r.id}/proof/${v.id}?compare=${vs.find((x) => x.n === v.n - 1)!.id}`} className="flex h-8 items-center rounded-lg px-3 text-[13px] font-semibold whitespace-nowrap text-white/80 hover:bg-white/12">Compare with v{v.n - 1}</Link>)}
              <button className={tb} aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(1)))}><Minus size={16} /></button>
              <button className="h-8 min-w-12 rounded-lg px-2 text-[13px] font-bold text-white/85 hover:bg-white/12" onClick={() => setZoom(1)} aria-label="Reset zoom">{Math.round(zoom * 100)}%</button>
              <button className={tb} aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(2.4, +(z + 0.2).toFixed(1)))}><Plus size={16} /></button>
              <button className="ml-1 flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-bold whitespace-nowrap text-white/80 hover:bg-white/12" onClick={() => setV3(true)}><Box size={15} />3D</button>
              {!cmp && <button onClick={() => { setBoxMode((m) => !m); setPinMode(false); setDraft(null); setDrag(null); }} aria-pressed={boxMode} className={cn("flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-bold whitespace-nowrap", boxMode ? "bg-magenta text-white" : "text-white/80 hover:bg-white/12")}><SquareDashed size={15} />{boxMode ? "Drag on the proof" : "Mark area"}</button>}
              {!cmp && <button onClick={() => { setPinMode((m) => !m); setBoxMode(false); setDraft(null); }} aria-pressed={pinMode} className={cn("ml-1 flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-bold whitespace-nowrap", pinMode ? "bg-magenta text-white" : "text-white/80 hover:bg-white/12")}><MapPin size={15} />{pinMode ? "Click the proof" : "Pin comment"}</button>}
            </div>
          </div>

          <div className="scroll-thin max-h-[72dvh] overflow-auto p-3 sm:p-8 lg:h-[min(72dvh,760px)]">
            {cmp ? (
              <div className="grid min-w-0 gap-5 sm:grid-cols-2" style={{ width: `${zoom * 100}%` }}>
                {[[cmp, "Before"], [v, "Now"]].map(([x, l]) => (
                  <figure key={(x as Version).id}><figcaption className="mb-2 text-[13px] font-bold text-white/85">{l as string} · v{(x as Version).n}</figcaption>
                    <div className="overflow-hidden rounded-lg bg-white shadow-2xl"><ProofArt r={r} marks={false} omit={(x as Version).omit} marked={marks(cmp, v).filter((m) => (x === v ? m.kind === "added" : m.kind === "removed"))} className="w-full" /></div></figure>
                ))}
              </div>
            ) : (
              <div className={cn("relative mx-auto min-w-[260px] overflow-hidden rounded-lg bg-white shadow-2xl", (pinMode || boxMode) && "cursor-crosshair")} style={{ width: `${zoom * 100}%`, touchAction: boxMode ? "none" : undefined }} onClick={place} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
                <ProofArt r={r} omit={v.omit} slug={slug} className="block w-full select-none" />
                {renderPins()}
                {!live && <div className="pointer-events-none absolute inset-0 grid place-items-center"><span className="-rotate-12 rounded-xl border-4 border-magenta/60 px-6 py-2 text-4xl font-extrabold text-magenta/50">SUPERSEDED</span></div>}
              </div>
            )}
          </div>
          <p className="border-t border-white/10 bg-ink/60 px-4 py-2 text-xs text-white/60">Demo render generated from the registered version. The live system shows a rendition of the actual file. Screen preview can differ from print in spot colour, overprint and fine detail.</p>
        </div>

        {/* ── decision rail ── */}
        <div className="grid content-start gap-4">
          <Panel className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div><p className="text-sm text-mute">Proof</p><h1 className="text-2xl font-extrabold tracking-tight">v{v.n} <span className="text-base font-semibold text-mute">of {vs.length}</span></h1></div>
              <VersionChip v={v} />
            </div>
            <p className="mt-2 text-[15px] font-semibold">{r.title}</p>
            <p className="text-sm text-mute"><span className="font-mono">{r.itemCode ?? "No item code"}</span> · {db.customers.find((c) => c.id === r.customerId)?.name}</p>
            <p className="mt-3 text-sm">{v.summary}</p>
            <p className="mt-1 text-xs text-mute">{v.filename} · {bytes(v.size)} · {user.role === "CUSTOMER" ? (v.link ? `Sent ${fmtDateTime(v.qa?.at ?? v.qaSkipped?.at ?? v.createdAt)}` : `Shared ${fmtDateTime(v.preview?.at ?? v.createdAt)}`) : `${v.createdByName} · ${fmtDateTime(v.createdAt)}`}</p>
            <Hash value={v.sha256} full className="mt-3" />
            <div className="mt-3 flex flex-wrap items-center gap-2">{live && <NewVersion r={r} />}<ShareProof r={r} v={v} /></div>
          </Panel>

          <Decision r={r} v={v} live={live} latest={latest} onOpen={setDlg} stamp={stamp} />
          {cmp && (
            <Panel className="p-5"><h2 className="mb-2 text-[15px] font-bold">What changed since v{cmp.n}</h2>
              {diff.length ? <ul className="grid gap-2 text-sm">{diff.map((m) => <li key={m.key} className="flex items-center gap-2"><span className={cn("grid size-5 place-items-center rounded-full text-xs font-extrabold text-white", m.kind === "added" ? "bg-green" : "bg-magenta")}>{diff.indexOf(m) + 1}</span><Chip tone={m.kind === "added" ? "green" : "magenta"}>{m.kind === "added" ? "Added" : "Removed"}</Chip>{AREAS[m.key]?.label ?? m.key}</li>)}</ul>
                : <p className="text-sm text-mute">No difference detected in the demo render. The live system compares rendered pages and extracted text.</p>}
            </Panel>
          )}

          <Panel className="p-5">
            <h2 className="mb-3 text-[15px] font-bold">Comments on this proof</h2>
            {pins.length === 0 ? <p className="text-sm text-mute">{live ? "Use Pin comment, then click the spot on the proof." : "No comments were pinned on this version."}</p> : (
              <ol className="grid gap-3">{pins.map((p, i) => (
                <li key={p.id} onMouseEnter={() => setHot(p.id)} onMouseLeave={() => setHot(null)} className={cn("flex gap-3 rounded-lg p-2 text-sm", hot === p.id && "bg-plate")}>
                  <span className={cn("grid size-6 shrink-0 place-items-center rounded-full text-xs font-extrabold text-white", p.internal ? "bg-violet" : "bg-magenta")}>{i + 1}</span>
                  <div><p className="font-semibold">{p.byName} {p.internal && <Chip tone="violet" className="ml-1">Internal</Chip>}</p><p className="text-ink-3">{p.text}</p></div></li>
              ))}</ol>
            )}
          </Panel>

          {can(user, "proof:register") && (
            <button onClick={() => setDlg("replace")} className="text-left text-xs font-semibold text-mute underline decoration-dotted underline-offset-4 hover:text-ink">Need to fix this file? Replace it…</button>
          )}
        </div>
      </div>

      <ApproveModal open={dlg === "approve"} onClose={() => setDlg(null)} r={r} v={v} onDone={() => setStamp(true)} />
      <Modal open={v3} onClose={() => setV3(false)} title="3D preview" sub={`${r.product} · v${v.n}`}><Preview3D r={r} /></Modal>
      <ReasonModal kind={dlg === "REJECTED" || dlg === "CHANGES_REQUESTED" ? dlg : null} onClose={() => setDlg(null)} r={r} v={v} />
      <ReplaceModal open={dlg === "replace"} onClose={() => setDlg(null)} r={r} v={v} />
    </>
  );
}

function Decision({ r, v, live, latest, onOpen, stamp }: { r: Request; v: Version; live: boolean; latest: Version; onOpen: (d: "approve" | DecisionKind) => void; stamp: boolean }) {
  const app = useApp()!; const { user, db } = app;
  const [checks, setChecks] = useState<Record<string, boolean>>({}); const [note, setNote] = useState("");
  const d = v.decisions.at(-1);
  if (!live && user.role === "CUSTOMER" && latest.id === v.id) return <Notice tone="violet" title="A newer version is on its way" icon={<Lock size={18} />}>Our team replaced this draft. We will tell you when the new proof is ready for you.</Notice>; // the replacement has not been shared with them yet
  if (!live) {
    return (
      <Notice tone="magenta" title={`v${v.n} was superseded by v${latest.n}`} icon={<Lock size={18} />}>
        This version can no longer be approved or rejected. {d ? `It was ${d.decision.toLowerCase().replace("_", " ")} by ${d.byName} before the new version was issued.` : ""}
        <div className="mt-3"><LinkBtn size="sm" v="primary" href={`/orders/${r.id}/proof/${latest.id}`}>Open the current proof, v{latest.n}</LinkBtn></div>
      </Notice>
    );
  }
  if (v.status === "AWAITING_CUSTOMER" || (user.role === "CUSTOMER" && previewApprovable(db, v))) {
    const cust = db.customers.find((c) => c.id === r.customerId)!; const need = cust.approvalsRequired;
    const approvals = v.decisions.filter((x) => x.decision === "APPROVED");
    const have = new Set(approvals.map((x) => x.onBehalfOfId ?? x.by)).size;
    const approvers = db.users.filter((u) => u.customerId === r.customerId && u.canApprove && u.active !== false);
    const waiting = approvers.filter((u) => !approvals.some((x) => (x.onBehalfOfId ?? x.by) === u.id));
    const steps = chainOf(cust).length ? chainState(cust, v, db.users) : null;
    const progress = steps ? <ChainProgress steps={steps} sequential={modeOf(cust) === "SEQUENTIAL"} meId={user.id} /> : need > 1 && (
      <div className="rounded-lg bg-plate p-3 text-sm"><p className="font-bold">{have} of {need} approvals</p>
        {approvals.map((x) => <p key={x.id} className="mt-1 flex items-center gap-1.5"><CircleCheck size={15} className="text-green" />{x.onBehalfOf ?? x.byName}{x.onBehalfOf && <span className="text-mute"> (by {x.byName})</span>}</p>)}
        {waiting.length > 0 && <p className="mt-1 text-mute">Still needed: {waiting.map((u) => u.name).join(", ")}</p>}</div>
    );
    if (user.role === "CUSTOMER" && user.customerId === r.customerId) {
      const deleg = user.canApprove ? undefined : activeDelegation(db, user, new Date().toISOString());
      const approverId = deleg?.fromId ?? user.id;
      if (!user.canApprove && !deleg) return <Panel className="grid gap-3 p-5"><h2 className="text-[17px] font-bold">You can review this proof</h2><p className="text-sm text-mute">Pin comments on the proof. Only an approver can decide{approvers.length ? `: ${approvers.map((u) => u.name).join(", ")}` : ""}. An approver can also delegate to you.</p>{progress}</Panel>;
      if (approvals.some((x) => (x.onBehalfOfId ?? x.by) === approverId)) return <Panel className="grid gap-3 p-5"><h2 className="flex items-center gap-2 text-[17px] font-bold"><CircleCheck size={20} className="text-green" />{deleg ? `${deleg.fromName} has approved v${v.n}` : `You approved v${v.n}`}</h2><p className="text-sm text-mute">Waiting for {need - have} more {need - have === 1 ? "approver" : "approvers"}. Any one of them can still reject or ask for changes.</p>{progress}</Panel>;
      const mine = steps?.find((x) => x.userId === approverId); const turn = steps?.find((x) => x.state === "turn");
      if (steps && !mine) return <Panel className="grid gap-3 p-5"><h2 className="text-[17px] font-bold">You are not on the approval chain</h2><p className="text-sm text-mute">{cust.name} approves through named people. You can pin comments, and your sales contact can add you to the chain.</p>{progress}</Panel>;
      if (steps && mine?.state === "waiting") return <Panel className="grid gap-3 p-5"><h2 className="text-[17px] font-bold">Waiting for {turn?.label} to approve first</h2><p className="text-sm text-mute">You are next after {turn?.name}. We will tell you the moment it is your turn. You can already read the proof and pin comments.</p>{progress}</Panel>;
      return (
        <Panel className="grid gap-2.5 p-5 ring-2 ring-yellow/70">
          <h2 className="text-[17px] font-bold">Your decision on v{v.n}{mine ? ` · ${mine.label}` : ""}</h2>
          <p className="mb-1 text-sm text-mute">{deleg ? `You are deciding for ${deleg.fromName} until ${fmtDateTime(deleg.until)}.` : "A decision applies to exactly this version. If it changes, you will be asked again."}</p>
          {progress}
          <Btn v="approve" size="lg" onClick={() => onOpen("approve")}><Check size={18} strokeWidth={3} />Approve this exact proof</Btn>
          <Btn size="lg" onClick={() => onOpen("CHANGES_REQUESTED")}>Request changes</Btn>
          <Btn v="danger" size="lg" onClick={() => onOpen("REJECTED")}>Reject</Btn>
        </Panel>
      );
    }
    return <Notice tone="yellow" title="Waiting for the customer" icon={<Info size={18} />}>{cust.name} can approve, reject or request changes. They were notified when QA passed this version.{progress && <div className="mt-3 text-ink">{progress}</div>}</Notice>;
  }
  if (v.status === "QA_PENDING") {
    if (user.role === "CUSTOMER") return <Notice tone="violet" title="Draft shared with you" icon={<Info size={18} />}>Our prepress lead is still checking this version. You can look at it and pin comments. We will ask for your decision once it passes.</Notice>;
    if (!can(user, "qa:review")) return <Notice tone="violet" title="In internal QA" icon={<ShieldCheck size={18} />}>Prepress lead is checking this version. The customer is only asked once it passes.</Notice>;
    const self = v.createdBy === user.id; const all = QA_CHECKS.every((c) => checks[c]);
    return (
      <Panel className="p-5 ring-2 ring-violet/50">
        <h2 className="mb-1 text-[17px] font-bold">QA checklist</h2>
        {self && <div className="my-2"><Notice tone="magenta" title="You made this proof">QA must be done by someone else.</Notice></div>}
        <fieldset disabled={self} className="mt-3 grid gap-2.5">
          {QA_CHECKS.map((c) => <Checkbox key={c} checked={!!checks[c]} onChange={(v) => setChecks({ ...checks, [c]: v })}>{c}</Checkbox>)}
          <Field label="Note (required to fail)">{(id) => <Textarea id={id} value={note} onChange={(e) => setNote(e.target.value)} className="min-h-16" />}</Field>
        </fieldset>
        <div className="mt-4 grid gap-2">
          <Btn v="primary" disabled={self || !all} onClick={() => report(act(qaDecision, { id: r.id, versionId: v.id, pass: true, checks, note }), "Passed QA. Customer notified.")}>Pass and send to customer</Btn>
          <Btn v="danger" disabled={self} onClick={() => report(act(qaDecision, { id: r.id, versionId: v.id, pass: false, checks, note }), "Returned to prepress.")}>Fail and return to prepress</Btn>
        </div>
      </Panel>
    );
  }
  if (d) {
    const ok = d.decision === "APPROVED";
    return (
      <Panel className={cn("relative p-5", ok ? "bg-green-soft ring-green/40" : "bg-magenta-soft ring-magenta/30")}>
        {ok && <span className={cn("absolute top-4 right-4 rounded-lg border-[3px] border-green px-3 py-1 text-sm font-extrabold tracking-wide text-green rotate-[-2deg]", stamp && "animate-stamp")}>APPROVED</span>}
        <h2 className="flex items-center gap-2 text-[17px] font-bold">{ok ? <CircleCheck className="text-green" size={20} /> : <CircleX className="text-magenta" size={20} />}{ok ? "Approved" : d.decision === "REJECTED" ? "Rejected" : "Changes requested"}</h2>
        <p className="mt-1 text-sm">{d.byName} · {fmtDateTime(d.at)}</p>
        {d.comment && <p className="mt-2 text-sm text-ink-3">“{d.comment}”</p>}
        <p className="mt-2 font-mono text-[11px] text-mute">Bound to {d.hash.slice(0, 20)}… · {d.method} · {d.termsVersion}</p>
        {ok && <Btn size="sm" className="mt-3" onClick={() => downloadText(`approval-receipt-${r.id}-v${v.n}.txt`, receipt(r, v, d))}><Download size={15} />Download approval receipt</Btn>}
      </Panel>
    );
  }
  return <Notice tone="yellow" title="QA did not pass this version" icon={<TriangleAlert size={18} />}>{v.qa?.note}</Notice>;
}
function ApproveModal({ open, onClose, r, v, onDone }: { open: boolean; onClose: () => void; r: Request; v: Version; onDone: () => void }) {
  const [ok, setOk] = useState(false); const [c, setC] = useState("");
  const app = useApp(); const cust = app?.db.customers.find((x) => x.id === r.customerId);
  return (
    <Modal open={open} onClose={onClose} title={`Approve v${v.n}`} sub="Please confirm. You are approving this exact file, not the artwork in general.">
      {cust && cust.approvalsRequired > 1 && <p className="mb-3 text-sm font-semibold text-yellow-ink">This proof needs {cust.approvalsRequired} approvals. Yours is one of them.</p>}
      <dl className="grid gap-2 rounded-xl bg-plate p-4 text-sm">
        {[["Artwork", r.title], ["Item", r.itemCode ?? "—"], ["Company", cust?.name ?? ""], ["Version", `v${v.n} · ${v.filename}`]].map(([k, val]) => <div key={k} className="grid grid-cols-[84px_1fr] gap-2"><dt className="text-mute">{k}</dt><dd className="font-semibold">{val}</dd></div>)}
        <div className="grid grid-cols-[84px_1fr] gap-2"><dt className="text-mute">SHA-256</dt><dd className="font-mono text-xs break-all">{v.sha256}</dd></div>
      </dl>
      <Checkbox className="mt-4" checked={ok} onChange={setOk}>I have checked every panel of this proof, including text, barcode and legal statements. I understand that screen preview can differ from print in colour.</Checkbox>
      <div className="mt-4"><Field label="Comment (optional)">{(id) => <Textarea id={id} value={c} onChange={(e) => setC(e.target.value)} className="min-h-16" />}</Field></div>
      <div className="mt-5 flex justify-end gap-2"><Btn onClick={onClose}>Back</Btn>
        <Btn v="approve" disabled={!ok} onClick={() => { if (report(act(decide, { id: r.id, versionId: v.id, decision: "APPROVED", comment: c }), `v${v.n} approved. Prepress has been notified.`)) { onClose(); onDone(); } else onClose(); }}>Approve v{v.n}</Btn></div>
    </Modal>
  );
}
function ReasonModal({ kind, onClose, r, v }: { kind: DecisionKind | null; onClose: () => void; r: Request; v: Version }) {
  const [t, setT] = useState(""); const [why, setWhy] = useState<string[]>([]); const rej = kind === "REJECTED";
  return (
    <Modal open={!!kind} onClose={onClose} title={rej ? `Reject v${v.n}` : `Request changes to v${v.n}`} sub={rej ? "Prepress will start a new version from your reason. Be specific." : "Tell prepress exactly what to change. You can also pin comments on the proof first."}>
      <div className="mb-4"><p className="mb-2 text-[13px] font-semibold">What is wrong? Choose all that apply.</p><ChipToggles label="Reasons" value={why} onChange={setWhy} options={REASONS} /></div>
      <Field label="Tell us more" hint="At least 10 characters.">{(id) => <Textarea id={id} value={t} onChange={(e) => setT(e.target.value)} autoFocus />}</Field>
      <div className="mt-5 flex justify-end gap-2"><Btn onClick={onClose}>Back</Btn>
        <Btn v={rej ? "danger" : "primary"} onClick={() => { const res = act(decide, { id: r.id, versionId: v.id, decision: kind!, comment: t, reasons: why }); if (report(res, rej ? "Proof rejected." : "Changes requested. Prepress will send a new version.")) { setT(""); setWhy([]); onClose(); } }}>{rej ? "Reject proof" : "Send change request"}</Btn></div>
    </Modal>
  );
}
function ReplaceModal({ open, onClose, r, v }: { open: boolean; onClose: () => void; r: Request; v: Version }) {
  const [f, setF] = useState<Picked[]>([]); const [msg, setMsg] = useState("");
  return (
    <Modal open={open} onClose={() => { setMsg(""); onClose(); }} title={`Replace v${v.n}?`} sub="Try it. The system will explain what happens, and log the attempt.">
      <DropZone files={f} onChange={(x) => { setF(x); setMsg(""); }} sampleName={v.filename} label="Drop the corrected file" />
      {msg && <div className="mt-4"><Notice tone="magenta" title="Replacement refused" icon={<Lock size={18} />}>{msg}</Notice></div>}
      <div className="mt-5 flex justify-end gap-2"><Btn onClick={() => { setMsg(""); onClose(); }}>Close</Btn>
        <Btn v="primary" disabled={!f[0]} onClick={() => { const res = act(attemptReplace, { id: r.id, versionId: v.id, file: f[0] }); if (!res.ok) setMsg(res.error); }}>Replace file</Btn></div>
    </Modal>
  );
}

export default function Page({ params }: { params: Promise<{ id: string; vid: string }> }) {
  const { id, vid } = use(params);
  return <Suspense><Viewer id={id} vid={vid} /></Suspense>;
}
