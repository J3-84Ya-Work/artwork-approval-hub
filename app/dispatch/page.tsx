"use client";
import { CheckCheck, Factory, Truck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Thumb } from "@/components/bits";
import { Btn, Chip, Empty, PageHead, Panel, Segmented, report } from "@/components/ui";
import { setFulfilment } from "@/lib/engine";
import { ago, cn } from "@/lib/format";
import { can } from "@/lib/perm";
import { visibleRequests } from "@/lib/select";
import { act, useApp } from "@/lib/store";
import type { Request } from "@/lib/types";

type State = "IN_PRODUCTION" | "DISPATCHED" | "DELIVERED";
const ORDER: State[] = ["IN_PRODUCTION", "DISPATCHED", "DELIVERED"];
const LABEL: Record<State, string> = { IN_PRODUCTION: "In production", DISPATCHED: "Dispatched", DELIVERED: "Delivered" };
const NEXT: Partial<Record<State, [State, string]>> = { IN_PRODUCTION: ["DISPATCHED", "Mark dispatched"], DISPATCHED: ["DELIVERED", "Mark delivered"] };
const TONE = { IN_PRODUCTION: "cyan", DISPATCHED: "yellow", DELIVERED: "green" } as const;

export default function Dispatch() {
  const app = useApp(); const [tab, setTab] = useState<State>("IN_PRODUCTION");
  if (!app) return null;
  const { db, user } = app; const cust = user.role === "CUSTOMER";
  if (user.role === "PREPRESS" || user.role === "QA") return <Panel><Empty title="Not available for your role" body="Dispatch is handled by production and the release authority. You can follow any order from the Orders page." /></Panel>;
  const manage = can(user, "release:download") || can(user, "admin:view");
  const st = (r: Request): State => r.fulfil ?? "IN_PRODUCTION";
  const rows = visibleRequests(db, user).filter((r) => r.status === "PRODUCTION_RELEASED");
  const count = (s: State) => rows.filter((r) => st(r) === s).length;
  // when the order reached its current step: the last status change on record, or the release itself
  const since = (r: Request) => db.audit.filter((e) => e.action === "FULFILMENT_SET" && e.requestId === r.id).at(-1)?.at ?? r.releases[0]?.at ?? r.updatedAt;
  const list = rows.filter((r) => st(r) === tab).sort((a, b) => since(b).localeCompare(since(a)));
  const cname = (r: Request) => db.customers.find((c) => c.id === r.customerId)?.name;

  return (
    <>
      <PageHead title={cust ? "Delivery" : "Dispatch"} sub={cust ? "Follow your printed orders from the press to your door." : "Everything that has been released, from the press to the customer's door. Move each order forward as it happens, and the customer sees it."} />
      <div className="mb-5 grid grid-cols-3 gap-3">
        {ORDER.map((s, i) => { const Icon = [Factory, Truck, CheckCheck][i]; return (
          <button key={s} type="button" onClick={() => setTab(s)} aria-pressed={tab === s} className={cn("flex items-center gap-3 rounded-xl bg-sheet p-3.5 text-left ring-1 transition-shadow hover:shadow-md sm:gap-4 sm:p-4", tab === s ? "ring-2 ring-cyan" : "ring-line")}>
            <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl sm:size-12", { cyan: "bg-cyan-soft text-[#065f80]", yellow: "bg-yellow-soft text-yellow-ink", green: "bg-green-soft text-[#0b6045]" }[TONE[s]])}><Icon size={22} /></span>
            <span className="min-w-0"><span className="block text-[28px] leading-none font-extrabold tnum">{count(s)}</span><span className="mt-1 block truncate text-[13px] font-semibold">{LABEL[s]}</span></span>
          </button>); })}
      </div>
      <div className="mb-4"><Segmented label="Dispatch status" value={tab} onChange={setTab} options={ORDER.map((s) => ({ id: s, label: LABEL[s], count: count(s) }))} /></div>
      <Panel>
        {list.length === 0 ? <Empty title={tab === "IN_PRODUCTION" ? "Nothing is in production" : tab === "DISPATCHED" ? "Nothing is on the way" : "Nothing has been delivered yet"} body={tab === "IN_PRODUCTION" ? "Orders appear here the moment they are released to the press." : tab === "DISPATCHED" ? "Orders move here once they leave the factory." : "Delivered orders stay here as a record."} /> : (
          <ul className="divide-y divide-line-2">
            {list.map((r) => { const s = st(r); const idx = ORDER.indexOf(s); const next = NEXT[s]; return (
              <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
                <Thumb r={r} className="w-28 shrink-0" />
                <div className="min-w-[200px] flex-1">
                  <Link href={`/orders/${r.id}`} className="font-bold hover:underline">{r.title}</Link>
                  <p className="mt-0.5 text-[13px] text-mute"><span className="font-mono text-xs">{r.id}</span>{!cust && cname(r) && <> · {cname(r)}</>}{r.releases[0]?.validFor && <> · {r.releases[0].validFor}</>}</p>
                  <ol className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold" aria-label="Where it is">
                    {ORDER.map((x, i) => <li key={x} className={cn("flex items-center gap-1.5", i <= idx ? "text-ink" : "text-mute/60")}><i className={cn("size-2 rounded-full", i <= idx ? "bg-green" : "bg-line")} />{LABEL[x]}{i < 2 && <span className="text-mute/50" aria-hidden>›</span>}</li>)}
                  </ol>
                </div>
                <div className="flex flex-col items-start gap-1.5 sm:items-end">
                  <Chip tone={TONE[s]}>{LABEL[s]}</Chip>
                  <span className="text-xs text-mute">{LABEL[s]} {ago(since(r))}</span>
                </div>
                {manage && next && <Btn size="sm" v="primary" onClick={() => report(act(setFulfilment, { id: r.id, state: next[0] }), `${r.title}: ${LABEL[next[0]].toLowerCase()}. The customer is told.`)}>{next[1]}</Btn>}
              </li>); })}
          </ul>
        )}
      </Panel>
      {cust && <p className="mt-3 px-1 text-sm text-mute">You are told by email each time an order moves on.</p>}
    </>
  );
}
