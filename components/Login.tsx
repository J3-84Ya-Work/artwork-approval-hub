"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { findContact, signIn, useSession } from "@/lib/store";
import type { DB, Request } from "@/lib/types";
import { Logo } from "./Shell";
import { ProofArt } from "./ProofArt";
import { CustomerTree, FactoryTree } from "./OrgTree";
import { Btn, Input, Segmented } from "./ui";

const DEMO: Pick<Request, "id" | "product" | "brand" | "palette" | "spec"> = {
  id: "ORD-DEMO", product: "Crunch Granola", brand: "Greenleaf", palette: ["#1F7A4D", "#F2B705"],
  spec: { size: "", substrate: "", process: "", colors: "", finish: "", netContent: "400 g", barcode: "", notes: "" },
};
export const fmtMobile = (m: string) => `${m.slice(0, 5)} ${m.slice(5)}`;

/** Wrong-number guard shared by sign-in and review links: 5 misses locks the form for a minute. */
export function useAttempts() {
  const fails = useRef(0); const until = useRef(0);
  return {
    locked: () => Date.now() < until.current,
    miss: () => { if (++fails.current >= 5) { until.current = Date.now() + 60_000; fails.current = 0; } },
    hit: () => { fails.current = 0; },
  };
}

/** Mobile-number sign-in used by the portal login and the emailed review link. */
export function MobileForm({ db, customerId, onDone, cta = "Continue", initial = "" }: { db: DB; customerId?: string; onDone: (userId: string) => void; cta?: string; initial?: string }) {
  const [m, setM] = useState(initial); const [err, setErr] = useState(""); const at = useAttempts();
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    if (at.locked()) return setErr("Too many tries. Please wait a minute and try again.");
    const u = findContact(db, m, customerId);
    if (!u) { at.miss(); return setErr("We could not find that number. Check it, or ask your sales contact to add you."); }
    at.hit(); signIn(u.id, "Signed in with mobile number (not OTP-verified)"); onDone(u.id);
  };
  return (
    <form onSubmit={go} className="grid gap-3" noValidate>
      <label htmlFor="mobile" className="text-[13px] font-semibold">Mobile number</label>
      <div className="flex gap-2">
        <span className="grid h-12 place-items-center rounded-lg bg-sheet px-3.5 text-sm font-semibold ring-1 ring-line">+91</span>
        <Input id="mobile" inputMode="tel" autoComplete="tel-national" autoFocus placeholder="98765 43210" className="h-12 text-base" value={m} onChange={(e) => { setM(e.target.value); setErr(""); }} aria-describedby="mobile-err" />
      </div>
      <p id="mobile-err" className="min-h-4 text-[13px] font-medium text-magenta" role="alert">{err}</p>
      <Btn v="primary" size="lg" type="submit">{cta}</Btn>
    </form>
  );
}

export function Login() {
  const s = useSession(); const [prefill, setPrefill] = useState(""); const [tab, setTab] = useState<"customer" | "team">("customer");
  if (!s) return null;
  const { db } = s; const cust = tab === "customer";
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <section className="light-table relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col">
        <Logo dark />
        <div className="my-auto max-w-[560px]">
          <div className="mb-8 overflow-hidden rounded-xl bg-white shadow-2xl ring-1 ring-white/10"><ProofArt r={DEMO} marks slug="ORD-DEMO  Greenleaf Crunch Granola  v2  3989127892…" className="block w-full" /></div>
          <h1 className="text-[34px] leading-[1.1] font-extrabold tracking-tight">Approve once. Know exactly what was approved.</h1>
          <p className="mt-3 max-w-[48ch] text-[16px] text-ink-mute">Each proof is locked to a fingerprint. What you approve is what the factory releases, and every step is on the record.</p>
        </div>
      </section>
      <section className="grid content-center bg-plate px-5 py-10 sm:px-12">
        <div className="mx-auto w-full max-w-[520px]">
          <div className="mb-8 lg:hidden"><Logo /></div>
          <div className="mb-6"><Segmented label="Who is signing in" value={tab} onChange={setTab} options={[{ id: "customer", label: "Customer" }, { id: "team", label: "Lumen Press team" }]} /></div>
          {cust ? (
            <>
              <h2 className="text-[28px] leading-tight font-extrabold tracking-tight">Sign in to approve and track artwork</h2>
              <p className="mt-2 mb-6 text-[15px] text-mute">Enter the mobile number registered with your company. No password or code. Each decision you make is recorded against this number. <Link href="/workflow" className="font-semibold text-cyan hover:underline">See how an order moves</Link>.</p>
              <MobileForm key={prefill} initial={prefill} db={db} onDone={() => undefined} />
              <h3 className="mt-7 mb-3 text-[15px] font-bold">Companies</h3>
              <CustomerTree db={db} onPick={setPrefill} />
            </>
          ) : (
            <>
              <h2 className="text-[28px] leading-tight font-extrabold tracking-tight">Sign in to the Lumen Press side</h2>
              <p className="mt-2 mb-6 text-[15px] text-mute">Pick the level you want to see. The owner sees everything, managers run the rules, and each team sees the work that is theirs. In production this is company sign-in with a second factor. <Link href="/workflow" className="font-semibold text-cyan hover:underline">See how an order moves</Link>.</p>
              <FactoryTree db={db} />
            </>
          )}
        </div>
      </section>
    </div>
  );
}
