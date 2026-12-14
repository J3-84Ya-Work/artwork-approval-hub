"use client";
import { ArrowRight, ChevronLeft, ChevronRight, MousePointerClick } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DemoLaunch } from "@/components/DemoGuide";
import { Btn, Chip, LinkBtn, PageHead, Panel } from "@/components/ui";
import { JOURNEY, NAV, pageLabel } from "@/lib/journey";
import { can, roleLabel } from "@/lib/perm";
import { signIn, useSession } from "@/lib/store";
import { CUSTOMER, FACTORY, type Flow, type Step } from "@/lib/workflow";
import { cn } from "@/lib/format";
import type { DB, Role } from "@/lib/types";

const LW = 96, LH = 166, CARD_H = 142, FULL = 1176;
const TOP: Record<string, string> = { Customer: "bg-yellow", You: "bg-yellow", Sales: "bg-cyan", Prepress: "bg-cyan", "The factory": "bg-cyan", "QA lead": "bg-violet", Release: "bg-violet", Production: "bg-green" };

function Swimlane({ flow, sel, onSel, mine }: { flow: Flow; sel: number; onSel: (st: Step) => boolean; mine: (st: Step) => boolean }) {
  const cols = flow.steps.length;
  const CW = Math.min(230, Math.floor((FULL - LW) / cols)); const CARD_W = CW - 18;
  const W = LW + cols * CW; const H = flow.lanes.length * LH + 54;
  const x = (i: number) => LW + i * CW + (CW - CARD_W) / 2; const y = (lane: number) => lane * LH + (LH - CARD_H) / 2;
  const s = flow.steps;
  const box = useRef<HTMLDivElement>(null); const [avail, setAvail] = useState(0);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setAvail(el.clientWidth)); ro.observe(el); setAvail(el.clientWidth); return () => ro.disconnect(); }, []);
  const k = avail ? Math.min(1, Math.max(0.78, avail / W)) : 1; // shrink to fit the panel; below 78% it scrolls instead of getting unreadable
  const arrows = s.slice(0, -1).map((a, i) => {
    const b = s[i + 1]; const x1 = x(i) + CARD_W, y1 = y(a.lane) + CARD_H / 2, x2 = x(i + 1), y2 = y(b.lane) + CARD_H / 2, xm = (x1 + x2) / 2;
    return <path key={i} d={y1 === y2 ? `M${x1} ${y1}H${x2 - 1}` : `M${x1} ${y1}H${xm}V${y2}H${x2 - 1}`} fill="none" stroke="#98a2b6" strokeWidth="1.6" markerEnd="url(#arr)" />;
  });
  const lf = flow.loop.from - 1, lt = flow.loop.to - 1;
  const lowY = Math.max(y(s[lf].lane), y(s[lt].lane)) + CARD_H + 9;
  const xf = x(lf) + CARD_W / 2, xt = x(lt) + CARD_W / 2;
  return (
    <div ref={box} className="scroll-thin overflow-x-auto">
      <div style={{ width: W * k, height: H * k }}>
      <div className="relative origin-top-left" style={{ width: W, height: H, transform: `scale(${k})` }}>
        {flow.lanes.map((l, i) => (
          <div key={l} className={cn("absolute inset-x-0 border-b border-line-2", i % 2 ? "bg-sheet" : "bg-plate/60")} style={{ top: i * LH, height: LH }}>
            <p className="absolute top-1/2 left-4 w-[72px] -translate-y-1/2 text-[13px] leading-tight font-bold">{l}</p>
          </div>
        ))}
        <svg className="pointer-events-none absolute inset-0" width={W} height={H} aria-hidden>
          <defs><marker id="arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="#98a2b6" /></marker>
            <marker id="arrm" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="#c4206f" /></marker></defs>
          {arrows}
          <path d={`M${xf} ${y(s[lf].lane) + CARD_H}V${lowY}H${xt}V${y(s[lt].lane) + CARD_H + 1}`} fill="none" stroke="#c4206f" strokeWidth="1.6" strokeDasharray="6 4" markerEnd="url(#arrm)" />
        </svg>
        <p className="absolute rounded-full bg-sheet px-2.5 py-1 text-[11px] leading-tight font-semibold text-[#9c1558] ring-1 ring-magenta/30" style={{ left: Math.min(xt, xf) + 10, top: lowY + 6, width: Math.max(180, Math.abs(xf - xt) - 20) }}>↺ {flow.loop.label}</p>
        {s.map((st, i) => (
          <button key={st.n} onClick={() => onSel(st)} aria-pressed={sel === i} aria-label={`Step ${st.n}: ${st.title}`}
            className={cn("absolute z-10 overflow-hidden rounded-lg bg-sheet p-2.5 text-left shadow-sm ring-1 transition-[box-shadow,opacity] hover:shadow-md", sel === i ? "ring-2 ring-cyan shadow-md" : "ring-line", !mine(st) && "opacity-30 hover:opacity-70")}
            style={{ left: x(i), top: y(st.lane), width: CARD_W, height: CARD_H }}>
            <i className={cn("absolute inset-x-0 top-0 h-1", TOP[st.role] ?? "bg-cyan")} />
            <p className="mt-1 flex items-center gap-1.5 text-[11px] text-mute"><b className="grid size-[18px] place-items-center rounded-full bg-ink text-[10px] text-white">{st.n}</b>{st.role}</p>
            <p className="mt-1 text-[13px] leading-[1.2] font-bold">{st.title}</p>
            <p className="mt-1 line-clamp-4 text-[11.5px] leading-[1.35] text-mute">{st.short}</p>
          </button>
        ))}
      </div>
      </div>
    </div>
  );
}

