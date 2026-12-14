"use client";
import { useList } from "@/lib/lists";
import { Check } from "lucide-react";
import { useState } from "react";
import { SlaTag } from "@/components/bits";
import { Btn, Chip, Empty, Field, Input, Notice, PageHead, Panel, Segmented, Select, Stepper, report } from "@/components/ui";
import { setSla, slaSweep } from "@/lib/engine";
import { SLA_STAGES, slaOf } from "@/lib/sla";
import { act } from "@/lib/store";
import type { Sla } from "@/lib/types";
import { cn } from "@/lib/format";
import { can, PERMS, ROLE_LABEL, type Perm } from "@/lib/perm";
import { useApp } from "@/lib/store";
import type { Role } from "@/lib/types";

const PERM_LABEL: Record<Perm, string> = {
  "request:create": "Create artwork requests", "item:map": "Map item codes", "request:triage": "Hold, cancel, ask the customer", "proof:register": "Register proof versions",
  "qa:review": "Pass or fail internal QA", "proof:decide": "Approve, reject or request changes", "artifact:register": "Add press-ready files", "release:authorize": "Release or withdraw production files",
  "release:download": "Download released files", "audit:read": "Read the audit trail", "integration:view": "See integrations", "admin:view": "Open admin", "comment:internal": "Write internal notes", "contacts:manage": "Add customer contacts and set approval rules", "discovery:edit": "Record discovery answers",
};
const ROLES: Role[] = ["CUSTOMER", "SALES", "PREPRESS", "QA", "RELEASE", "PRODUCTION", "ADMIN", "OWNER"];

const CLASSES = [
  { id: "src", label: "Customer source files", color: "bg-cyan", days: 30 },
  { id: "prev", label: "Preview renditions", color: "bg-yellow", days: 15 },
  { id: "proof", label: "Proof versions", color: "bg-violet", days: 180 },
  { id: "press", label: "Press-ready files", color: "bg-green", days: 180 },
  { id: "evid", label: "Approval evidence", color: "bg-magenta", days: 1095 },
] as const;

