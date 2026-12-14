"use client";
import { BellRing, ChevronsUpDown, FolderTree, ClipboardCheck, Files, FilePlus2, LayoutDashboard, ListChecks, ListTodo, LogOut, Menu, PackageCheck, Plug, RotateCcw, ScrollText, Search, Settings2, ShieldCheck, Users, Workflow, Presentation, Truck, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { JOURNEY, NAV, pageLabel, START } from "@/lib/journey";
import { can, roleLabel } from "@/lib/perm";
import { needsMyAction, visibleRequests } from "@/lib/select";
import { startDemo } from "@/lib/demo";
import { resetDemo, signOut, switchUser, useSession } from "@/lib/store";
import { cn } from "@/lib/format";
import { DemoGuide } from "./DemoGuide";
import { Login } from "./Login";
import { Avatar, Toaster, btn, toast } from "./ui";

export function Logo({ dark }: { dark?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid size-7 grid-cols-2 gap-[3px]" aria-hidden>
        <i className="bg-[#00AEEF]" /><i className="bg-[#EC008C]" /><i className="bg-[#FFD400]" /><i className="bg-[#14171F] ring-1 ring-white/30" />
      </div>
      <span className={cn("text-[15px] leading-[1.05] font-extrabold tracking-tight", dark ? "text-white" : "text-ink")}>Artwork<br />Control Hub</span>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const session = useSession();
  const path = usePathname();
  const router = useRouter();
  const [nav, setNav] = useState(false);
  const [menu, setMenu] = useState(false);
  const [q, setQ] = useState("");
  useEffect(() => setNav(false), [path]);

  if (path.startsWith("/review/")) return <>{children}<Toaster /></>;
  if (path === "/workflow" && session && !session.user) return (
    <><div className="min-h-dvh bg-plate"><header className="flex items-center justify-between border-b border-line px-4 py-3 lg:px-8"><Logo /><Link href="/" className={btn("primary", "md")}>Sign in</Link></header>
      <main className="mx-auto max-w-[1240px] px-4 py-5 sm:py-7 lg:px-8 2xl:max-w-[1500px]">{children}</main></div><Toaster /></>
  );
  if (session && !session.user) return <><Login /><Toaster /></>;
  if (!session || !session.user) {
    return (
      <div className="grid min-h-dvh place-items-center"><div className="grid justify-items-center gap-4"><Logo /><p className="text-sm text-mute">Loading demo workspace…</p></div></div>
    );
  }
  const { db, user } = session as { db: typeof session.db; user: NonNullable<typeof session.user> };
  const mine = visibleRequests(db, user);
  const todo = mine.filter((r) => needsMyAction(r, user, db.customers, db.users)).length;
  const customer = db.customers.find((c) => c.id === user.customerId);
  const ICON: Record<string, LucideIcon> = {
    "/workflow": Workflow, "/": LayoutDashboard, "/orders": Files, "/orders/new": FilePlus2, "/folders": FolderTree, "/prepress": ListTodo, "/follow-ups": BellRing, "/contacts": Users,
    "/handoff": ListChecks, "/release": PackageCheck, "/dispatch": Truck, "/integrations": Plug, "/trust": ShieldCheck, "/audit": ScrollText, "/admin": Settings2,
  };
  // who may open what; a page the role is not allowed to use never shows, whatever the plan says
  const ALLOWED: Record<string, boolean> = {
    "/prepress": ["PREPRESS", "QA", "ADMIN", "OWNER"].includes(user.role), "/orders/new": can(user, "request:create"), "/contacts": user.role === "CUSTOMER" || can(user, "contacts:manage"),
    "/follow-ups": can(user, "request:triage"), "/folders": user.role !== "CUSTOMER", "/handoff": user.role !== "CUSTOMER",
    "/release": can(user, "release:download") || can(user, "release:authorize") || can(user, "artifact:register") || user.role === "OWNER",
    "/integrations": can(user, "integration:view"), "/audit": can(user, "audit:read"), "/admin": can(user, "admin:view"),
  };
  const items = (hs: string[]) => hs.filter((h) => ALLOWED[h] !== false).map((href) => ({ href, label: pageLabel(href, user.role), icon: ICON[href], badge: href === "/orders" ? todo : 0 }));
  const plan = NAV[user.role] ?? { flow: {}, records: [] };
  // Start, then the journey from order to dispatch (only the stages this role works in), then the records behind it.
  const groups = [
    { key: "start", n: 0, title: "Start", list: items(START) },
    ...JOURNEY.map((g) => ({ key: g.id, n: g.n, title: user.role === "CUSTOMER" ? g.you : g.label, list: items(plan.flow[g.n] ?? []) })),
    { key: "records", n: 0, title: "Records", list: items(plan.records) },
  ].filter((g) => g.list.length);
  const firstStage = groups.find((g) => g.n > 0)?.key;
  const active = (h: string) => (h === "/" ? path === "/" : path === h || (path.startsWith(h + "/") && !(h === "/orders" && path.startsWith("/orders/new"))));
  const pick = (id: string) => { switchUser(id); setMenu(false); router.push("/"); };
  const personas = [["Customer side", db.users.filter((u) => u.role === "CUSTOMER")], ["Factory side", db.users.filter((u) => u.role !== "CUSTOMER" && u.role !== "SERVICE")]] as const;

  const sidebar = (
    <div className="flex h-full min-h-0 flex-col bg-ink px-3 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-white">
      <div className="shrink-0 px-2 pb-5"><Logo dark /></div>
      <nav className="scroll-dark -mr-1 min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1" aria-label="Main">
        {groups.map((g, gi) => (
          <div key={g.key} className={gi ? (g.n ? "mt-1.5" : "mt-4") : ""}>
            {g.key === firstStage && <p className="mt-4 px-3 pb-2 text-[11px] font-bold tracking-wide text-ink-mute/70">Order to dispatch</p>}
            {g.n === 0
              ? <p className="px-3 pb-1 text-[11px] font-bold tracking-wide text-ink-mute/70">{g.title}</p>
              : <p className="flex items-center gap-2 px-3 pt-1.5 pb-1 text-[13px] font-bold text-white/90"><span className="grid size-5 shrink-0 place-items-center rounded-full bg-white/14 text-[11px] font-extrabold text-white">{g.n}</span>{g.title}</p>}
            <div className={cn("grid gap-0.5", g.n > 0 && "ml-[17px] border-l border-white/12 pl-1")}>
              {g.list.map((i) => (
                <Link key={i.href} href={i.href} aria-current={active(i.href) ? "page" : undefined}
                  className={cn("flex items-center rounded-lg text-sm font-semibold transition-colors", g.n ? "h-9 gap-2.5 px-2.5" : "h-10 gap-3 px-3", active(i.href) ? "bg-white/12 text-white" : "text-ink-mute hover:bg-white/6 hover:text-white")}>
                  <i.icon size={18} />{i.label}
                  {!!i.badge && <span className="ml-auto grid min-w-5 place-items-center rounded-full bg-yellow px-1.5 text-[11px] leading-5 font-extrabold text-ink" title={`${i.badge} waiting on you`}>{i.badge}</span>}
                </Link>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="mt-3 grid shrink-0 gap-2 border-t border-white/10 pt-3">
        <p className="hidden rounded-lg bg-white/6 px-3 py-2 text-xs leading-relaxed text-ink-mute [@media(min-height:800px)]:block">Mock-up with demo data. PrepFlow and Lumen Press’s system are simulated. Nothing leaves your browser.</p>
        <div className="relative">
          {menu && <button aria-label="Close menu" className="fixed inset-0 z-30 cursor-default" onClick={() => setMenu(false)} />}
          {menu && (
            <div className="absolute right-0 bottom-full left-0 z-40 mb-2 max-h-[70dvh] animate-pop overflow-auto rounded-xl bg-sheet p-2 text-ink shadow-2xl ring-1 ring-line">
              <p className="px-2.5 py-1.5 text-xs text-mute">Demo: switch persona to see what each role can do.</p>
              {personas.map(([g, us]) => (
                <div key={g} className="mb-1"><p className="px-2.5 pt-2 pb-1 text-xs font-bold text-mute">{g}</p>
                  {us.map((u) => (
                    <button key={u.id} onClick={() => pick(u.id)} className={cn("flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-plate", u.id === user.id && "bg-cyan-soft")}>
                      <Avatar u={u} size={30} /><span className="min-w-0"><span className="block truncate text-sm font-semibold">{u.name}</span><span className="block truncate text-xs text-mute">{roleLabel(u)}</span></span>
                    </button>
                  ))}
                </div>
              ))}
              <button onClick={() => { startDemo(true); setMenu(false); router.push("/workflow"); }} className="mt-1 flex w-full items-center gap-2 rounded-lg border-t border-line px-2.5 py-2.5 text-sm font-semibold text-ink hover:bg-plate"><Presentation size={15} />Run the live demo</button>
              <button onClick={() => { signOut(); setMenu(false); router.push("/"); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2.5 text-sm font-semibold text-ink hover:bg-plate"><LogOut size={15} />Sign out</button>
              <button onClick={() => { resetDemo(); setMenu(false); toast("Demo data reset."); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2.5 text-sm font-semibold text-mute hover:bg-plate hover:text-ink"><RotateCcw size={15} />Reset demo data</button>
            </div>
          )}
          <button onClick={() => setMenu((m) => !m)} aria-expanded={menu} className="flex w-full items-center gap-3 rounded-xl bg-white/8 p-2.5 text-left hover:bg-white/12">
            <Avatar u={user} size={34} />
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold">{user.name}</span><span className="block truncate text-xs text-ink-mute">{customer ? customer.name : roleLabel(user)}</span></span>
            <ChevronsUpDown size={16} className="shrink-0 text-ink-mute" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[248px] lg:block">{sidebar}</aside>
      {nav && (<div className="fixed inset-0 z-40 lg:hidden"><button aria-label="Close navigation" className="absolute inset-0 bg-ink/60" onClick={() => setNav(false)} /><div className="absolute inset-y-0 left-0 w-[264px] animate-pop">{sidebar}</div></div>)}
      <div className="lg:pl-[248px]">
        <div className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-line bg-plate/90 px-4 backdrop-blur lg:px-8">
          <button onClick={() => setNav(true)} aria-label="Open navigation" className="grid size-10 shrink-0 place-items-center rounded-lg hover:bg-ink/6 lg:hidden"><Menu size={20} /></button>
          <form className="relative max-w-md flex-1" onSubmit={(e) => { e.preventDefault(); router.push(`/orders?q=${encodeURIComponent(q)}`); }} role="search">
            <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-mute" />
            <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search orders" placeholder="Search order ID, item code or product" className="h-9 w-full rounded-lg bg-sheet pr-3 pl-9 text-sm max-sm:text-base ring-1 ring-line placeholder:text-mute/70 focus:ring-2 focus:ring-cyan focus:outline-none" />
          </form>
          <span className="ml-auto hidden rounded-full bg-yellow-soft px-3 py-1 text-xs font-bold text-yellow-ink sm:block">Demo data</span>
        </div>
        <main className="mx-auto max-w-[1240px] px-4 py-7 lg:px-8">{children}</main>
      </div>
      <div aria-hidden style={{ height: "var(--demo-h, 0px)" }} />
      <DemoGuide />
      <Toaster />
    </>
  );
}