function Detail({ st, db, i, prev, next, go, onSel }: { st: Step; db: DB; i: number; prev?: number; next?: number; go: (p: string, path: string) => void; onSel: (i: number) => void }) {
  const who = db.users.find((u) => u.id === st.persona);
  return (
    <Panel className="mt-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <b className="grid size-8 place-items-center rounded-full bg-ink text-sm text-white">{st.n}</b>
        <div className="min-w-[10rem] flex-1"><h2 className="text-xl font-extrabold tracking-tight">{st.title}</h2><p className="text-sm text-mute">{st.role} · stage {st.stage}, {JOURNEY[st.stage - 1].label}</p></div>
        <div className="flex gap-1.5">
          <Btn size="sm" disabled={prev === undefined} onClick={() => prev !== undefined && onSel(prev)} aria-label="Previous step"><ChevronLeft size={16} />Previous</Btn>
          <Btn size="sm" disabled={next === undefined} onClick={() => next !== undefined && onSel(next)} aria-label="Next step">Next<ChevronRight size={16} /></Btn>
        </div>
      </div>
      <div className="mt-5 grid gap-6 md:grid-cols-3">
        <div><h3 className="mb-2 text-[13px] font-bold text-mute">{st.role === "You" || st.role === "The factory" ? "What happens" : `What ${st.role === "Customer" ? "the customer" : "they"} do`}</h3>
          <ul className="grid gap-2 text-sm">{st.does.map((d) => <li key={d} className="flex gap-2"><i className="mt-[7px] size-1.5 shrink-0 rounded-full bg-ink" />{d}</li>)}</ul></div>
        <div><h3 className="mb-2 text-[13px] font-bold text-mute">What the hub does for you</h3>
          <ul className="grid gap-2 text-sm">{st.hub.map((d) => <li key={d} className="flex gap-2"><i className="mt-[7px] size-1.5 shrink-0 rounded-full bg-green" />{d}</li>)}</ul></div>
        <div className="rounded-xl bg-plate p-4"><h3 className="mb-1 text-[13px] font-bold text-mute">See this step</h3>
          <p className="mb-3 text-sm">{st.open}, as {who?.name ?? "this person"}{who ? ` (${roleLabel(who)})` : ""}.</p>
          <Btn v="primary" onClick={() => go(st.persona, st.path(db))}><MousePointerClick size={16} />Open it</Btn></div>
      </div>
    </Panel>
  );
}