function Storage() {
  const [v, setV] = useState({ perDay: 65, srcMB: 60, versions: 2.2, proofMB: 25, prevMB: 3, prevN: 4, pressMB: 80, price: 2.0 });
  const [days, setDays] = useState<Record<string, number>>(Object.fromEntries(CLASSES.map((c) => [c.id, c.days])));
  const n = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: Math.max(0, +e.target.value || 0) });
  const dailyGB: Record<string, number> = {
    src: (v.perDay * v.srcMB) / 1024, prev: (v.perDay * v.versions * v.prevN * v.prevMB) / 1024, proof: (v.perDay * v.versions * v.proofMB) / 1024,
    press: (v.perDay * v.pressMB) / 1024, evid: (v.perDay * 0.05) / 1024,
  };
  const rows = CLASSES.map((c) => ({ ...c, d: dailyGB[c.id], keep: days[c.id], gb: dailyGB[c.id] * days[c.id], cost: dailyGB[c.id] * days[c.id] * v.price }));
  const total = rows.reduce((s, r) => s + r.cost, 0); const totalGB = rows.reduce((s, r) => s + r.gb, 0);
  return (
    <div className="grid gap-5">
      <Notice tone="yellow" title="Placeholders, not a quote" icon={<span className="font-extrabold">!</span>}>Nothing here is verified. Replace every input with measured file sizes, and the price with the current rate for your storage region.</Notice>
      <div className="grid items-start gap-5 lg:grid-cols-[340px_1fr]">
        <Panel className="grid gap-4 p-5">
          <h2 className="font-bold">Inputs</h2>
          {([["perDay", "Artworks per day", "e.g. 60 to 70"], ["srcMB", "Average source size (MB)", ""], ["versions", "Versions per artwork", ""], ["proofMB", "Proof PDF size (MB)", ""], ["prevN", "Preview images per version", ""], ["prevMB", "Preview image size (MB)", ""], ["pressMB", "Press file size (MB)", ""], ["price", "Price per GB per month (₹)", "Assumption. Confirm with your provider."]] as const).map(([k, l, h]) => (
            <Field key={k} label={l} hint={h || undefined}>{(id) => <Input id={id} inputMode="decimal" value={v[k]} onChange={n(k)} />}</Field>
          ))}
        </Panel>
        <div className="grid gap-5">
          <Panel className="p-5">
            <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm text-mute">Storage cost at steady state</p><p className="text-4xl font-extrabold tracking-tight">₹{Math.round(total).toLocaleString("en-IN")}<span className="text-base font-semibold text-mute"> / month</span></p></div>
              <div className="text-right text-sm text-mute"><p>{totalGB.toFixed(0)} GB stored</p><p>₹{Math.round(total * 12).toLocaleString("en-IN")} / year, storage only</p></div></div>
            <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-plate" role="img" aria-label="Cost share by file class">{rows.map((r) => <i key={r.id} className={r.color} style={{ width: `${total ? (r.cost / total) * 100 : 0}%` }} />)}</div>
          </Panel>
          <Panel className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="border-b border-line bg-plate/60 text-[13px] text-mute"><tr>{["File class", "New per day", "Keep for (days)", "Stored", "Per month"].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-line-2">
                {rows.map((r) => (
                  <tr key={r.id}><td className="px-4 py-3 font-semibold"><span className="flex items-center gap-2"><i className={cn("size-2.5 rounded-sm", r.color)} />{r.label}</span></td>
                    <td className="px-4 py-3">{r.d.toFixed(2)} GB</td>
                    <td className="px-4 py-3"><Stepper label={`Retention days for ${r.label}`} className="w-40" value={r.keep} min={0} max={3650} step={r.keep >= 90 ? 30 : 5} onChange={(n) => setDays({ ...days, [r.id]: n })} /></td>
                    <td className="px-4 py-3">{r.gb.toFixed(0)} GB</td><td className="px-4 py-3 font-semibold">₹{Math.round(r.cost).toLocaleString("en-IN")}</td></tr>
                ))}
              </tbody>
            </table>
          </Panel>
          <p className="px-1 text-sm text-mute">Not included: downloads out of the cloud, request charges, replication, backups, lifecycle moves and tax. Approved proofs and evidence follow contract retention, not the short cleanup period used for previews and working files.</p>
        </div>
      </div>
    </div>
  );
}

