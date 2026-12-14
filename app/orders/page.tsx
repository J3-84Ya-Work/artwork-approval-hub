"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo } from "react";
import { DueTag, FulfilChip, SlaTag, Thumb } from "@/components/bits";
import { Chip, Dropdown, Empty, LinkBtn, PageHead, Panel, PartyChip, Segmented, StatusChip } from "@/components/ui";
import { ago } from "@/lib/format";
import { can } from "@/lib/perm";
import { needsMyAction, nextFor, STAGES, versionsFor, visibleRequests } from "@/lib/select";
import { useApp } from "@/lib/store";

type Tab = "mine" | "all" | "customer" | "done";
type Sort = "newest" | "due" | "updated";
const SORTS: { value: Sort; label: string }[] = [{ value: "newest", label: "Newest first" }, { value: "due", label: "Due date" }, { value: "updated", label: "Recently updated" }];

function List() {
  const app = useApp();
  const sp = useSearchParams();
  const router = useRouter();
  const q = (sp.get("q") ?? "").trim().toLowerCase();
  const stage = sp.get("stage");
  const sort: Sort = SORTS.some((x) => x.value === sp.get("sort")) ? (sp.get("sort") as Sort) : "newest"; // the order someone just placed is the first thing they look for
  const tab = (sp.get("tab") as Tab) ?? "all"; // lands on everything; "Needs my action" is one click away
  const set = (k: string, v: string | null) => { const n = new URLSearchParams(sp.toString()); v ? n.set(k, v) : n.delete(k); router.replace(`/orders?${n}`); };

  const data = useMemo(() => {
    if (!app) return null;
    const { db, user } = app;
    const all = visibleRequests(db, user);
    const base = all.filter((r) => {
      if (stage && !STAGES.find((s) => s.id === stage)?.statuses.includes(r.status)) return false;
      if (!q) return true;
      return [r.id, r.title, r.itemCode, r.customerRef, r.brand, r.poRef].some((x) => x?.toLowerCase().includes(q));
    });
    const by: Record<Tab, typeof base> = {
      mine: base.filter((r) => needsMyAction(r, user, db.customers, db.users)),
      customer: base.filter((r) => r.status === "CUSTOMER_APPROVAL_PENDING"),
      done: base.filter((r) => r.status === "PRODUCTION_RELEASED"),
      all: base,
    };
    return { by, db, user };
  }, [app, q, stage]);
  if (!data) return null;
  const { by, db, user } = data;
  const rows = [...by[tab]].sort((a, b) => (sort === "due" ? a.due.localeCompare(b.due) : sort === "updated" ? b.updatedAt.localeCompare(a.updatedAt) : b.createdAt.localeCompare(a.createdAt)) || b.id.localeCompare(a.id));

  return (
    <>
      <PageHead title="Orders" sub={user.role === "CUSTOMER" ? "Every artwork you have sent us, and exactly who has the next move." : "Every artwork in the plant. The right-hand column always names who must act next."}
        actions={can(user, "request:create") ? <LinkBtn href="/orders/new" v="primary">New artwork order</LinkBtn> : undefined} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented<Tab> label="Filter orders" value={tab} onChange={(v) => set("tab", v)} options={[
          { id: "mine", label: user.role === "CUSTOMER" ? "Needs my decision" : "Needs my action", count: by.mine.length },
          { id: "customer", label: user.role === "CUSTOMER" ? "Waiting on me" : "With customer", count: by.customer.length },
          { id: "done", label: user.role === "CUSTOMER" ? "In production and past orders" : "Released", count: by.done.length },
          { id: "all", label: "All", count: by.all.length },
        ]} />
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Dropdown aria-label="Sort orders" className="h-9 w-44" searchable={false} value={sort} onChange={(v) => set("sort", v === "newest" ? null : v)} options={SORTS.map((x) => ({ value: x.value, label: x.label }))} />
          {stage && <Chip tone="cyan">Stage: {(() => { const g = STAGES.find((s) => s.id === stage); return g ? (user.role === "CUSTOMER" ? g.you : g.label) : stage; })()}<button className="ml-1 font-bold" aria-label="Clear stage filter" onClick={() => set("stage", null)}>×</button></Chip>}
          {q && <Chip tone="cyan">Search: {q}<button className="ml-1 font-bold" aria-label="Clear search" onClick={() => set("q", null)}>×</button></Chip>}
        </div>
      </div>

      <Panel className="overflow-hidden">
        {rows.length === 0 ? (
          <Empty title={tab === "mine" ? "You are all caught up" : "No orders match"} body={tab === "mine" ? "Nothing needs your action. Check the All tab to see everything in flight." : "Try a different filter or clear the search."} />
        ) : (
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="border-b border-line bg-plate/60 text-[13px] text-mute">
                <tr>{["Artwork", "Status", "Version", "Next move", user.role === "CUSTOMER" ? "Due" : "Due and SLA", "Updated"].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line-2">
                {rows.map((r) => {
                  const na = nextFor(user, r); const cust = db.customers.find((c) => c.id === r.customerId);
                  const v = versionsFor(user, r).at(-1);
                  return (
                    <tr key={r.id} className="group relative hover:bg-plate/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Thumb r={r} className="w-20 shrink-0" />
                          <div className="min-w-0">
                            <Link href={`/orders/${r.id}`} className="font-bold after:absolute after:inset-0 hover:underline">{r.title}</Link>
                            <p className="mt-0.5 text-xs text-mute"><span className="font-mono">{r.id}</span>{r.itemCode && <> · <span className="font-mono">{r.itemCode}</span></>}{user.role !== "CUSTOMER" && <> · {cust?.name}</>}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3"><div className="flex flex-wrap gap-1.5"><StatusChip s={r.status} /><FulfilChip r={r} /></div></td>
                      <td className="px-4 py-3 font-semibold">{v ? `v${v.n}` : <span className="font-normal text-mute">None yet</span>}{(() => { const n = versionsFor(user, r).filter((x) => x.status === "CHANGES_REQUESTED" || x.status === "REJECTED").length; return n ? <span className="block text-xs font-medium text-magenta">{n} rework{n > 1 ? "s" : ""}</span> : null; })()}</td>
                      <td className="max-w-[260px] px-4 py-3"><PartyChip p={na.party} /><p className="mt-1 text-xs text-mute">{na.label}</p></td>
                      <td className="px-4 py-3"><DueTag iso={r.due} done={r.status === "PRODUCTION_RELEASED"} /><span className="mt-1 block"><SlaTag r={r} /></span></td>
                      <td className="px-4 py-3 text-mute">{ago(r.updatedAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
export default function Page() { return <Suspense><List /></Suspense>; }
