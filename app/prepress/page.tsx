"use client";
import { Play, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { DueTag } from "@/components/bits";
import { AddCustomerModal } from "@/components/Quick";
import { Avatar, Btn, Chip, Dropdown, Empty, Field, Input, Modal, PageHead, Panel, Segmented, StatusChip, report } from "@/components/ui";
import { assignPrepress, createRequest, startPrepress } from "@/lib/engine";
import { effortOf, fmtH, inr, RATE, team, totalEffort } from "@/lib/effort";
import { cn } from "@/lib/format";
import { countReasons } from "@/lib/reasons";
import { can } from "@/lib/perm";
import { act, useApp } from "@/lib/store";
import type { Request } from "@/lib/types";

const WAITING = ["PREPRESS_QUEUED", "CHANGES_REQUESTED", "CUSTOMER_REJECTED"];
const MOVED_ON = ["PRODUCTION_PREPARATION", "PRODUCTION_RELEASE_REVIEW", "PRODUCTION_RELEASED"];
const since = (iso: string, now: number) => { const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60000)); return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 1440)} d`; };

function Tile({ n, label, tone }: { n: number; label: string; tone: string }) {
  return <Panel className="flex items-center gap-4 p-4"><span className={cn("grid size-12 place-items-center rounded-xl text-2xl font-extrabold tnum", tone)}>{n}</span><span className="text-sm font-semibold leading-tight">{label}</span></Panel>;
}

export default function Board() {
  const app = useApp();
  const [tab, setTab] = useState<"queue" | "team" | "effort">("queue"); const [open, setOpen] = useState(false); const [f, setF] = useState({ customerId: "", title: "" }); const [cm, setCm] = useState<string | null>(null);
  if (!app) return null;
  const { db, user } = app; const now = Date.now();
  if (!["PREPRESS", "QA", "ADMIN", "OWNER"].includes(user.role)) return <Panel><Empty title="Not available for your role" body="The prepress board is for the prepress team, the lead and the owner." /></Panel>;
  const lead = can(user, "qa:review") || can(user, "request:triage"); const operator = can(user, "proof:register") && user.role === "PREPRESS";
  const by = (s: Request[]) => [...s].sort((a, b) => (a.priority === "URGENT" ? 0 : 1) - (b.priority === "URGENT" ? 0 : 1) || a.due.localeCompare(b.due));
  const waiting = by(db.requests.filter((r) => WAITING.includes(r.status))); const working = db.requests.filter((r) => r.status === "PREPRESS_IN_PROGRESS");
  const withCustomer = db.requests.filter((r) => r.status === "CUSTOMER_APPROVAL_PENDING" || r.status === "INTERNAL_QA_REVIEW").length;
  const moved = db.requests.filter((r) => MOVED_ON.includes(r.status)).length;
  const prepress = db.users.filter((u) => u.role === "PREPRESS" && u.active !== false);
  const cust = (r: Request) => db.customers.find((c) => c.id === r.customerId)?.name;
  const people = team(db, now); const maxWeek = Math.max(1, ...people.map((p) => p.weekHours));
  const tot = totalEffort(db.requests, now); const why = countReasons(db.requests.flatMap((r) => r.versions.flatMap((v) => v.decisions)));
  const log = () => {
    const c = db.customers.find((x) => x.id === f.customerId); const na = "To be confirmed";
    const due = new Date(now + 7 * 864e5).toISOString();
    if (report(act(createRequest, { quick: true, customerId: f.customerId, title: f.title, brand: c?.name ?? "", product: f.title, due, priority: "NORMAL", spec: { size: na, substrate: na, process: na, colors: na, finish: na, netContent: na, barcode: na, notes: "" }, sources: [] }), `${f.title} is logged and waiting in the queue.`)) { setOpen(false); setF({ customerId: "", title: "" }); }
  };

  return (
    <>
      <PageHead title="Prepress board" sub="What is waiting, who is on what, and what each artwork has cost in time. Start a job to log it; sending the proof on ends your time."
        actions={<Btn v="primary" onClick={() => setOpen(true)}><Plus size={16} />Log new artwork</Btn>} />
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile n={waiting.length} label="Waiting for prepress" tone="bg-yellow-soft text-yellow-ink" /><Tile n={working.length} label="Being worked on now" tone="bg-cyan-soft text-[#065f80]" />
        <Tile n={withCustomer} label="In QA or with the customer" tone="bg-violet-soft text-[#4536a8]" /><Tile n={moved} label="Approved and moved on" tone="bg-green-soft text-[#0b6045]" />
      </div>
      <div className="mb-4"><Segmented label="Board sections" value={tab} onChange={setTab} options={[{ id: "queue", label: "Queue", count: waiting.length + working.length }, { id: "team", label: "Team", count: people.length }, { id: "effort", label: "Time and rework" }]} /></div>

      {tab === "queue" && (
        <div className="grid gap-6">
          <section aria-label="Waiting for prepress">
            <h2 className="mb-2 text-[17px] font-bold">Waiting for prepress</h2>
            <Panel>
              {waiting.length === 0 ? <Empty title="Nothing is waiting" body="New orders and customer change requests land here." /> : (
                <ul className="divide-y divide-line-2">
                  {waiting.map((r) => { const who = db.users.find((u) => u.id === r.assigneeId); return (
                    <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                      <div className="min-w-[220px] flex-1">
                        <Link href={`/orders/${r.id}`} className="font-bold hover:underline">{r.title}</Link>
                        <p className="text-[13px] text-mute"><span className="font-mono text-xs">{r.id}</span> · {cust(r)}{r.source === "PREPRESS" && " · logged by prepress"}</p>
                      </div>
                      <span className="flex flex-wrap items-center gap-2">{r.priority === "URGENT" && <Chip tone="magenta">Urgent</Chip>}{r.versions.length > 0 && <Chip tone="magenta">Rework, v{r.versions.length + 1}</Chip>}<DueTag iso={r.due} /></span>
                      <span className="flex min-w-[150px] items-center gap-2 text-sm">{who ? <><Avatar u={who} size={24} /><span className="font-semibold">{who.name}</span></> : <span className="text-mute">Not assigned</span>}</span>
                      <div className="flex items-center gap-2">
                        {lead && <Dropdown aria-label={`Assign ${r.title}`} className="h-8 w-44 text-[13px]" placeholder="Assign to" value="" searchable={false} onChange={(v) => report(act(assignPrepress, { id: r.id, userId: v }), `${r.title} assigned to ${prepress.find((u) => u.id === v)?.name}.`)}
                          options={prepress.map((u) => ({ value: u.id, label: u.name, icon: <Avatar u={u} size={20} /> }))} />}
                        {operator && <Btn size="sm" v="primary" onClick={() => report(act(startPrepress, { id: r.id }), `You are on ${r.title}. The clock is running.`)}><Play size={14} />Start working</Btn>}
                      </div>
                    </li>); })}
                </ul>
              )}
            </Panel>
          </section>
          <section aria-label="Working now">
            <h2 className="mb-2 text-[17px] font-bold">Working now</h2>
            <Panel>
              {working.length === 0 ? <Empty title="Nobody has a job open" body="Start a job from the queue and it shows here with a running time." /> : (
                <ul className="divide-y divide-line-2">
                  {working.map((r) => { const who = db.users.find((u) => u.id === r.assigneeId); const w = r.work?.find((x) => !x.to); return (
                    <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                      {who && <Avatar u={who} size={32} />}
                      <div className="min-w-[200px] flex-1"><Link href={`/orders/${r.id}`} className="font-bold hover:underline">{r.title}</Link><p className="text-[13px] text-mute">{who?.name} · {cust(r)}{w ? ` · on it for ${since(w.from, now)}` : ""}</p></div>
                      <StatusChip s={r.status} /><DueTag iso={r.due} />
                    </li>); })}
                </ul>
              )}
            </Panel>
          </section>
        </div>
      )}

      {tab === "team" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {people.sort((a, b) => b.weekHours - a.weekHours).map((p) => (
            <Panel key={p.user.id} className="p-4">
              <div className="flex items-center gap-3"><Avatar u={p.user} size={40} /><div className="min-w-0 flex-1"><p className="font-bold">{p.user.name}</p><p className="truncate text-[13px] text-mute">{p.now ? `On ${p.now.title}${p.since ? ` · ${since(p.since, now)}` : ""}` : "Free right now"}</p></div>{p.now ? <Chip tone="cyan">Working</Chip> : <Chip tone="green">Free</Chip>}</div>
              <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                {([["Picked up", p.picked], ["Sent on", p.sent], ["Approved", p.approved]] as const).map(([k, v]) => <div key={k} className="rounded-lg bg-plate py-2"><dd className="text-lg font-extrabold tnum">{v}</dd><dt className="text-xs text-mute">{k}</dt></div>)}
              </dl>
              <div className="mt-3"><div className="flex justify-between text-xs text-mute"><span>Hours this week</span><b className="text-ink">{fmtH(p.weekHours)}</b></div><div className="mt-1 h-2 overflow-hidden rounded-full bg-plate" role="img" aria-label={`${fmtH(p.weekHours)} this week`}><i className="block h-full rounded-full bg-cyan" style={{ width: `${(p.weekHours / maxWeek) * 100}%` }} /></div></div>
            </Panel>
          ))}
        </div>
      )}

      {tab === "effort" && (
        <div className="grid gap-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {([["Hours invested", fmtH(tot.hours), `${tot.orders} orders`], ["Spent on rework", fmtH(tot.reworkHours), tot.hours ? `${Math.round((tot.reworkHours / tot.hours) * 100)}% of all hours` : ""], ["Estimated cost", inr(tot.cost), `at ${inr(RATE)} an hour`], ["Cost of rework", inr(tot.reworkCost), `${tot.reworks} change requests`]] as const).map(([k, v, h]) => (
              <Panel key={k} className="p-4"><p className="text-[13px] text-mute">{k}</p><p className="text-2xl font-extrabold tracking-tight tnum">{v}</p><p className="text-xs text-mute">{h}</p></Panel>
            ))}
          </div>
          <Panel className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-line bg-plate/60 text-[13px] text-mute"><tr>{["Order", "Customer", "Rounds", "Hours", "Of which rework", "Est. cost"].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-line-2">
                {db.requests.map((r) => ({ r, e: effortOf(r, now) })).filter((x) => x.e.hours > 0).sort((a, b) => b.e.hours - a.e.hours).map(({ r, e }) => (
                  <tr key={r.id}><td className="px-4 py-2.5"><Link href={`/orders/${r.id}`} className="font-semibold hover:underline">{r.title}</Link><span className="block font-mono text-xs text-mute">{r.id}</span></td>
                    <td className="px-4 py-2.5">{cust(r)}</td><td className="px-4 py-2.5 tnum">{e.rounds}{e.reworks > 0 && <span className="ml-1.5 text-xs font-semibold text-magenta">{e.reworks} {e.reworks === 1 ? "rework" : "reworks"}</span>}</td>
                    <td className="px-4 py-2.5 font-semibold tnum">{fmtH(e.hours)}</td><td className={cn("px-4 py-2.5 tnum", e.reworkHours > 0 && "font-semibold text-magenta")}>{e.reworkHours > 0 ? fmtH(e.reworkHours) : "None"}</td><td className="px-4 py-2.5 tnum">{inr(e.cost)}</td></tr>
                ))}
              </tbody>
            </table>
          </Panel>
          {Object.keys(why).length > 0 && (
            <Panel className="p-5"><h2 className="text-[15px] font-bold">What customers send back</h2><p className="mb-3 text-sm text-mute">Reasons chosen on change requests and rejections. Fix the biggest bar first.</p>
              <ul className="grid gap-2">{Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, n]) => <li key={k} className="grid grid-cols-[130px_1fr_28px] items-center gap-3 text-sm"><span>{k}</span><span className="h-2.5 overflow-hidden rounded-full bg-plate"><i className="block h-full rounded-full bg-magenta" style={{ width: `${(n / Math.max(...Object.values(why))) * 100}%` }} /></span><b className="tnum text-right">{n}</b></li>)}</ul></Panel>
          )}
          <p className="px-1 text-sm text-mute">Hours run from Start working until the proof is sent on, capped at 8 hours per stretch so a job left open overnight does not inflate the figure. The hourly rate is a placeholder, not a quote.</p>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Log new artwork" sub="Just the customer and a name. The job lands in the queue straight away, and sales can fill in the rest later.">
        <div className="grid gap-4">
          <Field label="Customer">{(id) => <Dropdown id={id} value={f.customerId} create={can(user, "contacts:manage") ? { label: "customer", onCreate: (t) => setCm(t) } : undefined} onChange={(v) => setF({ ...f, customerId: v })} placeholder="Choose a customer" options={db.customers.map((c) => ({ value: c.id, label: c.name }))} />}</Field>
          <Field label="Artwork name">{(id) => <Input id={id} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Crunch Granola 1 kg carton" />}</Field>
        </div>
        <div className="mt-5 flex justify-end gap-2"><Btn onClick={() => setOpen(false)}>Back</Btn><Btn v="primary" onClick={log}>Log artwork</Btn></div>
      </Modal>
      <AddCustomerModal open={cm !== null} name={cm ?? ""} onClose={() => setCm(null)} onCreated={(id) => setF((x) => ({ ...x, customerId: id }))} />
    </>
  );
}
