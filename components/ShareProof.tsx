"use client";
// "Share with customer": staff pick contacts and a channel. Before QA passes it is a preview (look and comment, no decision).
import { Check, Copy, MessageCircle, Share2, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { shareProof } from "@/lib/engine";
import { copyText, fmtDateTime } from "@/lib/format";
import { can } from "@/lib/perm";
import { act, useApp } from "@/lib/store";
import type { Request, Version } from "@/lib/types";
import { MultiSelect } from "./controls";
import { Btn, Field, Modal, Notice, Segmented, Textarea, report, toast } from "./ui";

type Wa = { name: string; mobile: string; text: string; link: string }[];

export function ShareProof({ r, v }: { r: Request; v: Version }) {
  const app = useApp(); const [open, setOpen] = useState(false); const [to, setTo] = useState<string[]>([]);
  const [ch, setCh] = useState<"EMAIL" | "WHATSAPP">("EMAIL"); const [note, setNote] = useState(""); const [wa, setWa] = useState<Wa | null>(null);
  if (!app || !can(app.user, "request:triage") || v.supersededBy || !["QA_PENDING", "AWAITING_CUSTOMER", "APPROVED"].includes(v.status)) return null;
  // owner or admin: the customer is asked to approve now, and internal QA is skipped on the record
  const { db, user } = app; const ask = v.status === "QA_PENDING" && (user.role === "OWNER" || user.role === "ADMIN"); const cust = db.customers.find((c) => c.id === r.customerId);
  const people = db.users.filter((u) => u.customerId === r.customerId && u.active !== false);
  const path = v.link ? `/review/${v.link.token}` : `/orders/${r.id}/proof/${v.id}`;
  const send = () => {
    const res = act(shareProof, { id: r.id, vid: v.id, toIds: to, channel: ch, note, askApproval: ask });
    if (!report(res, ch === "EMAIL" ? `${ask ? "Sent for approval to" : "Shared with"} ${to.length} contact${to.length === 1 ? "" : "s"} by email.` : "Message ready. Open WhatsApp to send it.") || !res.ok) return;
    setOpen(false); setNote(""); if (ch === "WHATSAPP") setWa(res.value);
  };
  const href = (p: Wa[number]) => `https://wa.me/91${p.mobile}?text=${encodeURIComponent(p.text.replace("{link}", `${location.origin}${p.link}`))}`;
  return (
    <>
      <Btn size="sm" onClick={() => { setTo(people.filter((u) => u.canApprove).map((u) => u.id)); setOpen(true); }}><Share2 size={15} />Share with customer</Btn>
      {v.qaSkipped && !v.qa && <p className="basis-full text-xs font-semibold text-magenta">Sent for approval before internal QA by {v.qaSkipped.byName} on {fmtDateTime(v.qaSkipped.at)}.</p>}
      {v.preview && !v.qaSkipped && <p className="basis-full text-xs text-mute">Preview shared with {cust?.name} on {fmtDateTime(v.preview.at)} by {v.preview.byName}.</p>}
      <Modal open={open} onClose={() => setOpen(false)} title="Share with customer" sub={`${r.title} · v${v.n}`}>
        <div className="grid gap-4">
          {v.link
            ? <Notice tone="cyan" title="Already with the customer">They get the review link, the same one approvers use to decide.</Notice>
            : ask
              ? <Notice tone="yellow" title="Skips internal QA" icon={<TriangleAlert size={18} />}>They get the approval buttons straight away. The audit trail records that QA was skipped, and that you did it.</Notice>
              : <Notice tone="violet" title="Draft preview">They can look and pin comments. They cannot approve until this version passes QA. Nothing here counts as a decision.{v.status === "QA_PENDING" ? " Only the owner or an admin can ask for approval before QA." : ""}</Notice>}
          <Field label="Who should get it">{(id) => <MultiSelect id={id} value={to} onChange={setTo} placeholder="Choose contacts" options={people.map((u) => ({ value: u.id, label: u.name, hint: `${u.canApprove ? "Approver" : "Reviewer"}${u.mobile ? ` · ${u.mobile}` : ""}` }))} />}</Field>
          <Segmented label="Send by" value={ch} onChange={setCh} options={[{ id: "EMAIL", label: "Email" }, { id: "WHATSAPP", label: "WhatsApp" }]} />
          <Field label="Message" hint="Optional. Added to the message they receive.">{(id) => <Textarea id={id} className="min-h-20" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Please look at the colours on the front panel." />}</Field>
          <button type="button" onClick={async () => toast((await copyText(`${location.origin}${path}`)) ? "Link copied. They sign in with their mobile number to open it." : "Copy was blocked. Select the link by hand.", "ok")} className="flex items-center gap-2 text-left text-sm font-semibold text-cyan hover:underline"><Copy size={15} />Copy the link instead</button>
          <div className="flex justify-end gap-2"><Btn onClick={() => setOpen(false)}>Back</Btn><Btn v="primary" disabled={!to.length} onClick={send}><Check size={16} />{ask ? "Send for approval" : "Share"}</Btn></div>
        </div>
      </Modal>
      <Modal open={!!wa} onClose={() => setWa(null)} title="Send on WhatsApp" sub={wa ? `${r.title}. Each button opens a chat with the message ready. You press send.` : ""}>
        <ul className="grid gap-3">{wa?.map((p) => (
          <li key={p.mobile} className="rounded-xl bg-plate p-3.5"><p className="font-bold">{p.name} <span className="font-mono text-xs font-normal text-mute">+91 {p.mobile}</span></p><p className="mt-1 text-[13px] text-mute">{p.text.replace("{link}", "…link…")}</p>
            <a href={href(p)} target="_blank" rel="noreferrer" className="mt-2.5 inline-flex h-9 items-center gap-2 rounded-lg bg-green px-3.5 text-sm font-semibold text-white hover:bg-[#0e6d4e]"><MessageCircle size={15} />Open WhatsApp</a></li>
        ))}</ul>
        <div className="mt-5 flex justify-end"><Btn onClick={() => setWa(null)}>Done</Btn></div>
      </Modal>
    </>
  );
}
