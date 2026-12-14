"use client";
import { Mail, MessageCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { DueTag } from "@/components/bits";
import { Avatar, Btn, Chip, Empty, Modal, PageHead, Panel, report } from "@/components/ui";
import { holders } from "@/lib/chain";
import { chase } from "@/lib/engine";
import { can } from "@/lib/perm";
import { act, useApp } from "@/lib/store";
import type { Request } from "@/lib/types";

const age = (iso: string, now: number) => { const h = Math.max(0, (now - Date.parse(iso)) / 36e5); return h < 1 ? "under an hour" : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} days`; };
type Wa = { name: string; mobile: string; text: string; link: string }[];

export default function FollowUps() {
  const app = useApp(); const [wa, setWa] = useState<{ title: string; list: Wa } | null>(null);
  if (!app) return null;
  const { db, user } = app; const now = Date.now();
  if (!can(user, "request:triage")) return <Panel><Empty title="Not available for your role" body="Follow-ups are for sales and account managers." /></Panel>;
  const mine = user.role === "SALES" ? db.requests.filter((r) => user.customerIds?.includes(r.customerId)) : db.requests;
  const rows = mine.filter((r) => r.status === "CUSTOMER_APPROVAL_PENDING").map((r) => {
    const v = r.versions.at(-1)!; const cu = db.customers.find((c) => c.id === r.customerId)!; const who = holders(cu, v, db.users);
    const since = v.decisions.filter((d) => d.decision === "APPROVED").map((d) => d.at).sort().at(-1) ?? r.statusSince;
    const nudge = db.audit.filter((e) => e.action === "CHASE_SENT" && e.requestId === r.id).at(-1);
    return { r, v, cu, who, since, hrs: (now - Date.parse(since)) / 36e5, nudge };
  }).sort((a, b) => b.hrs - a.hrs);
  const slow = rows.filter((x) => x.hrs >= 24).length; const soon = rows.filter((x) => Date.parse(x.r.due) - now < 3 * 864e5).length;
  const send = (r: Request, channel: "EMAIL" | "WHATSAPP") => {
    const res = act(chase, { id: r.id, channel });
    if (!report(res, channel === "EMAIL" ? `Reminder emailed about ${r.title}.` : "Message ready. Open WhatsApp to send it.")) return;
    if (channel === "WHATSAPP" && res.ok) setWa({ title: r.title, list: res.value });
  };
  const href = (p: Wa[number]) => `https://wa.me/91${p.mobile}?text=${encodeURIComponent(p.text.replace("{link}", `${location.origin}${p.link}`))}`;

  return (
    <>
      <PageHead title="Follow-ups" sub="Proofs waiting for a customer to decide, longest wait first. Remind the person holding it, by email or WhatsApp." />
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {([["Waiting on customers", rows.length], ["Waiting a day or more", slow], ["Needed within 3 days", soon]] as const).map(([k, n]) => <Panel key={k} className="p-4"><p className="text-3xl font-extrabold tnum">{n}</p><p className="text-sm text-mute">{k}</p></Panel>)}
      </div>
      <Panel className="overflow-x-auto scroll-thin">
        {rows.length === 0 ? <Empty title="Nobody is keeping us waiting" body="When a proof goes to a customer it appears here until they decide." /> : (
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="border-b border-line bg-plate/60 text-[13px] text-mute"><tr>{["Order", "Holding it", "Waiting", "Needed by", "Last nudge", ""].map((h, i) => <th key={i} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line-2">
              {rows.map(({ r, v, cu, who, since, hrs, nudge }) => (
                <tr key={r.id} className="align-top">
                  <td className="px-4 py-3"><Link href={`/orders/${r.id}`} className="font-bold hover:underline">{r.title}</Link><span className="block text-xs text-mute">{cu.name} · v{v.n}</span></td>
                  <td className="px-4 py-3"><div className="grid gap-1.5">{who.map((u) => <span key={u.id} className="flex items-center gap-2"><Avatar u={u} size={24} /><b>{u.name}</b>{cu.chain?.find((s) => s.userId === u.id) && <Chip tone="violet">{cu.chain.find((s) => s.userId === u.id)!.label}</Chip>}</span>)}</div></td>
                  <td className={`px-4 py-3 font-semibold ${hrs >= 24 ? "text-magenta" : ""}`}>{age(since, now)}</td>
                  <td className="px-4 py-3"><DueTag iso={r.due} /></td>
                  <td className="px-4 py-3 text-[13px] text-mute">{nudge ? `${age(nudge.at, now)} ago` : "Not yet"}</td>
                  <td className="px-4 py-3"><div className="flex justify-end gap-1.5"><Btn size="sm" onClick={() => send(r, "EMAIL")}><Mail size={14} />Email</Btn><Btn size="sm" v="primary" onClick={() => send(r, "WHATSAPP")}><MessageCircle size={14} />WhatsApp</Btn></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
      <Modal open={!!wa} onClose={() => setWa(null)} title="Send on WhatsApp" sub={wa ? `${wa.title}. Each button opens a chat with the message ready. You press send.` : ""}>
        <ul className="grid gap-3">{wa?.list.map((p) => (
          <li key={p.mobile} className="rounded-xl bg-plate p-3.5"><p className="font-bold">{p.name} <span className="font-mono text-xs font-normal text-mute">+91 {p.mobile}</span></p><p className="mt-1 text-[13px] text-mute">{p.text.replace("{link}", "…review link…")}</p>
            <a href={href(p)} target="_blank" rel="noreferrer" className="mt-2.5 inline-flex h-9 items-center gap-2 rounded-lg bg-green px-3.5 text-sm font-semibold text-white hover:bg-[#0e6d4e]"><MessageCircle size={15} />Open WhatsApp</a></li>
        ))}</ul>
        <div className="mt-5 flex justify-end"><Btn onClick={() => setWa(null)}>Done</Btn></div>
      </Modal>
    </>
  );
}