const ROLES = [
  { label: "Customer", role: "CUSTOMER" as Role, persona: "u-aarav", match: ["Customer"], blurb: "Places the order and decides on each proof." },
  { label: "Sales", role: "SALES" as Role, persona: "u-riya", match: ["Sales"], blurb: "Confirms the item code, follows up with customers, and raises the sales order once the approval has reached Lumen Press." },
  { label: "Prepress", role: "PREPRESS" as Role, persona: "u-dev", match: ["Prepress"], blurb: "Works the prepress board, prepares proofs in PrepFlow, and makes the press file after approval." },
  { label: "QA lead", role: "QA" as Role, persona: "u-meera", match: ["QA lead"], blurb: "Checks every proof before the customer sees it, and hands waiting work to the team." },
  { label: "Release", role: "RELEASE" as Role, persona: "u-sanjay", match: ["Release"], blurb: "Verifies the link to the approved proof and releases to production." },
  { label: "Production", role: "PRODUCTION" as Role, persona: "u-kabir", match: ["Production"], blurb: "Prints only from the released file, logs every download, and marks dispatch." },
  { label: "Owner", role: "OWNER" as Role, persona: "u-owner", match: null, blurb: "Sees every step, runs the plant and can place an order for any customer. Cannot approve proofs or release files." },
] as const;

function StageStrip({ flow, sel, onSel, you, role }: { flow: Flow; sel: number; onSel: (i: number) => void; you: boolean; role?: Role }) {
  const cur = flow.steps[sel].stage; const pages = role ? NAV[role]?.flow[cur] ?? [] : null;
  return (
    <section aria-label="The six stages from order to dispatch" className="mb-4">
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {JOURNEY.map((g, i) => (
          <li key={g.id} className="relative">
            <button type="button" aria-pressed={cur === g.n} onClick={() => { const k = flow.steps.findIndex((x) => x.stage === g.n); if (k >= 0) onSel(k); }}
              className={cn("flex h-full w-full items-start gap-2.5 rounded-xl p-3 text-left ring-1 transition-colors", cur === g.n ? "bg-cyan-soft ring-2 ring-cyan" : "bg-sheet ring-line hover:bg-plate")}>
              <b className="grid size-6 shrink-0 place-items-center rounded-full bg-ink text-xs text-white">{g.n}</b>
              <span className="min-w-0"><b className="block text-sm">{you ? g.you : g.label}</b><span className="text-xs text-mute">{you ? g.youShort : g.short}</span></span>
            </button>
            {i < JOURNEY.length - 1 && <ArrowRight size={14} className="absolute top-1/2 -right-[11px] z-10 hidden -translate-y-1/2 text-mute lg:block" aria-hidden />}
          </li>
        ))}
      </ol>
      {pages && role && (
        <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm" aria-live="polite">
          <span className="text-mute">In the side menu, stage {cur}:</span>
          {pages.length ? pages.map((h) => <Link key={h} href={h} className="rounded-full bg-sheet px-3 py-1 text-[13px] font-semibold ring-1 ring-line hover:bg-cyan-soft">{pageLabel(h, role)}</Link>) : <span className="text-mute">nothing for this role. The team that owns this stage handles it.</span>}
        </p>
      )}
    </section>
  );
}

