"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { DueStrip, EffortPanel, FollowPanel, HandoffPanel, HealthPanel, Hero, ICONS, KpiRow, More, OPEN, Pipeline, PrintList, ReasonsPanel, RoundsPanel, TeamPanel, type Kpi, type Tile } from "@/components/dash";
import { Avatar, Chip, Empty, LinkBtn, PageHead, Panel } from "@/components/ui";
import { DueTag, Thumb } from "@/components/bits";
import { fmtH, team, totalEffort } from "@/lib/effort";
import { ago, cn } from "@/lib/format";
import { handoffState } from "@/lib/handoff";
import { ACTION_LABEL, actionHref, CUSTOMER_ACTIONS, metrics, needsMyAction, nextFor, REFUSED, STAGES, visibleRequests } from "@/lib/select";
import { slaOf } from "@/lib/sla";
import { useApp } from "@/lib/store";
import type { Request, Status } from "@/lib/types";

const WAIT: Status[] = ["PREPRESS_QUEUED", "CHANGES_REQUESTED", "CUSTOMER_REJECTED"];
const EMPTY: Record<string, { title: string; body: string; href: string; cta: string }> = {
  CUSTOMER: { title: "You are all caught up", body: "No proof is waiting for your decision. We will tell you the moment one is ready.", href: "/orders/new", cta: "Send a new order" },
  SALES: { title: "Nothing needs you right now", body: "Check the follow-ups for proofs that are waiting on customers.", href: "/follow-ups", cta: "Open follow-ups" },
  PREPRESS: { title: "The queue is clear", body: "No job is waiting for prepress. New orders and change requests land on the board.", href: "/prepress", cta: "Open the board" },
  QA: { title: "No proof is waiting for QA", body: "Every proof has been checked. New ones arrive when prepress sends them on.", href: "/prepress", cta: "Open the board" },
  RELEASE: { title: "Nothing to release", body: "No press file is waiting for the release check.", href: "/handoff", cta: "Open the approved list" },
  PRODUCTION: { title: "Nothing to print yet", body: "Released files appear here as soon as the release authority signs off.", href: "/release", cta: "Open releases" },
  ADMIN: { title: "Nothing is overdue", body: "Every open order is inside its due date.", href: "/orders", cta: "See all orders" },
  OWNER: { title: "Nothing is overdue", body: "Every open order is inside its due date.", href: "/orders", cta: "See all orders" },
};
const SUB: Record<string, string> = {
  SALES: "Here is what needs you, who is holding things up, and what is ready for a sales order.",
  PREPRESS: "Your jobs, your hours, and what is waiting for you on the board.",
  QA: "What is waiting for your check, and how the prepress team is doing.",
  RELEASE: "Press files waiting for the release check, and approvals that have reached Lumen Press.",
  PRODUCTION: "What is released for the press and how it is moving.",
  ADMIN: "Rules, targets and the health of the system, in one place.",
  OWNER: "The whole plant at a glance: orders, customers, team, time and cost.",
};

