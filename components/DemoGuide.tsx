"use client";
// The presenter bar for the live demo. It sits at the bottom of every screen while a demo is running.
import { CheckCheck, ChevronDown, ChevronUp, Eye, Play, Presentation, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { ACTOR, COPY, findOrder, handPath, ORDER, patchDemo, runStep, startDemo, stopDemo, STAGE, useDemo, whereIs, type StepKey } from "@/lib/demo";
import { cn } from "@/lib/format";
import { JOURNEY } from "@/lib/journey";
import { roleLabel } from "@/lib/perm";
import { resetDemo, switchUser, useSession } from "@/lib/store";
import { Avatar, Btn, Panel, Switch, toast } from "./ui";

const ghost = "inline-flex h-9 items-center gap-1.5 rounded-lg bg-white/10 px-3 text-[13px] font-semibold text-white hover:bg-white/20 [@media(pointer:coarse)]:h-11";

export function DemoGuide() {
  const s = useSession(); const d = useDemo(); const router = useRouter(); const bar = useRef<HTMLElement>(null);
  const db = s?.db; const order = db && d ? findOrder(db, d) : undefined;
  const w = d ? whereIs(order, d) : null; const key = w && w.step !== "done" && w.step !== "paused" ? w.step : null;

  // adopt an order placed by hand, and forget one that has gone (demo data was reset)
  useEffect(() => { if (!d || !db) return; if (!d.orderId && order) patchDemo({ orderId: order.id }); else if (d.orderId && !order) patchDemo({ orderId: null, ack: false }); }, [d, db, order]);
  // keep the page clear of the bar
  useEffect(() => {
    const el = bar.current; const root = document.documentElement; if (!el) { root.style.removeProperty("--demo-h"); return; }
    const put = () => root.style.setProperty("--demo-h", `${el.offsetHeight}px`); put(); const ro = new ResizeObserver(put); ro.observe(el);
    return () => { ro.disconnect(); root.style.removeProperty("--demo-h"); };
  }, [!!d, d?.open, w?.step]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!s?.user || !d || !w) return null;
  const i = key ? ORDER.indexOf(key) : ORDER.length; const round = "round" in w ? w.round : 1; const ctx = { round, rework: d.rework };
  const actor = key ? db!.users.find((u) => u.id === ACTOR[key]) : undefined; const stage = key ? STAGE[key] : w.step === "done" ? 7 : 0;

  const doIt = (k: StepKey) => { const res = runStep(k, d); if (res.ok) router.push(res.goto); else toast(res.error, "err"); };
  const show = (k: StepKey) => { switchUser(ACTOR[k]); router.push(handPath(k, order)); };
  const restart = () => { resetDemo(); startDemo(d.rework); router.push("/workflow"); };

  if (!d.open) return (
    <aside ref={bar} aria-label="Live demo guide" className="pointer-events-none fixed inset-x-0 bottom-0 z-30 lg:left-[248px]">
      <div className="mx-auto flex max-w-[1240px] justify-end px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:px-8">
        <button type="button" onClick={() => patchDemo({ open: true })} className="pointer-events-auto flex max-w-full items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-white shadow-xl ring-1 ring-white/15">
          <Presentation size={16} className="shrink-0 text-cyan" /><span className="truncate">Live demo · {key ? `step ${i + 1} of ${ORDER.length} · ${COPY[key].title(ctx)}` : w.step === "done" ? "complete" : "paused"}</span><ChevronUp size={16} className="shrink-0" />
        </button>
      </div>
    </aside>
  );

  return (
    <section ref={bar} role="region" aria-label="Live demo guide" className="fixed inset-x-0 bottom-0 z-30 lg:left-[248px]">
      <div className="mx-auto max-w-[1240px] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:px-8">
        <div className="rounded-2xl bg-ink p-3.5 text-white [@media(max-height:620px)]:p-2.5 shadow-[0_-10px_40px_rgb(0_0_0/.35)] ring-1 ring-white/10 sm:p-4">
          <div className="flex items-center gap-x-3 gap-y-2 max-sm:gap-2 sm:flex-wrap">
            <span className="flex items-center gap-2 text-[13px] font-bold"><Presentation size={16} className="shrink-0 text-cyan" /><span className="max-sm:sr-only">Live demo</span>{order && <span className="hidden max-w-[24ch] truncate font-medium text-white/60 sm:inline">· {order.title}</span>}</span>
            <ol className="flex items-center gap-1" aria-label="The six stages"><li className="text-[11px] font-semibold text-white/50 sm:hidden" aria-hidden>Stage</li>
              {JOURNEY.map((g) => { const done = g.n < stage; const here = g.n === stage; return (
                <li key={g.id} aria-current={here ? "step" : undefined} className={cn("flex items-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-bold", !here && "max-sm:hidden", here ? "bg-cyan text-white" : done ? "bg-green/25 text-[#8fe3c1]" : "bg-white/8 text-white/50")}>
                  {done ? <CheckCheck size={12} /> : g.n}<span className={cn(here ? "inline" : "hidden lg:inline")}>{g.label}</span></li>); })}
            </ol>
            <span className="ml-auto flex items-center gap-1.5">
              <button type="button" onClick={restart} aria-label="Restart the demo" title="Reset the demo data and start again" className={ghost}><RotateCcw size={14} /><span className="hidden sm:inline">Restart</span></button>
              <button type="button" onClick={() => patchDemo({ open: false })} aria-label="Hide the guide" className={ghost}><ChevronDown size={15} /></button>
              <button type="button" onClick={stopDemo} aria-label="End the demo" className={ghost}><X size={15} /><span className="hidden sm:inline">End</span></button>
            </span>
          </div>

          {key && actor ? (
            <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto] md:items-end [@media(max-height:620px)]:mt-2 [@media(max-height:620px)]:gap-2">
              <div className="flex min-w-0 items-start gap-3">
                <Avatar u={actor} size={40} />
                <div className="min-w-0" aria-live="polite">
                  <p className="text-xs font-semibold text-white/60">Step {i + 1} of {ORDER.length} · {actor.name}, {roleLabel(actor).toLowerCase()}{round > 1 && key !== "place" && key !== "map" && STAGE[key] <= 3 ? ` · revision v${round}` : ""}</p>
                  <h2 className="text-lg leading-tight font-extrabold">{COPY[key].title(ctx)}</h2>
                  <p className="mt-1 text-sm text-white/85 [@media(max-height:620px)]:hidden">{COPY[key].say(ctx)}</p>
                  <p className="mt-1 hidden text-[13px] text-[#9fdcc5] sm:block"><b>Why it matters:</b> {COPY[key].why}</p>
                  {key === "place" && <div className="mt-2.5 [@media(max-height:620px)]:hidden"><Switch checked={d.rework} onChange={(v) => patchDemo({ rework: v })}><span className="sm:hidden">Include a round of changes</span><span className="hidden sm:inline">Include one round of changes, to show rework and version history</span></Switch></div>}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 md:justify-end">
                <button type="button" onClick={() => show(key)} className={ghost}><Eye size={15} />Show me</button>
                <Btn v="primary" size="lg" onClick={() => doIt(key)} aria-label={`${COPY[key].cta}, as ${actor.name}`}><Play size={16} />{COPY[key].cta}</Btn>
              </div>
            </div>
          ) : w.step === "done" ? (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-green text-white"><CheckCheck size={20} /></span>
              <div className="min-w-[220px] flex-1"><h2 className="text-lg font-extrabold">That was one order, from order to dispatch</h2>
                <p className="text-sm text-white/85">{order ? `${order.title}: ${order.versions.length} ${order.versions.length === 1 ? "version" : "versions"}, ${ORDER.length} steps, six people, all on the record.` : "Every step is on the record."}</p></div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => { switchUser("u-owner"); router.push("/audit"); }} className={ghost}><Eye size={15} />Open the audit trail</button>
                <Btn v="primary" onClick={restart}><RotateCcw size={15} />Run it again</Btn>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm"><p className="min-w-[220px] flex-1 text-white/85">The demo order is on hold or cancelled, so the walk-through has paused. Resume it from the order page to carry on.</p>{order && <Link href={`/orders/${order.id}`} className={ghost}>Open the order</Link>}</div>
          )}
        </div>
      </div>
    </section>
  );
}