function SlaPanel() {
  const app = useApp();
  const [f, setF] = useState<Sla | null>(null); const [res, setRes] = useState("");
  const escalate = useList("escalate", ["Production head", "Prepress lead", "Sales manager", "Manufacturer admin"]);
  if (!app) return null;
  const { db } = app; const sla = f ?? db.sla;
  const rows = db.requests.map((r) => ({ r, st: slaOf(r, db.sla) })).filter((x) => x.st).sort((a, b) => b.st!.pct - a.st!.pct);
  const set = (p: Partial<Sla>) => setF({ ...sla, ...p });
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[360px_1fr]">
      <Panel className="grid gap-4 p-5">
        <h2 className="font-bold">Targets, in working hours</h2>
        {SLA_STAGES.map((s) => <Field key={s.id} label={s.label} hint={`Waiting on: ${s.who}`}>{(id) => <Stepper id={id} label={s.label} unit="h" value={sla.hours[s.id]} min={1} max={240} step={2} onChange={(n) => set({ hours: { ...sla.hours, [s.id]: n } })} />}</Field>)}
        <Field label="Send a reminder at (% of target)">{(id) => <Stepper id={id} label="Reminder percent" unit="%" value={sla.remindPct} min={10} max={100} step={5} onChange={(n) => set({ remindPct: n })} />}</Field>
        <Field label="Escalate to when the target is passed">{(id) => <Select id={id} value={sla.escalateTo} create={{ label: "person or role", needsText: true, onCreate: (t) => { const v = escalate.add(t); if (v) set({ escalateTo: v }); } }} onChange={(e) => set({ escalateTo: e.target.value })}>{escalate.options.map((o) => <option key={o}>{o}</option>)}</Select>}</Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Day starts (hour)">{(id) => <Stepper id={id} label="Day starts" value={sla.start} min={0} max={sla.end - 1} onChange={(n) => set({ start: n })} />}</Field><Field label="Day ends (hour)">{(id) => <Stepper id={id} label="Day ends" value={sla.end} min={sla.start + 1} max={24} onChange={(n) => set({ end: n })} />}</Field></div>
        <p className="text-xs text-mute">Clock runs Monday to Saturday, India time. Sundays do not count.</p>
        <Btn v="primary" disabled={!f} onClick={() => { if (report(act(setSla, sla), "SLA rules saved.")) setF(null); }}>Save SLA rules</Btn>
      </Panel>
      <div className="grid gap-4">
        <Panel className="flex flex-wrap items-center gap-3 p-5">
          <div className="min-w-[240px] flex-1"><p className="font-bold">Reminders and escalations</p><p className="text-sm text-mute">{res || "In production this runs on a schedule. Run it now to see what would be sent. Each reminder is sent once per step."}</p></div>
          <Btn onClick={() => { const r = act(slaSweep, undefined); if (report(r, "SLA check complete.") && r.ok) setRes(`${r.value.reminded} reminder${r.value.reminded === 1 ? "" : "s"} and ${r.value.escalated} escalation${r.value.escalated === 1 ? "" : "s"} newly sent. See the outbox on Integrations.`); }}>Run check now</Btn>
        </Panel>
        <Panel className="overflow-x-auto scroll-thin">
          <table className="w-full min-w-[560px] text-left text-sm"><thead className="border-b border-line bg-plate/60 text-[13px] text-mute"><tr>{["Order", "Step", "Used", "State"].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line-2">{rows.map(({ r, st }) => <tr key={r.id}><td className="px-4 py-2.5"><b>{r.title}</b><span className="block font-mono text-xs text-mute">{r.id}</span></td><td className="px-4 py-2.5">{SLA_STAGES.find((s) => s.id === st!.key)?.label}</td><td className="px-4 py-2.5">{st!.used.toFixed(1)} of {st!.target} h</td><td className="px-4 py-2.5"><SlaTag r={r} /></td></tr>)}</tbody></table>
          {rows.length === 0 && <Empty title="Nothing is on the clock" />}
        </Panel>
      </div>
    </div>
  );
}

export default function Admin() {
  const app = useApp(); const [tab, setTab] = useState<"roles" | "storage" | "sla">("roles");
  if (!app) return null;
  if (!can(app.user, "admin:view")) return <Panel><Empty title="Not available for your role" /></Panel>;
  return (
    <>
      <PageHead title="Admin" sub="Who can do what, and what storage will cost. Role names are labels; the permissions underneath are what the system checks." />
      <div className="mb-5"><Segmented label="Admin sections" value={tab} onChange={setTab} options={[{ id: "roles", label: "Roles and permissions" }, { id: "sla", label: "SLA and escalation" }, { id: "storage", label: "Storage and retention" }]} /></div>
      {tab === "storage" ? <Storage /> : tab === "sla" ? <SlaPanel /> : (
        <Panel className="overflow-x-auto scroll-thin">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-line bg-plate/60 text-[13px] text-mute"><tr><th className="px-4 py-3 font-semibold">Permission</th>{ROLES.map((r) => <th key={r} className="px-2 py-3 text-center font-semibold">{ROLE_LABEL[r]}</th>)}</tr></thead>
            <tbody className="divide-y divide-line-2">
              {(Object.keys(PERM_LABEL) as Perm[]).map((p) => (
                <tr key={p}><td className="px-4 py-2.5 font-semibold">{PERM_LABEL[p]}<span className="block font-mono text-xs font-normal text-mute">{p}</span></td>
                  {ROLES.map((r) => <td key={r} className="px-2 py-2.5 text-center">{PERMS[r].includes(p) ? <Check size={17} strokeWidth={3} className="mx-auto text-green" aria-label="Allowed" /> : <span className="text-line" aria-label="Not allowed">–</span>}</td>)}</tr>
              ))}
            </tbody>
          </table>
          <p className="border-t border-line-2 px-4 py-3 text-xs text-mute">No role, including admin, can edit an approved file or remove an audit entry. Those actions do not exist.</p>
        </Panel>
      )}
    </>
  );
}