export default function Dashboard() {
  const app = useApp();
  if (!app) return null;
  const { db, user } = app; const now = Date.now(); const role = user.role; const isCust = role === "CUSTOMER";
  const mine = visibleRequests(db, user); const ids = new Set(mine.map((r) => r.id));
  const needs = (r: Request) => needsMyAction(r, user, db.customers, db.users);
  const rank = (a: Request, b: Request) => (a.priority === "URGENT" ? 0 : 1) - (b.priority === "URGENT" ? 0 : 1) || a.due.localeCompare(b.due);
  const waiting = mine.filter(needs).sort(rank); const open = mine.filter(OPEN); const late = open.filter((r) => new Date(r.due).getTime() < now).sort(rank);
  const st = (...s: Status[]) => mine.filter((r) => s.includes(r.status)); const m = metrics(mine, now); const customer = db.customers.find((c) => c.id === user.customerId);
  const me = team(db, now).find((p) => p.user.id === user.id); const flagged = (s: string) => mine.filter((r) => handoffState(r) === s).length;
  const released = st("PRODUCTION_RELEASED"); const ful = (f: string) => released.filter((r) => (r.fulfil ?? "IN_PRODUCTION") === f).length;
  const eff = totalEffort(mine, now); const week = now - 7 * 864e5;
  const sentBack = mine.flatMap((r) => r.versions.flatMap((v) => v.decisions)).filter((d) => d.decision !== "APPROVED" && Date.parse(d.at) >= week).length;

  // the single most useful next step for this person
  const queue = role === "PRODUCTION" ? released.filter((r) => (r.fulfil ?? "IN_PRODUCTION") === "IN_PRODUCTION") : role === "ADMIN" || role === "OWNER" ? late : waiting;
  const hero = queue[0]; const rest = queue.slice(1, 6);
  const heroReason = role === "PRODUCTION" ? "Released for the press. Print from this file." : role === "ADMIN" || role === "OWNER" ? "Past its due date. Open it to see who has the next move." : undefined;
  const queueTitle = role === "PRODUCTION" ? "Next to print" : role === "ADMIN" || role === "OWNER" ? "Also overdue" : isCust ? "Also waiting for your decision" : "Also waiting on you";

  const k = (label: string, value: string | number, hint: string, href: string, tone: Kpi["tone"], icon: Kpi["icon"]): Kpi => ({ label, value: String(value), hint, href, tone, icon });
  const KPIS: Record<string, Kpi[]> = {
    CUSTOMER: [k("Waiting on you", waiting.length, "proofs need your decision", "/orders?tab=mine", "yellow", ICONS.wait), k("With the factory", st("ITEM_MAPPING_PENDING", ...STAGES[1].statuses).length, "being prepared and checked", "/orders?tab=all", "cyan", ICONS.clock),
      k("Approved", st(...STAGES[3].statuses, ...STAGES[4].statuses).length, "going to the press", "/orders?tab=all", "green", ICONS.done), k("Printed", released.length, `${ful("DISPATCHED")} on the way, ${ful("DELIVERED")} delivered`, "/dispatch", "violet", ICONS.box)],
    SALES: [k("Needs you", waiting.length, "orders for you to move", "/orders?tab=mine", "yellow", ICONS.wait), k("Waiting on customers", st("CUSTOMER_APPROVAL_PENDING").length, "proofs not decided yet", "/follow-ups", "cyan", ICONS.people),
      k("Ready for a sales order", flagged("READY"), "approval has reached Lumen Press", "/handoff", "green", ICONS.done), k("Overdue", late.length, "open orders past their date", "/orders?tab=all", "magenta", ICONS.alert)],
    PREPRESS: [k("Waiting for prepress", st(...WAIT).length, "in the queue", "/prepress", "yellow", ICONS.wait), k("Working now", st("PREPRESS_IN_PROGRESS").length, me?.now ? `you are on ${me.now.title}` : "across the team", "/prepress", "cyan", ICONS.clock),
      k("Reworks waiting", st(...WAIT).filter((r) => r.versions.length > 0).length, "customer asked for changes", "/prepress", "magenta", ICONS.alert), k("Your hours this week", fmtH(me?.weekHours ?? 0), `${me?.sent ?? 0} proofs sent so far`, "/prepress", "violet", ICONS.clock)],
    QA: [k("Waiting for QA", st("INTERNAL_QA_REVIEW").length, "proofs to check", "/orders?tab=mine", "violet", ICONS.shield), k("Not yet assigned", st(...WAIT).filter((r) => !r.assigneeId).length, "jobs with nobody on them", "/prepress", "yellow", ICONS.wait),
      k("In prepress now", st("PREPRESS_IN_PROGRESS").length, "being worked on", "/prepress", "cyan", ICONS.clock), k("Sent back this week", sentBack, "changes or rejections", "/prepress", "magenta", ICONS.alert)],
    RELEASE: [k("Waiting for release", st("PRODUCTION_RELEASE_REVIEW").length, "press files to verify", "/release", "yellow", ICONS.wait), k("Press files being made", st("PRODUCTION_PREPARATION").length, "after approval", "/orders?tab=all", "cyan", ICONS.clock),
      k("Released", released.length, "available to production", "/release", "green", ICONS.done), k("Not delivered to Lumen Press", flagged("UNDELIVERED"), "approvals still queued", "/handoff", "magenta", ICONS.alert)],
    PRODUCTION: [k("Ready to print", ful("IN_PRODUCTION"), "released and in production", "/release", "cyan", ICONS.box), k("Dispatched", ful("DISPATCHED"), "on the way to customers", "/release", "yellow", ICONS.clock),
      k("Delivered", ful("DELIVERED"), "finished", "/orders?tab=done", "green", ICONS.done), k("Downloads logged", released.reduce((n, r) => n + r.releases.reduce((x, rel) => x + rel.downloads.length, 0), 0), "every one on the record", "/release", "violet", ICONS.shield)],
    ADMIN: [k("Overdue", late.length, "open orders past their date", "/orders?tab=all", "magenta", ICONS.alert), k("SLA breached", open.filter((r) => slaOf(r, db.sla, now)?.state === "breached").length, "past their step target", "/admin", "yellow", ICONS.clock),
      k("Not delivered to Lumen Press", flagged("UNDELIVERED"), "approvals still queued", "/handoff", "magenta", ICONS.alert), k("PrepFlow held for matching", db.events.filter((e) => e.status === "QUARANTINED").length, "outputs waiting for a person", "/integrations", "violet", ICONS.wait)],
    OWNER: [k("Open orders", open.length, `${db.customers.length} customers`, "/orders?tab=all", "cyan", ICONS.box), k("Overdue", late.length, "past their due date", "/orders?tab=all", "magenta", ICONS.alert),
      k("Approved first time", m.firstPassRate != null ? `${m.firstPassRate}%` : "None yet", "artworks approved on v1", "/prepress", "green", ICONS.done), k("Hours invested", fmtH(eff.hours), `${eff.hours ? Math.round((eff.reworkHours / eff.hours) * 100) : 0}% went on rework`, "/prepress", "violet", ICONS.clock)],
  };

  const tiles: Tile[] = STAGES.map((g) => ({ id: g.id, label: isCust ? g.you : g.label, statuses: g.statuses, bar: g.bar, who: isCust ? g.youWho : g.who }));

  const customers = (list: typeof db.customers) => (
    <Panel className="overflow-x-auto scroll-thin">
      <div className="px-5 pt-4"><h2 className="text-[15px] font-bold">Customers at a glance</h2><p className="text-[13px] text-mute">Who is waiting on whom, and where it is slipping</p></div>
      <table className="mt-2 w-full min-w-[560px] text-left text-sm">
        <thead className="border-b border-line bg-plate/60 text-[13px] text-mute"><tr>{["Customer", "Open", "Waiting on them", "Overdue", "SLA breached", "Released"].map((h) => <th key={h} className="px-4 py-2.5 font-semibold">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-line-2">{list.map((c) => {
          const rs = mine.filter((r) => r.customerId === c.id); const o = rs.filter(OPEN); const lt = o.filter((r) => new Date(r.due).getTime() < now).length;
          return <tr key={c.id}><td className="px-4 py-2.5 font-bold">{c.name}</td><td className="px-4 py-2.5">{o.length}</td><td className="px-4 py-2.5">{o.filter((r) => r.status === "CUSTOMER_APPROVAL_PENDING" || r.status === "NEEDS_INFORMATION").length}</td>
            <td className={cn("px-4 py-2.5 font-semibold", lt > 0 && "text-magenta")}>{lt}</td><td className="px-4 py-2.5">{o.filter((r) => slaOf(r, db.sla, now)?.state === "breached").length}</td><td className="px-4 py-2.5">{rs.filter((r) => r.status === "PRODUCTION_RELEASED").length}</td></tr>;
        })}</tbody>
      </table>
    </Panel>
  );
  const effortCard = isCust && customer?.showEffort && eff.hours > 0 && (
    <Panel className="flex flex-wrap items-center gap-x-8 gap-y-3 p-5" aria-label="Time invested in your artwork">
      <div className="min-w-[200px] flex-1"><p className="font-bold">Time we have invested in your artwork</p><p className="text-sm text-mute">Every proof, check and revision our prepress team has worked on for you.</p></div>
      {([["Hours so far", fmtH(eff.hours)], ["Orders", String(eff.orders)], ["Went on changes", `${eff.hours ? Math.round((eff.reworkHours / eff.hours) * 100) : 0}%`]] as const).map(([a, b]) => <div key={a}><p className="text-2xl font-extrabold tnum">{b}</p><p className="text-xs text-mute">{a}</p></div>)}
    </Panel>
  );
  const own = role === "SALES" ? db.customers.filter((c) => user.customerIds?.includes(c.id)) : db.customers;
  const P: Record<string, ReactNode> = {
    reasons: <ReasonsPanel key="reasons" reqs={mine} customer={isCust} />, follow: <FollowPanel key="follow" db={db} reqs={mine} now={now} />,
    handoff: <HandoffPanel key="handoff" reqs={mine} />, team: <TeamPanel key="team" db={db} now={now} me={user.id} />, effort: <EffortPanel key="effort" reqs={mine} now={now} />, rounds: <RoundsPanel key="rounds" db={db} reqs={mine} />,
    health: <HealthPanel key="health" db={db} reqs={mine} now={now} />, print: <PrintList key="print" reqs={mine} />, due: <DueStrip key="due" reqs={mine} now={now} />, customers: <div key="customers">{customers(own)}</div>, ceffort: <div key="ceffort">{effortCard}</div>,
  };
  const LEFT: Record<string, string[]> = { CUSTOMER: ["reasons"], SALES: ["follow", "customers"], PREPRESS: ["reasons"], QA: ["team", "reasons"], RELEASE: ["handoff"], PRODUCTION: ["print"], ADMIN: ["customers", "reasons", "team"], OWNER: ["customers", "team", "reasons"] };
  const RIGHT: Record<string, string[]> = { CUSTOMER: ["due", "ceffort"], SALES: ["due", "handoff", "rounds"], PREPRESS: ["due", "team", "effort"], QA: ["due", "effort", "rounds"], RELEASE: ["due", "reasons"], PRODUCTION: ["due"], ADMIN: ["health", "due", "effort", "handoff"], OWNER: ["health", "due", "handoff", "effort", "rounds"] };
  const activity = db.audit.filter((e) => (e.requestId ? ids.has(e.requestId) : !isCust) && (!isCust || CUSTOMER_ACTIONS.has(e.action))).slice(-8).reverse();
  const sub = isCust ? (waiting.length ? `${customer?.name}: ${waiting.length} ${waiting.length === 1 ? "proof needs" : "proofs need"} your decision. Everything else is with the factory.` : `${customer?.name}: nothing is waiting on you. We will tell you the moment a proof is ready.`) : `Hello ${user.name.split(" ")[0]}. ${SUB[role] ?? ""}`;

  return (
    <>
      <PageHead title="Dashboard" sub={sub} actions={role === "CUSTOMER" || role === "SALES" || role === "OWNER" ? <LinkBtn href="/orders/new" v="primary">New artwork order</LinkBtn> : undefined} />
      <Hero r={hero} user={user} more={queue.length - 1} reason={heroReason} empty={EMPTY[role]} />
      <KpiRow items={KPIS[role] ?? []} />
      <Pipeline tiles={tiles} mine={mine} needs={needs} title={isCust ? "Where your orders are" : "Where every order is"} sub={isCust ? "From your order to delivery. Yellow means it is waiting on you." : "From order to dispatch, in the order the work happens. Yellow means it is waiting on you."} />

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_minmax(0,400px)]">
        <div className="grid min-w-0 content-start gap-5 [&>*]:min-w-0">
          {rest.length > 0 && (
            <Panel className="p-5"><div className="mb-2 flex items-center justify-between"><h2 className="text-[15px] font-bold">{queueTitle}</h2><More href="/orders?tab=all">All orders</More></div>
              <ul className="divide-y divide-line-2">{rest.map((r) => { const na = nextFor(user, r); return (
                <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3"><Thumb r={r} className="w-24 shrink-0" />
                  <div className="min-w-[180px] flex-1"><Link href={`/orders/${r.id}`} className="font-bold hover:underline">{r.title}</Link><p className="text-[13px] text-mute">{na.label}</p></div>
                  <span className="flex items-center gap-2 text-xs">{r.priority === "URGENT" && <Chip tone="magenta">Urgent</Chip>}<DueTag iso={r.due} /></span>
                  <LinkBtn href={actionHref(r)} size="sm">{["ADMIN", "OWNER", "PRODUCTION"].includes(role) ? "Open" : na.cta}</LinkBtn></li>); })}</ul></Panel>
          )}
          {LEFT[role]?.map((key) => P[key])}
        </div>
        <aside className="grid min-w-0 content-start gap-5 [&>*]:min-w-0">{RIGHT[role]?.map((key) => P[key])}</aside>
      </div>

      <section className="mt-5" aria-label="Recent activity">
        <Panel className="p-5"><h2 className="mb-2 text-[15px] font-bold">Recent activity</h2>
          {activity.length === 0 ? <Empty title="Nothing yet" /> : (
            <ul className="divide-y divide-line-2">{activity.map((e) => (
              <li key={e.seq} className="flex items-start gap-3 py-2.5 text-sm"><Avatar u={isCust && e.role !== "CUSTOMER" ? { name: "Factory team", hue: 200 } : db.users.find((u) => u.id === e.actor) ?? { name: e.actorName, hue: 0 }} size={28} />
                <p className="min-w-0 flex-1"><b>{isCust && e.role !== "CUSTOMER" ? "The factory" : e.actorName}</b> <span className={REFUSED.has(e.action) ? "font-semibold text-magenta" : "text-ink-3"}>{ACTION_LABEL[e.action] ?? e.action.toLowerCase().replace(/_/g, " ")}</span>
                  {e.requestId && <> on <Link href={`/orders/${e.requestId}`} className="font-mono text-[13px] text-cyan hover:underline">{e.requestId}</Link></>}</p>
                <time className="shrink-0 text-xs text-mute">{ago(e.at, now)}</time></li>
            ))}</ul>
          )}</Panel>
      </section>
    </>
  );
}