/** The panel on How it works that starts (or shows) the demo. */
export function DemoLaunch() {
  const d = useDemo(); const s = useSession(); const router = useRouter();
  const w = d && s ? whereIs(findOrder(s.db, d), d) : null; const i = w && w.step !== "done" && w.step !== "paused" ? ORDER.indexOf(w.step) : -1;
  return (
    <Panel className="mb-5 flex flex-wrap items-center gap-4 p-4 ring-2 ring-cyan/30 sm:p-5">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-cyan-soft text-cyan"><Presentation size={22} /></span>
      <div className="min-w-[240px] flex-1">
        <p className="font-bold">Show a client one order, start to finish</p>
        <p className="text-sm text-mute">{d ? (w?.step === "done" ? "The demo order has been delivered." : `A demo is running${i >= 0 ? `, at step ${i + 1} of ${ORDER.length}` : ""}. The guide at the bottom of the screen tells you whose turn it is.`) : "Runs one real order through all six stages with the right person at each step. A guide at the bottom tells you whose turn it is and what to say."}</p>
      </div>
      {d ? <div className="flex gap-2"><Btn onClick={() => patchDemo({ open: true })}>Show the guide</Btn><Btn onClick={stopDemo}>End the demo</Btn></div>
        : <Btn v="primary" size="lg" onClick={() => { startDemo(true); router.push("/workflow"); }}><Play size={16} />Start the live demo</Btn>}
    </Panel>
  );
}
