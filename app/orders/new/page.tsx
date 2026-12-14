"use client";
import { PROCESSES } from "@/lib/processes";
import { Info, Wand2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DropZone, type Picked } from "@/components/DropZone";
import { AddCustomerModal, AddItemModal } from "@/components/Quick";
import { Btn, DatePicker, Field, Input, LinkBtn, Notice, PageHead, Panel, MultiSelect, Select, Switch, Textarea, isoDate, report, toast } from "@/components/ui";
import { createRequest } from "@/lib/engine";
import { useList } from "@/lib/lists";
import { can } from "@/lib/perm";
import { sha256 } from "@/lib/sha256";
import { act, useApp } from "@/lib/store";

const MATERIALS = ["350 gsm folding box board", "300 gsm SBS", "E-flute corrugated", "BOPP film", "Paper label stock"];
const PRINT_PROCESSES = ["Offset", "Flexo", "Gravure", "Digital"];
const PALETTES: [string, string][] = [["#1F7A4D", "#F2B705"], ["#0A7EA8", "#F2B705"], ["#C4206F", "#0A7EA8"], ["#6B4BC4", "#F2B705"], ["#E8590C", "#12805C"]];
// One-click demo data. Each click takes the next sample, so repeated orders do not look identical.
const SAMPLES = [
  { size: "230 × 330 × 80 mm", substrate: MATERIALS[0], process: "Offset", colors: "CMYK + PMS 7739 C", finish: "Matt varnish, foil on logo", netContent: "400 g", steps: ["Offset printing", "Aqueous varnish", "Hot foil", "Die cutting", "Gluing"], notes: "Keep the allergen box in the bottom right. The barcode must scan at grade B or better." },
  { size: "60 × 190 mm wrap-around", substrate: MATERIALS[3], process: "Flexo", colors: "CMYK + 2 Pantone", finish: "Gloss varnish", netContent: "1 L", steps: ["Lamination", "Perforation"], notes: "Match the green to the print approved last year." },
  { size: "120 × 85 × 35 mm", substrate: MATERIALS[1], process: "Digital", colors: "CMYK", finish: "Soft-touch lamination, spot UV on logo", netContent: "60 g", steps: ["Digital printing", "Lamination", "Spot UV", "Die cutting"], notes: "Show the new vegan logo. Remove the old recycling icon." },
];
const FALLBACK = ["Crunch Granola 400g carton", "Mango Fizz 1L label", "Protein Bar 60g carton"];
const inTwoWeeks = () => new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);

