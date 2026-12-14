"use client";
import { Download, FileLock2, Lock, MailCheck, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Btn, Checkbox, Notice, PageHead, Panel, SectionTitle, report } from "@/components/ui";
import { approvedVersion, attemptReplace, auditHash } from "@/lib/engine";
import { downloadText } from "@/lib/format";
import { can } from "@/lib/perm";
import { REFUSED } from "@/lib/select";
import { sha256 } from "@/lib/sha256";
import { act, useApp } from "@/lib/store";

const SHOWN = ["Every proof version is fingerprinted (SHA-256) and locked. Nobody can overwrite it, not even Lumen Press.", "A decision is tied to that exact fingerprint. If the file changes, the approval no longer applies.", "The moment the last approver signs, everyone gets the approved PDF by email, as an attachment, with its fingerprint.", "Every action is written to an audit trail where each entry holds the one before it. A quiet edit breaks the chain and shows.", "A customer can only ever see their own company's orders. Attempts to look elsewhere are refused and recorded."];
const CONFIRM = ["Which cloud provider and which region (India hosting preferred)", "Encryption of files at rest and in transit", "Who at the hosting company, if anyone, can reach the data, and how that is logged", "Backups, and how long approved files are kept (the plan is one month in the cloud, then removed)", "How the audit trail's latest fingerprint is stored outside the app's reach", "A signed confidentiality declaration between Lumen Press and each customer"];
const VET = ["Independent security certificate on file (for example ISO 27001)", "Data stays in an agreed region", "Encryption at rest is on by default", "Backups are tested, not just taken", "Sub-processors are listed and approved", "Exit plan: full export, then verified deletion"];

export default function Trust() {
  const app = useApp(); const [tick, setTick] = useState<Record<string, boolean>>({});
  if (!app) return null;
  const { db, user } = app; const internal = can(user, "proof:register");
  const locked = db.requests.filter((r) => approvedVersion(r)).length; const refused = db.audit.filter((e) => REFUSED.has(e.action)).length; const mails = db.mail.filter((m) => m.attach).length;
  let prev = "GENESIS"; const intact = db.audit.every((e) => { const ok = e.prev === prev && e.hash === auditHash(e.prev, e.seq, e.at, e.actor, e.action, e.requestId, e.detail); prev = e.hash; return ok; });
  const target = db.requests.find((r) => approvedVersion(r));
  const tryIt = () => {
    if (!target) return;
    const v = approvedVersion(target)!; const bytes = `${v.sha256}-edited-${Date.now()}`;
    const res = act(attemptReplace, { id: target.id, versionId: v.id, file: { name: v.filename, size: v.size, mime: v.mime, sha256: sha256(bytes) } });
    report({ ok: false, error: res.ok ? "Unexpectedly accepted." : res.error }, "");
  };
  const note = () => downloadText("artwork-hub-security-note.txt", ["ARTWORK CONTROL HUB: SECURITY NOTE (DRAFT)", "", "What an approved artwork guarantees", ...SHOWN.map((x) => `- ${x}`), "", "Still to be agreed for production", ...CONFIRM.map((x) => `- ${x}`), "", "Hosting vetting checklist", ...VET.map((x) => `[${tick[x] ? "x" : " "}] ${x}`), "", "This is a draft for discussion. The mock-up demonstrates the first list only; nothing here is a certification."].join("\n"));

  return (
    <>
      <PageHead title="Security and trust" sub="What makes an approved artwork safe to rely on, and what still needs agreeing before this goes live."
        actions={<Btn onClick={note}><Download size={16} />Download the security note</Btn>} />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {([[Lock, "Approved proofs locked", String(locked), "bg-green-soft text-green"], [FileLock2, "Changes refused so far", String(refused), "bg-magenta-soft text-magenta"], [MailCheck, "Approved copies emailed", String(mails), "bg-cyan-soft text-cyan"], [ShieldCheck, "Audit trail", intact ? "Intact" : "Broken", intact ? "bg-green-soft text-green" : "bg-magenta-soft text-magenta"]] as const).map(([Icon, k, v, tone]) => (
          <Panel key={k} className="flex items-center gap-4 p-4"><span className={`grid size-11 place-items-center rounded-xl ${tone}`}><Icon size={20} /></span><span><p className="text-2xl font-extrabold tnum">{v}</p><p className="text-[13px] text-mute">{k}</p></span></Panel>
        ))}
      </div>
      <Panel className="mb-6 p-5">
        <h2 className="text-[17px] font-bold">The “missing letter” test</h2>
        <p className="mt-1 max-w-[70ch] text-[15px] text-ink-3">A customer approves a proof. Weeks later a letter is missing on the printed pack, and someone suspects the approved file was edited. Here, that cannot happen quietly: the file is locked, the approval names its fingerprint, and the customer already holds a copy by email. If the mistake was ours, we own it. If the customer approved a wrong proof, they do.</p>
        {internal && target && <div className="mt-4 flex flex-wrap items-center gap-3"><Btn v="danger" onClick={tryIt}>Try to swap the approved file on {target.title}</Btn><span className="text-sm text-mute">The system refuses and writes the attempt to the audit trail.</span></div>}
      </Panel>
      <div className="grid gap-6 lg:grid-cols-2">
        <div><SectionTitle>Shown in this mock-up</SectionTitle><Panel className="p-5"><ul className="grid gap-3 text-sm">{SHOWN.map((x) => <li key={x} className="flex gap-2.5"><ShieldCheck size={17} className="mt-0.5 shrink-0 text-green" />{x}</li>)}</ul></Panel></div>
        <div><SectionTitle>To agree before going live</SectionTitle><Panel className="p-5"><ul className="grid gap-3 text-sm">{CONFIRM.map((x) => <li key={x} className="flex gap-2.5"><span className="mt-1.5 size-2 shrink-0 rounded-full bg-yellow" />{x}</li>)}</ul></Panel></div>
      </div>
      <SectionTitle>Whose data this is</SectionTitle>
      <Notice tone="cyan" title="Between Lumen Press and the customer, and nobody else" icon={<Lock size={18} />}>Customer artwork is the customer's intellectual property and often sits under an NDA. It is kept in Lumen Press's own cloud space, shown only to that customer and to Lumen Press's team, and never shared with anyone else. A signed declaration to this effect is part of go-live.</Notice>
      <SectionTitle>Choosing the cloud provider</SectionTitle>
      <Panel className="p-5"><p className="mb-3 text-sm text-mute">A working checklist for the vetting conversation. Ticks are kept on this screen only.</p><div className="grid gap-3 sm:grid-cols-2">{VET.map((x) => <Checkbox key={x} checked={!!tick[x]} onChange={(v) => setTick({ ...tick, [x]: v })}>{x}</Checkbox>)}</div></Panel>
    </>
  );
}