export default function Workflow() {
  const s = useSession(); const router = useRouter(); const [sel, setSel] = useState(0); const [role, setRole] = useState<string | null>(null);
  if (!s) return null;
  const { db, user } = s;
  const cust = user?.role === "CUSTOMER";
  const flow = cust ? CUSTOMER : FACTORY;
  const R = cust ? undefined : ROLES.find((r) => r.label === role);
  const mine = (st: Step) => !R || !R.match || (R.match as readonly string[]).includes(st.role);
  const idxs = flow.steps.map((_, k) => k).filter((k) => mine(flow.steps[k]));
  const i = Math.min(sel, flow.steps.length - 1); const st = flow.steps[i];
  const pos = idxs.indexOf(i);
  const prev = pos > 0 ? idxs[pos - 1] : pos === -1 ? [...idxs].reverse().find((k) => k < i) : undefined;
  const next = pos >= 0 && pos < idxs.length - 1 ? idxs[pos + 1] : pos === -1 ? idxs.find((k) => k > i) : undefined;
  const go = (persona: string, path: string) => { signIn(persona); router.push(path); };
  const pick = (label: string) => {
    const r = ROLES.find((x) => x.label === label)!; setRole(label);
    const first = flow.steps.findIndex((x) => !r.match || (r.match as readonly string[]).includes(x.role)); if (first >= 0) setSel(first);
  };
  const who = R && db.users.find((u) => u.id === R.persona);
  const nums = idxs.map((k) => flow.steps[k].n);

  return (
    <>
      <PageHead title={cust ? "From your order to delivery" : "Order to dispatch"}
        sub={cust ? "Six stages, from the files you send to the printed order at your door. You always know who has the next move."
          : "One path from the customer's order to the dispatched goods, in six stages. The side menu follows the same order, so each person sees the stages they work in."}
        actions={cust ? <LinkBtn href="/orders/new" v="primary">Send an order</LinkBtn> : (
          <div role="group" aria-label="Walk through as" className="flex flex-wrap items-center gap-1.5"><span className="mr-1 text-sm text-mute">Walk through as</span>
            {ROLES.map((r) => <Btn key={r.label} size="sm" v={role === r.label ? "primary" : "secondary"} aria-pressed={role === r.label} onClick={() => (role === r.label ? setRole(null) : pick(r.label))}>{r.label}</Btn>)}</div>
        )} />

      {R && (
        <Panel className="mb-4 flex flex-wrap items-center gap-3 border-l-4 border-l-cyan p-4 ring-cyan/30" role="status">
          <div className="min-w-[260px] flex-1"><p className="font-bold">{R.label}: {R.match ? `step${nums.length > 1 ? "s" : ""} ${nums.join(" and ")}` : "all steps"}</p><p className="text-sm text-mute">{R.blurb} The other steps are dimmed.</p></div>
          <div className="flex gap-2"><Btn v="primary" size="sm" onClick={() => go(R.persona, "/")}><MousePointerClick size={15} />Open the app as {who?.name ?? R.label}</Btn><Btn size="sm" onClick={() => setRole(null)}>Show all steps</Btn></div>
        </Panel>
      )}

      {user && !cust && <DemoLaunch />}

      <StageStrip flow={flow} sel={i} onSel={setSel} you={!!cust} role={(R?.role ?? user?.role) as Role | undefined} />

      <Panel className="hidden overflow-hidden md:block"><Swimlane flow={flow} sel={i} onSel={(x) => { setSel(flow.steps.indexOf(x)); return true; }} mine={mine} /></Panel>
      <Panel className="p-4 text-sm text-mute md:hidden">Select a step to see what happens. Rotate your phone or use a wider screen to see the full lane diagram.</Panel>
      <ol className="mt-3 grid gap-2 md:hidden">
        {flow.steps.map((x, k) => (
          <li key={x.n}><button onClick={() => setSel(k)} aria-pressed={i === k} className={cn("flex w-full items-start gap-3 rounded-xl bg-sheet p-3 text-left ring-1", i === k ? "ring-2 ring-cyan" : "ring-line", !mine(x) && "opacity-40")}>
            <b className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-ink text-xs text-white">{x.n}</b><span><b className="block text-[15px]">{x.title}</b><span className="text-xs text-mute">{x.role} · {x.short}</span></span></button></li>
        ))}
      </ol>

      <Detail st={st} db={db} i={i} prev={prev} next={next} go={go} onSel={setSel} />

      <section className="mt-6" aria-label={flow.featuresTitle}>
        <h2 className="mb-3 text-[17px] font-bold">{flow.featuresTitle}</h2>
        <ul className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {flow.features.map(([name, n, href, blurb]) => {
            const dim = !!R && !!R.match && n > 0 && !(R.match as readonly string[]).includes(flow.steps[n - 1].role);
            const inner = (<><span className="mt-0.5 shrink-0 rounded-full bg-ink px-2 py-0.5 text-[11px] font-bold text-white">{n ? `Step ${n}` : "All steps"}</span><span><b className="block text-sm">{name}</b><span className="text-[13px] text-mute">{blurb}</span></span></>);
            const cls = cn("flex h-full items-start gap-3 rounded-xl bg-sheet p-3.5 ring-1 ring-line", dim && "opacity-35", user && "hover:bg-cyan-soft");
            return <li key={name}>{user ? <Link href={href} className={cls}>{inner}</Link> : <div className={cls}>{inner}</div>}</li>;
          })}
        </ul>
      </section>

      <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Panel className="p-5">
          <h2 className="mb-3 text-[17px] font-bold">Status of each proof</h2>
          <div className="grid gap-2">{flow.status.map((row, r) => (
            <div key={r} className="flex flex-wrap items-center gap-1.5">{r > 0 && <span className="text-mute" aria-hidden>then</span>}{row.map(([l, t], k) => l === "or" ? <span key={l} className="text-sm text-mute">or</span> : <span key={l} className="flex items-center gap-1.5"><Chip tone={t}>{l}</Chip>{k < row.length - 1 && row[k + 1][0] !== "or" && <span className="text-mute" aria-hidden>›</span>}</span>)}</div>
          ))}</div>
          <p className="mt-3 text-sm text-mute">Each version has its own status. When v2 is registered, v1 becomes superseded and can no longer be approved. Its history stays.</p>
        </Panel>
        <Panel className="p-5">
          <h2 className="mb-3 text-[17px] font-bold">Rules built in</h2>
          <ul className="grid gap-2.5 text-sm">{flow.rules.map(([b, t]) => <li key={b}><b>{b}</b> <span className="text-ink-3">{t}</span></li>)}</ul>
        </Panel>
        <Panel className="p-5">
          <h2 className="mb-3 text-[17px] font-bold">{cust ? "Good to know" : "Approval options"}</h2>
          <ul className="grid gap-2.5 text-sm">{flow.options.map(([b, t]) => <li key={b}><b>{b}.</b> <span className="text-ink-3">{t}</span></li>)}</ul>
        </Panel>
        <Panel className="p-5">
          <h2 className="mb-3 text-[17px] font-bold">{cust ? "Your files and history" : "How it fits with PrepFlow and Lumen Press’s system"}</h2>
          <ul className="grid gap-2.5 text-sm">{flow.fits.map(([b, t]) => <li key={b}><b>{b}.</b> <span className="text-ink-3">{t}</span></li>)}</ul>
        </Panel>
      </div>
      {!cust && (
        <Panel className="mt-6 p-5" aria-label="Where this goes next">
          <h2 className="text-[17px] font-bold">Where this can grow</h2>
          <p className="mt-0.5 mb-4 text-sm text-mute">Artwork approval comes first and stands on its own. Each next module reuses the same orders, people and audit trail.</p>
          <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {([["Artwork approval", "Live in this mock-up", true], ["Job scheduling", "Plan the press from approved work", false], ["Cost estimation", "Quote from the real hours already logged", false], ["BOM and materials", "Link approved artwork to what it needs", false], ["Reports", "Rework, turnaround and team time", false]] as const).map(([t, d, now]) => (
              <li key={t} className={`rounded-xl p-3.5 ring-1 ring-inset ${now ? "bg-green-soft ring-green/40" : "bg-plate ring-line"}`}><p className="font-bold">{t}</p><p className="mt-0.5 text-[13px] text-mute">{d}</p></li>
            ))}
          </ol>
        </Panel>
      )}
    </>
  );
}