export default function NewRequest() {
  const app = useApp();
  const router = useRouter();
  const [f, setF] = useState({ customerId: "", title: "", product: "", ref: "", itemCode: "", size: "", substrate: "350 gsm folding box board", process: "Offset", colors: "", finish: "", netContent: "", barcode: "EAN-13", due: inTwoWeeks(), po: "", notes: "", urgent: false });
  const [files, setFiles] = useState<Picked[]>([]);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [procs, setProcs] = useState<string[]>([]); const [fills, setFills] = useState(0);
  const [cm, setCm] = useState<string | null>(null); const [im, setIm] = useState<string | null>(null); // what was typed in a dropdown that has no match yet
  const materials = useList("material", MATERIALS); const processes = useList("process", PRINT_PROCESSES); const steps = useList("steps", PROCESSES);
  if (!app) return null;
  const { db, user } = app;
  if (!can(user, "request:create")) return <Panel className="p-8"><p className="font-bold">Your role cannot create requests.</p></Panel>;

  const isCust = user.role === "CUSTOMER";
  const customers = isCust ? db.customers.filter((c) => c.id === user.customerId) : user.role === "SALES" ? db.customers.filter((c) => user.customerIds?.includes(c.id)) : db.customers;
  const cid = isCust ? user.customerId! : f.customerId || customers[0]?.id;
  const customer = db.customers.find((c) => c.id === cid);
  const items = db.items.filter((i) => i.customerId === cid);
  const set = (k: keyof typeof f, v: string | boolean) => setF((p) => ({ ...p, [k]: v }));

  function fillSample() {
    const s = SAMPLES[fills % SAMPLES.length]; const it = items.length ? items[fills % items.length] : undefined; const title = it?.description ?? FALLBACK[fills % FALLBACK.length]; const product = title.replace(/\s+\d.*$/, "").split(" ").slice(0, 3).join(" ");
    setF((p) => ({ ...p, title, product, ref: isCust ? `SMP-${100 + fills}` : "", itemCode: isCust ? "" : it?.code ?? "", po: `PO-${2600 + fills}`, size: s.size, substrate: s.substrate, process: s.process, colors: s.colors, finish: s.finish, netContent: s.netContent, notes: s.notes, due: new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10), urgent: false }));
    setProcs(s.steps); setFiles([{ name: `${product.replace(/\s+/g, "_")}_brief.pdf`, size: 2_400_000 + fills * 130_000, mime: "application/pdf", sha256: sha256(`${title}:${fills}:${Date.now()}`), demo: true }]); setErrs({}); setFills(fills + 1);
    toast("Sample order filled in. Change anything, then send it.");
  }

  function submit() {
    const e: Record<string, string> = {};
    if (f.title.trim().length < 3) e.title = "Give the artwork a title, for example “Crunch Granola 400g carton”.";
    if (!f.product.trim()) e.product = "Enter the product name as it appears on pack.";
    if (!files.length) e.files = "Attach at least one source file, such as the brief or existing artwork.";
    if (!f.due) e.due = "Choose the date you need the approved artwork by.";
    setErrs(e);
    if (Object.keys(e).length) return;
    const res = act(createRequest, {
      customerId: cid!, title: f.title, itemCode: f.itemCode || undefined, brand: customer!.name.split(" ")[0], product: f.product, customerRef: f.ref || undefined,
      due: new Date(f.due + "T12:00:00+05:30").toISOString(), priority: f.urgent ? "URGENT" : "NORMAL", poRef: f.po || undefined,
      processes: procs, palette: PALETTES[(f.title.length + f.product.length) % PALETTES.length],
      spec: { size: f.size || "To be confirmed", substrate: f.substrate, process: f.process, colors: f.colors || "To be confirmed", finish: f.finish || "None specified", netContent: f.netContent || "—", barcode: f.barcode, notes: f.notes },
      sources: files.map(({ name, size, sha256, mime }) => ({ name, size, sha256, mime })),
    });
    if (report(res, "Order sent to the factory.") && res.ok) router.push(`/orders/${res.value}`);
  }

  return (
    <>
      <PageHead title="New artwork order" sub="Tell us what you need once. Sales maps it to the right item code and prepress picks it up. You will see every step, with no calls needed." actions={<><Btn onClick={fillSample}><Wand2 size={16} />Fill with sample data</Btn>{can(user, "item:map") && <LinkBtn href="/orders/from-email">Register from an email</LinkBtn>}</>} />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_380px]">
        <Panel className="grid gap-5 p-6">
          {!isCust && (
            <Field label="Customer">{(id) => <Select id={id} value={cid} create={can(user, "contacts:manage") ? { label: "customer", onCreate: (t) => setCm(t) } : undefined} onChange={(e) => { set("customerId", e.target.value); set("itemCode", ""); }}>{customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>}</Field>
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Artwork title" error={errs.title}>{(id) => <Input id={id} value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="Crunch Granola 400g carton" />}</Field>
            <Field label="Product name" error={errs.product} hint="As printed on the pack.">{(id) => <Input id={id} value={f.product} onChange={(e) => set("product", e.target.value)} placeholder="Crunch Granola" />}</Field>
            {isCust ? (
              <Field label="Your SKU or reference" hint="Optional. Sales will match it to our item code.">{(id) => <Input id={id} value={f.ref} onChange={(e) => set("ref", e.target.value)} placeholder="GL-GRAN-400" />}</Field>
            ) : (
              <Field label="Item code" hint="Picked from the item list. Only this customer’s items are listed.">{(id) => (
                <Select id={id} value={f.itemCode} create={cid ? { label: "item code", onCreate: (t) => setIm(t) } : undefined} onChange={(e) => set("itemCode", e.target.value)}><option value="">Not mapped yet</option>{items.map((i) => <option key={i.code} value={i.code}>{i.code} — {i.description}</option>)}</Select>
              )}</Field>
            )}
            <Field label="Customer PO or job reference" hint="Optional.">{(id) => <Input id={id} value={f.po} onChange={(e) => set("po", e.target.value)} />}</Field>
          </div>

          <fieldset className="grid gap-5 border-t border-line-2 pt-5">
            <legend className="mb-1 text-[15px] font-bold">Print details</legend>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Size">{(id) => <Input id={id} value={f.size} onChange={(e) => set("size", e.target.value)} placeholder="230 × 330 × 80 mm" />}</Field>
              <Field label="Material">{(id) => (
                <Select id={id} value={f.substrate} create={{ label: "material", needsText: true, onCreate: (t) => { const v = materials.add(t); if (v) set("substrate", v); } }} onChange={(e) => set("substrate", e.target.value)}>{materials.options.map((o) => <option key={o}>{o}</option>)}</Select>
              )}</Field>
              <Field label="Printing process">{(id) => <Select id={id} value={f.process} create={{ label: "process", needsText: true, onCreate: (t) => { const v = processes.add(t); if (v) set("process", v); } }} onChange={(e) => set("process", e.target.value)}>{processes.options.map((o) => <option key={o}>{o}</option>)}</Select>}</Field>
              <Field label="Colours" hint="CMYK plus any Pantone references.">{(id) => <Input id={id} value={f.colors} onChange={(e) => set("colors", e.target.value)} placeholder="CMYK + PMS 7739 C" />}</Field>
              <Field label="Finish">{(id) => <Input id={id} value={f.finish} onChange={(e) => set("finish", e.target.value)} placeholder="Matt varnish, foil on logo" />}</Field>
              <div className="sm:col-span-2"><Field label="Steps after printing" hint="Foil, embossing, varnish and so on. This travels with the approval.">{(id) => <MultiSelect id={id} value={procs} onChange={setProcs} create={{ label: "step", needsText: true, onCreate: (t) => { const v = steps.add(t); if (v && !procs.includes(v)) setProcs([...procs, v]); } }} options={steps.options.map((p) => ({ value: p, label: p }))} placeholder="Choose any that apply" />}</Field></div>
              <Field label="Net content on pack">{(id) => <Input id={id} value={f.netContent} onChange={(e) => set("netContent", e.target.value)} placeholder="400 g" />}</Field>
            </div>
            <Field label="Anything we should know" hint="Mandatory text, claims, or things that went wrong last time.">{(id) => <Textarea id={id} value={f.notes} onChange={(e) => set("notes", e.target.value)} />}</Field>
          </fieldset>
          <div className="grid items-end gap-5 border-t border-line-2 pt-5 sm:grid-cols-2">
            <Field label="Approved artwork needed by" error={errs.due}>{(id) => <DatePicker id={id} value={f.due} min={isoDate(new Date())} onChange={(v) => set("due", v)} />}</Field>
            <div className="flex h-10 items-center"><Switch checked={f.urgent} onChange={(v) => set("urgent", v)}><b>This is urgent</b></Switch></div>
          </div>
        </Panel>

        <div className="scroll-thin grid content-start gap-4 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:pr-1">
          <Panel className="p-5">
            <h2 className="mb-3 text-[17px] font-bold">Source files</h2>
            <DropZone multiple files={files} onChange={setFiles} sampleName={`${(f.product || "Artwork").replace(/\s+/g, "_")}_brief.pdf`} />
            {errs.files && <p className="mt-2 text-[13px] font-medium text-magenta" role="alert">{errs.files}</p>}
            <p className="mt-3 text-xs text-mute">Each file is fingerprinted with SHA-256 in your browser, so we can always prove which bytes you sent.</p>
          </Panel>
          <Notice tone="cyan" title="What happens next" icon={<Info size={18} />}>
            {isCust ? "Sales confirms the item code, prepress prepares a proof, we check it, then it appears in your approval inbox." : "Mapped orders go straight to the prepress queue."}
          </Notice>
          <Btn v="primary" size="lg" onClick={submit}>Send order</Btn>
        </div>
      </div>
      <AddCustomerModal open={cm !== null} name={cm ?? ""} onClose={() => setCm(null)} onCreated={(id) => { set("customerId", id); set("itemCode", ""); }} />
      <AddItemModal open={im !== null} typed={im ?? ""} customerId={cid ?? ""} customerName={customer?.name ?? ""} onClose={() => setIm(null)} onCreated={(code) => set("itemCode", code)} />
    </>
  );
}
