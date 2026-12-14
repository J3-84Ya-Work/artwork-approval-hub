"use client";
// Building blocks of the role dashboards. Each panel answers one plain question: what do I do, what is late, who is holding it, what is it costing.
import { AlertTriangle, ArrowRight, CheckCheck, Clock, Hourglass, Package, ShieldCheck, Users, WifiOff, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { holders } from "@/lib/chain";
import { fmtH, inr, RATE, team, totalEffort } from "@/lib/effort";
import { auditHash } from "@/lib/engine";
import { ago, cn } from "@/lib/format";
import { handoffState } from "@/lib/handoff";
import { countReasons } from "@/lib/reasons";
import { actionHref, nextFor } from "@/lib/select";
import type { DB, Request, User } from "@/lib/types";
import { DueTag, SlaTag, Thumb } from "./bits";
import { Avatar, Chip, LinkBtn, Panel } from "./ui";

export type Tone = "cyan" | "yellow" | "magenta" | "green" | "violet";
const TONE: Record<Tone, string> = { cyan: "bg-cyan-soft text-[#065f80]", yellow: "bg-yellow-soft text-yellow-ink", magenta: "bg-magenta-soft text-[#9c1558]", green: "bg-green-soft text-[#0b6045]", violet: "bg-violet-soft text-[#4536a8]" };
const BAR: Record<Tone, string> = { cyan: "bg-cyan", yellow: "bg-yellow", magenta: "bg-magenta", green: "bg-green", violet: "bg-violet" };
export const OPEN = (r: Request) => !["PRODUCTION_RELEASED", "CANCELLED"].includes(r.status);

function Card({ title, sub, aside, children, className }: { title: string; sub?: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Panel className={cn("p-5", className)}>
      <div className="mb-3 flex items-start justify-between gap-3"><div><h2 className="text-[15px] font-bold">{title}</h2>{sub && <p className="text-[13px] text-mute">{sub}</p>}</div>{aside}</div>
      {children}
    </Panel>
  );
}
export const More = ({ href, children }: { href: string; children: ReactNode }) => <Link href={href} className="inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold text-cyan hover:underline">{children}<ArrowRight size={13} /></Link>;

// ───────── the one thing to do next ─────────
export function Hero({ r, user, more, reason, empty }: { r?: Request; user: User; more: number; reason?: string; empty: { title: string; body: string; href: string; cta: string } }) {
  if (!r) return (
    <Panel className="mb-5 flex flex-wrap items-center gap-4 bg-green-soft/60 p-5 ring-green/30">
      <span className="grid size-12 place-items-center rounded-2xl bg-green text-white"><CheckCheck size={24} /></span>
      <div className="min-w-[240px] flex-1"><p className="text-lg font-extrabold tracking-tight">{empty.title}</p><p className="text-sm text-ink-3">{empty.body}</p></div>
      <LinkBtn href={empty.href} v="primary">{empty.cta}</LinkBtn>
    </Panel>
  );
  const na = nextFor(user, r);
  return (
    <Panel className="mb-5 grid gap-5 overflow-hidden p-5 ring-2 ring-cyan/40 md:grid-cols-[minmax(0,220px)_1fr_auto] md:items-center">
      <Thumb r={r} className="w-full max-w-[260px] md:w-auto" />
      <div className="min-w-0">
        <p className="text-[13px] font-bold text-cyan">Do this next</p>
        <Link href={`/orders/${r.id}`} className="mt-0.5 block text-[22px] leading-tight font-extrabold tracking-tight hover:underline">{r.title}</Link>
        <p className="mt-1 text-[15px] text-ink-3">{reason ?? na.label}</p>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-mute"><span className="font-mono">{r.id}</span><DueTag iso={r.due} />{r.priority === "URGENT" && <Chip tone="magenta">Urgent</Chip>}<SlaTag r={r} /></p>
      </div>
      <div className="grid justify-items-start gap-2 md:justify-items-end">
        <LinkBtn href={actionHref(r)} v="primary" size="lg">{["ADMIN", "OWNER", "PRODUCTION"].includes(user.role) ? "Open it" : na.cta}</LinkBtn>
        {more > 0 && <More href="/orders?tab=mine">{more} more waiting</More>}
      </div>
    </Panel>
  );
}

// ───────── plain-number tiles ─────────
export interface Kpi { label: string; value: string; hint: string; href: string; tone: Tone; icon: LucideIcon }
export const ICONS = { clock: Clock, alert: AlertTriangle, done: CheckCheck, wait: Hourglass, box: Package, people: Users, shield: ShieldCheck };
export function KpiRow({ items }: { items: Kpi[] }) {
  return (
    <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
      {items.map((k) => (
        <Link key={k.label} href={k.href} className="group flex min-w-0 flex-col items-start gap-2.5 rounded-xl bg-sheet p-3.5 ring-1 ring-line transition-shadow hover:shadow-md sm:flex-row sm:items-center sm:gap-4 sm:p-4">
          <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl sm:size-12", TONE[k.tone])}><k.icon size={22} /></span>
          <span className="min-w-0 max-w-full"><span className="block text-[28px] leading-none font-extrabold tracking-tight tnum">{k.value}</span><span className="mt-1 block text-[13px] font-semibold">{k.label}</span><span className="block truncate text-xs text-mute">{k.hint}</span></span>
        </Link>
      ))}
    </div>
  );
}

// ───────── where every order is, in the order the work happens ─────────
export interface Tile { id: string; label: string; statuses: string[]; bar: string; who: string }
export function Pipeline({ tiles, mine, needs, title, sub }: { tiles: Tile[]; mine: Request[]; needs: (r: Request) => boolean; title: string; sub: string }) {
  return (
    <Card title={title} sub={sub} className="mb-5">
      <ol className={cn("grid gap-2.5", tiles.length === 3 ? "sm:grid-cols-3" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6")}>
        {tiles.map((t, i) => {
          const rs = mine.filter((r) => t.statuses.includes(r.status)); const here = rs.some(needs);
          return (
            <li key={t.id} className="relative">
              <Link href={`/orders?stage=${t.id}&tab=all`} className={cn("relative block overflow-hidden rounded-xl bg-plate/70 p-3.5 ring-1 transition-colors hover:bg-plate", here ? "ring-2 ring-yellow" : "ring-line")}>
                <i className={cn("absolute inset-x-0 top-0 h-1", t.bar)} />
                <p className="text-xs font-semibold text-mute">{i + 1}. {t.label}</p>
                <p className="mt-1 text-[32px] leading-none font-extrabold tracking-tight tnum">{rs.length}</p>
                <p className="mt-1.5 h-5 text-xs font-semibold text-ink-3">{here ? <span className="rounded-full bg-yellow-soft px-2 py-0.5 text-yellow-ink">Needs you</span> : rs.length ? t.who : "clear"}</p>
              </Link>
              {i < tiles.length - 1 && <ArrowRight size={14} className="absolute top-1/2 -right-[11px] z-10 hidden -translate-y-1/2 text-mute lg:block" aria-hidden />}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

// ───────── what is due, day by day ─────────
export function DueStrip({ reqs, now }: { reqs: Request[]; now: number }) {
  const open = reqs.filter(OPEN); const day0 = new Date(now); day0.setHours(0, 0, 0, 0); const D = 864e5;
  const bucket = (r: Request) => { const d = Math.floor((new Date(r.due).getTime() - day0.getTime()) / D); return d < 0 ? -1 : d; };
  const cols = [{ k: -1, label: "Overdue" }, ...Array.from({ length: 7 }, (_, i) => ({ k: i, label: i === 0 ? "Today" : new Date(day0.getTime() + i * D).toLocaleDateString("en-IN", { weekday: "short", day: "numeric" }) }))];
  const next = open.filter((r) => bucket(r) <= 6).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 4);
  return (
    <Card title="Due this week" sub="Open orders by the day the approved artwork is needed">
      <ol className="grid grid-cols-4 gap-1.5 sm:grid-cols-8" aria-label="Orders due by day">
        {cols.map((c) => { const n = open.filter((r) => bucket(r) === c.k).length; const late = c.k === -1;
          return <li key={c.label} className={cn("rounded-lg py-2 text-center ring-1", late && n ? "bg-magenta-soft ring-magenta/40" : n ? "bg-cyan-soft ring-cyan/30" : "bg-plate/60 ring-line-2")}><p className="text-[10px] leading-tight font-semibold text-mute">{c.label}</p><p className={cn("mt-1 text-lg leading-none font-extrabold tnum", late && n > 0 && "text-magenta", !n && "text-mute/50")}>{n}</p></li>; })}
      </ol>
      {next.length > 0 ? <ul className="mt-3 divide-y divide-line-2">{next.map((r) => <li key={r.id} className="flex items-center gap-3 py-2 text-sm"><Link href={`/orders/${r.id}`} className="min-w-0 flex-1 truncate font-semibold hover:underline">{r.title}</Link><DueTag iso={r.due} /></li>)}</ul> : <p className="mt-3 text-sm text-mute">Nothing is due in the next week.</p>}
    </Card>
  );
}

// ───────── horizontal bars ─────────
export function Bars({ rows, tone = "cyan", unit = "" }: { rows: [string, number, string?][]; tone?: Tone; unit?: string }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <ul className="grid gap-2.5">{rows.map(([k, n, note]) => (
      <li key={k} className="grid grid-cols-[minmax(0,120px)_1fr_auto] items-center gap-3 text-sm"><span className="truncate">{k}</span><span className="h-2.5 overflow-hidden rounded-full bg-plate"><i className={cn("block h-full rounded-full", BAR[tone])} style={{ width: `${(n / max) * 100}%` }} /></span><b className="tnum text-right">{note ?? `${n}${unit}`}</b></li>
    ))}</ul>
  );
}

// ───────── approval hand-off to Lumen Press ─────────
export function HandoffPanel({ reqs }: { reqs: Request[] }) {
  const n = (s: string) => reqs.filter((r) => handoffState(r) === s).length;
  const rows: [string, number, Tone][] = [["Ready to start", n("READY"), "green"], ["Not delivered yet", n("UNDELIVERED"), "magenta"], ["Waiting for the customer", n("WAITING"), "yellow"]];
  return (
    <Card title="Approvals sent to Lumen Press" sub="Work and sales orders start once Lumen Press's system has the approval" aside={<More href="/handoff">Approved list</More>}>
      <ul className="grid gap-2">{rows.map(([k, v, t]) => <li key={k} className="flex items-center gap-3 text-sm"><span className={cn("grid size-8 place-items-center rounded-lg text-base font-extrabold tnum", TONE[t])}>{v}</span><span className="font-semibold">{k}</span></li>)}</ul>
    </Card>
  );
}

// ───────── who is holding it up ─────────
export function FollowPanel({ db, reqs, now }: { db: DB; reqs: Request[]; now: number }) {
  const rows = reqs.filter((r) => r.status === "CUSTOMER_APPROVAL_PENDING" && r.versions.at(-1)?.status === "AWAITING_CUSTOMER").map((r) => {
    const v = r.versions.at(-1)!; const cu = db.customers.find((c) => c.id === r.customerId)!; const since = v.decisions.filter((d) => d.decision === "APPROVED").map((d) => d.at).sort().at(-1) ?? r.statusSince;
    return { r, who: holders(cu, v, db.users), hrs: (now - Date.parse(since)) / 36e5 };
  }).sort((a, b) => b.hrs - a.hrs).slice(0, 4);
  return (
    <Card title="Waiting on customers" sub="Longest wait first" aside={<More href="/follow-ups">Follow-ups</More>}>
      {rows.length === 0 ? <p className="text-sm text-mute">Nobody is keeping us waiting.</p> : (
        <ul className="divide-y divide-line-2">{rows.map(({ r, who, hrs }) => (
          <li key={r.id} className="flex items-center gap-3 py-2.5 text-sm"><span className="flex -space-x-1.5">{who.slice(0, 3).map((u) => <Avatar key={u.id} u={u} size={26} />)}</span>
            <span className="min-w-0 flex-1"><Link href={`/orders/${r.id}`} className="block truncate font-semibold hover:underline">{r.title}</Link><span className="text-xs text-mute">{who.map((u) => u.name.split(" ")[0]).join(", ")}</span></span>
            <span className={cn("shrink-0 text-xs font-bold", hrs >= 24 ? "text-magenta" : "text-mute")}>{hrs < 1 ? "<1 h" : hrs < 48 ? `${Math.round(hrs)} h` : `${Math.round(hrs / 24)} d`}</span></li>
        ))}</ul>
      )}
    </Card>
  );
}

// ───────── team ─────────
export function TeamPanel({ db, now, me }: { db: DB; now: number; me?: string }) {
  const ppl = team(db, now).sort((a, b) => b.weekHours - a.weekHours); const max = Math.max(1, ...ppl.map((p) => p.weekHours));
  return (
    <Card title="Prepress team this week" sub="Hours on artwork, and who is on a job right now" aside={<More href="/prepress">Prepress board</More>}>
      <ul className="grid gap-2.5">{ppl.map((p) => (
        <li key={p.user.id} className="grid grid-cols-[28px_minmax(0,110px)_1fr_auto] items-center gap-3 text-sm"><Avatar u={p.user} size={26} /><span className={cn("truncate", p.user.id === me && "font-bold")}>{p.user.name.split(" ")[0]}{p.user.id === me && " (you)"}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-plate"><i className="block h-full rounded-full bg-cyan" style={{ width: `${(p.weekHours / max) * 100}%` }} /></span><span className="flex items-center gap-2"><b className="tnum">{fmtH(p.weekHours)}</b><i className={cn("size-2 rounded-full", p.now ? "bg-cyan" : "bg-green")} title={p.now ? `On ${p.now.title}` : "Free"} /></span></li>
      ))}</ul>
    </Card>
  );
}

// ───────── time and cost ─────────
export function EffortPanel({ reqs, now }: { reqs: Request[]; now: number }) {
  const t = totalEffort(reqs, now); const share = t.hours ? Math.round((t.reworkHours / t.hours) * 100) : 0;
  return (
    <Card title="Time and cost of rework" sub={`Estimated at ${inr(RATE)} an hour`} aside={<More href="/prepress">Details</More>}>
      <div className="grid grid-cols-3 gap-3 text-center">{([["Hours", fmtH(t.hours)], ["On rework", `${share}%`], ["Rework cost", inr(t.reworkCost)]] as const).map(([k, v]) => <div key={k} className="rounded-lg bg-plate/70 py-2.5"><p className="text-lg font-extrabold tnum">{v}</p><p className="text-xs text-mute">{k}</p></div>)}</div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-plate" role="img" aria-label={`${share}% of hours went on rework`}><i className="block h-full rounded-full bg-magenta" style={{ width: `${share}%` }} /></div>
      <p className="mt-1.5 text-xs text-mute">Magenta is the share of prepress time spent on changes after the first proof.</p>
    </Card>
  );
}

// ───────── why proofs come back ─────────
export function ReasonsPanel({ reqs, customer }: { reqs: Request[]; customer?: boolean }) {
  const c = countReasons(reqs.flatMap((r) => r.versions.flatMap((v) => v.decisions))); const rows = Object.entries(c).sort((a, b) => b[1] - a[1]) as [string, number][];
  return (
    <Card title={customer ? "Why your proofs came back" : "Why proofs come back"} sub={customer ? "Fix the biggest bar in your next brief and you save a round" : "Reasons chosen on changes and rejections. Fix the biggest bar first."}>
      {rows.length === 0 ? <p className="text-sm text-mute">No proof has been sent back yet.</p> : <Bars rows={rows} tone="magenta" />}
    </Card>
  );
}

// ───────── rounds per artwork ─────────
export function RoundsPanel({ db, reqs }: { db: DB; reqs: Request[] }) {
  const rows = db.customers.map((c) => { const rs = reqs.filter((r) => r.customerId === c.id && r.versions.length); return [c.name, rs.length ? rs.reduce((n, r) => n + r.versions.length, 0) / rs.length : 0, rs] as const; }).filter(([, n]) => n > 0);
  if (!rows.length) return null;
  return (
    <Card title="Rounds per artwork" sub="Average versions before approval, by customer. Fewer rounds means fewer follow-ups.">
      <Bars rows={rows.map(([k, n]) => [k, n, n.toFixed(1)])} tone="violet" />
    </Card>
  );
}

// ───────── health of the system ─────────
export function HealthPanel({ db, reqs, now }: { db: DB; reqs: Request[]; now: number }) {
  let prev = "GENESIS"; const intact = db.audit.every((e) => { const ok = e.prev === prev && e.hash === auditHash(e.prev, e.seq, e.at, e.actor, e.action, e.requestId, e.detail); prev = e.hash; return ok; });
  const held = db.events.filter((e) => e.status === "QUARANTINED").length; const stuck = reqs.filter((r) => handoffState(r) === "UNDELIVERED").length; const online = db.printer?.online !== false;
  const late = reqs.filter(OPEN).filter((r) => new Date(r.due).getTime() < now).length;
  const rows: [string, string, boolean, ReactNode, string][] = [
    ["Audit trail", intact ? `Intact, ${db.audit.length} events` : "Broken", intact, <ShieldCheck key="a" size={16} />, "/audit"],
    ["Lumen Press's system", online ? "Reachable" : "Not reachable", online, online ? <CheckCheck key="b" size={16} /> : <WifiOff key="b" size={16} />, "/handoff"],
    ["Approvals not delivered", String(stuck), stuck === 0, <Package key="c" size={16} />, "/handoff"],
    ["PrepFlow outputs held for matching", String(held), held === 0, <Hourglass key="d" size={16} />, "/integrations"],
    ["Orders past their due date", String(late), late === 0, <AlertTriangle key="e" size={16} />, "/orders?tab=all"],
  ];
  return (
    <Card title="System health" sub="Everything that can quietly go wrong, in one place">
      <ul className="divide-y divide-line-2">{rows.map(([k, v, good, icon, href]) => (
        <li key={k}><Link href={href} className="flex items-center gap-3 py-2.5 text-sm hover:bg-plate/50"><span className={cn("grid size-7 place-items-center rounded-lg", good ? TONE.green : TONE.magenta)}>{icon}</span><span className="flex-1 font-semibold">{k}</span><span className={cn("text-[13px] font-bold", good ? "text-ink-3" : "text-magenta")}>{v}</span></Link></li>
      ))}</ul>
    </Card>
  );
}

// ───────── production: what to print ─────────
export function PrintList({ reqs }: { reqs: Request[] }) {
  const rs = reqs.filter((r) => r.status === "PRODUCTION_RELEASED").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6);
  const tone = { IN_PRODUCTION: "cyan", DISPATCHED: "yellow", DELIVERED: "green" } as const; const label = { IN_PRODUCTION: "In production", DISPATCHED: "Dispatched", DELIVERED: "Delivered" } as const;
  return (
    <Card title="Released files" sub="Only a released file can be printed. Every download is logged." aside={<More href="/release">Open releases</More>}>
      {rs.length === 0 ? <p className="text-sm text-mute">Nothing has been released yet.</p> : (
        <ul className="divide-y divide-line-2">{rs.map((r) => (
          <li key={r.id} className="flex items-center gap-3 py-2.5 text-sm"><span className="min-w-0 flex-1"><Link href={`/orders/${r.id}`} className="block truncate font-semibold hover:underline">{r.title}</Link><span className="text-xs text-mute">{r.releases[0]?.validFor ?? ""} · {r.releases[0]?.downloads.length ?? 0} downloads</span></span>
            {r.fulfil && <Chip tone={tone[r.fulfil]}>{label[r.fulfil]}</Chip>}<span className="shrink-0 text-xs text-mute">{ago(r.updatedAt)}</span></li>
        ))}</ul>
      )}
    </Card>
  );
}
