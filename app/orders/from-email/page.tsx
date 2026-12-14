"use client";
import { Mail } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { DropZone, type Picked } from "@/components/DropZone";
import { AddCustomerModal, AddItemModal } from "@/components/Quick";
import { Btn, DatePicker, Empty, Field, Input, Notice, PageHead, Panel, Select, Textarea, isoDate, report } from "@/components/ui";
import { createFromEmail } from "@/lib/engine";
import { can } from "@/lib/perm";
import { act, useApp } from "@/lib/store";
import { visibleRequests } from "@/lib/select";

const clean = (s: string) => s.replace(/^((re|fwd?|fw)\s*:\s*)+/i, "").trim();

/** Assisted email intake: sales pastes the email, we suggest customer, title and item. Sales confirms before anything is created. */
export default function FromEmail() {
  const app = useApp(); const router = useRouter();
  const [f, setF] = useState({ from: "", subject: "", body: "", customerId: "", itemCode: "", title: "", due: new Date(Date.now() + 10 * 86400_000).toISOString().slice(0, 10) });
  const [files, setFiles] = useState<Picked[]>([]);
  const [cm, setCm] = useState<string | null>(null); const [im, setIm] = useState<string | null>(null); // typed in a dropdown with no match yet
  const hint = useMemo(() => {
    if (!app) return null;
    const { db } = app; const addr = f.from.trim().toLowerCase(); const domain = addr.split("@")[1];
    const byContact = db.users.find((u) => u.email?.toLowerCase() === addr);
    const byDomain = db.customers.find((c) => c.domain === domain);
    const cid = f.customerId || byContact?.customerId || byDomain?.id || "";
    const text = `${f.subject} ${f.body}`.toLowerCase();
    const items = db.items.filter((i) => (!cid || i.customerId === cid) && i.description.toLowerCase().split(" ").filter((w) => w.length > 3).some((w) => text.includes(w)))
      .sort((a, b) => Number(text.includes(b.description.toLowerCase().split(" ").slice(0, 2).join(" "))) - Number(text.includes(a.description.toLowerCase().split(" ").slice(0, 2).join(" ")))).slice(0, 4);
    return { cid, matchedBy: byContact ? "contact" : byDomain ? "domain" : "", items };
  }, [app, f.from, f.subject, f.body, f.customerId]);
  if (!app || !hint) return null;
  const { db, user } = app;
  if (!can(user, "item:map")) return <Panel><Empty title="Not available for your role" /></Panel>;
  const mine = db.customers.filter((c) => visibleRequests(db, user).some((r) => r.customerId === c.id) || user.customerIds?.includes(c.id));
  const cid = hint.cid;
  const item = f.itemCode || (hint.items.length === 1 ? hint.items[0].code : "");
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  function submit() {
    const c = db.customers.find((x) => x.id === cid);
    if (!c) return report({ ok: false, error: "Choose which customer this email is from." }, "");
    if (!files.length) return report({ ok: false, error: "Attach the files from the email." }, "");
    const res = act(createFromEmail, {
      from: f.from, subject: f.subject, body: f.body, customerId: c.id, title: f.title || clean(f.subject), brand: c.name.split(" ")[0], product: db.items.find((i) => i.code === item)?.description ?? clean(f.subject),
      itemCode: item || undefined, due: new Date(f.due + "T12:00:00+05:30").toISOString(), priority: "NORMAL",
      spec: { size: "To be confirmed", substrate: "To be confirmed", process: "To be confirmed", colors: "To be confirmed", finish: "To be confirmed", netContent: "—", barcode: "To be confirmed", notes: "Taken from an email. Confirm details with the customer." },
      sources: files.map(({ name, size, sha256, mime }) => ({ name, size, sha256, mime })),
    });
    if (report(res, "Order created from the email.") && res.ok) router.push(`/orders/${res.value}`);
  }

  return (
    <>
      <PageHead title="Register an order from email" sub="Paste the email, add its attachments, and check what we guessed. Nothing is created until you confirm." actions={<Link href="/orders/new" className="text-sm font-semibold text-cyan hover:underline">Use the full form instead</Link>} />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_380px]">
        <Panel className="grid gap-5 p-6">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="From">{(id) => <Input id={id} type="email" value={f.from} onChange={(e) => set("from", e.target.value)} placeholder="ishita@kestrel.example" />}</Field>
            <Field label="Subject">{(id) => <Input id={id} value={f.subject} onChange={(e) => set("subject", e.target.value)} placeholder="Fwd: Orange Zest sleeve - new artwork" />}</Field>
          </div>
          <Field label="Email text">{(id) => <Textarea id={id} className="min-h-40" value={f.body} onChange={(e) => set("body", e.target.value)} placeholder="Paste the email body here" />}</Field>
          <div className="grid gap-5 border-t border-line-2 pt-5 sm:grid-cols-2">
            <Field label="Customer" hint={hint.matchedBy ? `Matched from the sender's ${hint.matchedBy === "contact" ? "address" : "domain"}.` : "Not matched. Pick one."}>{(id) => (
              <Select id={id} value={cid} create={can(user, "contacts:manage") ? { label: "customer", onCreate: (t) => setCm(t) } : undefined} onChange={(e) => set("customerId", e.target.value)}><option value="">Choose a customer…</option>{mine.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
            )}</Field>
            <Field label="Item code" hint={hint.items.length > 1 ? `${hint.items.length} items look similar. Check before choosing.` : hint.items.length === 1 ? "Suggested from the email text." : "No suggestion. Leave blank to map later."}>{(id) => (
              <Select id={id} value={item} create={cid ? { label: "item code", onCreate: (t) => setIm(t) } : undefined} onChange={(e) => set("itemCode", e.target.value)}><option value="">Map later</option>{db.items.filter((i) => !cid || i.customerId === cid).map((i) => <option key={i.code} value={i.code}>{i.code} — {i.description}</option>)}</Select>
            )}</Field>
            <Field label="Order title" hint="Suggested from the subject.">{(id) => <Input id={id} value={f.title} onChange={(e) => set("title", e.target.value)} placeholder={clean(f.subject) || "Artwork title"} />}</Field>
            <Field label="Needed by">{(id) => <DatePicker id={id} value={f.due} min={isoDate(new Date())} onChange={(v) => set("due", v)} />}</Field>
          </div>
        </Panel>
        <div className="scroll-thin grid content-start gap-4 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:pr-1">
          <Panel className="p-5"><h2 className="mb-3 text-[17px] font-bold">Attachments</h2><DropZone multiple files={files} onChange={setFiles} sampleName="email_attachment_artwork.pdf" /></Panel>
          <Notice tone="cyan" title="Kept with the order" icon={<Mail size={18} />}>The email text is saved as the first message, and the order is marked as coming from email.</Notice>
          <Btn v="primary" size="lg" onClick={submit}>Create order</Btn>
        </div>
      </div>
      <AddCustomerModal open={cm !== null} name={cm ?? ""} onClose={() => setCm(null)} onCreated={(id) => { set("customerId", id); set("itemCode", ""); }} />
      <AddItemModal open={im !== null} typed={im ?? ""} customerId={cid} customerName={db.customers.find((c) => c.id === cid)?.name ?? ""} onClose={() => setIm(null)} onCreated={(code) => set("itemCode", code)} />
    </>
  );
}
