"use client";
import { Clock, Link2Off, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { use, useEffect } from "react";
import { Logo } from "@/components/Shell";
import { MobileForm } from "@/components/Login";
import { LinkBtn, Notice } from "@/components/ui";
import { useSession } from "@/lib/store";

/** Emailed review link: opaque token bound to one proof version. Mobile number is the only check (no OTP, by design). */
export default function Review({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const s = useSession(); const router = useRouter();
  const hit = s?.db.requests.flatMap((r) => r.versions.map((v) => ({ r, v }))).find((x) => x.v.link?.token === token);
  const user = s?.user;
  const expired = !!hit && new Date(hit.v.link!.expiresAt).getTime() < Date.now();
  const latest = hit && [...hit.r.versions].reverse().find((v) => !v.supersededBy);
  const ok = !!hit && !expired && !hit.v.supersededBy;
  const allowed = ok && !!user && (user.role !== "CUSTOMER" || (user.customerId === hit.r.customerId && user.active !== false));
  const target = hit ? `/orders/${hit.r.id}/proof/${hit.v.id}` : "/";
  useEffect(() => { if (allowed) router.replace(target); }, [allowed, router, target]);
  if (!s) return null;
  const company = hit && s.db.customers.find((c) => c.id === hit.r.customerId)?.name;

  return (
    <div className="grid min-h-dvh place-items-center bg-plate px-4 py-10">
      <div className="w-full max-w-[460px]">
        <div className="mb-8 flex justify-center"><Logo /></div>
        <div className="rounded-2xl bg-sheet p-6 shadow-xl ring-1 ring-line sm:p-8">
          {!hit ? (
            <Notice tone="magenta" title="This link is not valid" icon={<Link2Off size={18} />}>It may have been copied incorrectly. Ask your sales contact to send it again.</Notice>
          ) : expired ? (
            <Notice tone="yellow" title="This link has expired" icon={<Clock size={18} />}>Review links last 14 days. Ask your sales contact to send a new one.</Notice>
          ) : hit.v.supersededBy ? (
            <div className="grid gap-4">
              <Notice tone="magenta" title={`This proof was replaced by v${latest?.n}`} icon={<Lock size={18} />}>It can no longer be approved. Use the latest proof instead.</Notice>
              {latest?.link ? <LinkBtn href={`/review/${latest.link.token}`} v="primary" size="lg">Open the latest proof</LinkBtn> : <p className="text-sm text-mute">The newer proof is still being checked. You will get a new link when it is ready.</p>}
            </div>
          ) : allowed ? (
            <p className="text-center text-sm text-mute">Opening your proof…</p>
          ) : (
            <>
              <h1 className="text-2xl font-extrabold tracking-tight">A proof is waiting for {company}</h1>
              <p className="mt-2 mb-6 text-[15px] text-mute">Enter the mobile number registered with {company} to open it. No code is needed.</p>
              <MobileForm db={s.db} customerId={hit.r.customerId} cta="Open the proof" onDone={() => router.replace(target)} />
            </>
          )}
        </div>
        <p className="mt-5 text-center text-xs text-mute">Each decision is recorded with the proof version, its fingerprint and your registered number.</p>
      </div>
    </div>
  );
}
