"use client";
// "Add version": every change is a new version. A one-click sample for demos, or the real file form for prepress.
import { FilePlus2, Info } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { canAddVersion, nextSummary, sampleNextVersion } from "@/lib/demo";
import { can } from "@/lib/perm";
import { useApp } from "@/lib/store";
import type { Request } from "@/lib/types";
import { Btn, Modal, Notice, report } from "./ui";
import { ProofModal } from "./RequestActions";

export function NewVersion({ r, className }: { r: Request; className?: string }) {
  const app = useApp(); const router = useRouter(); const [open, setOpen] = useState(false); const [own, setOwn] = useState(false);
  if (!app || app.user.role === "CUSTOMER" || !canAddVersion(r)) return null;
  const n = r.versions.length + 1; const withCustomer = r.status === "CUSTOMER_APPROVAL_PENDING";
  const realOk = can(app.user, "proof:register") && ["PREPRESS_IN_PROGRESS", "INTERNAL_QA_REVIEW", "CUSTOMER_APPROVAL_PENDING"].includes(r.status); // the file form needs prepress to be working
  const sample = () => { const res = sampleNextVersion(r.id); if (!report(res, `v${n} added and sent to QA.`) || !res.ok) return; setOpen(false); router.push(res.goto); };
  return (
    <>
      <div className={className}><Btn size="sm" onClick={() => setOpen(true)}><FilePlus2 size={15} />Add version v{n}</Btn></div>
      <Modal open={open} onClose={() => setOpen(false)} title={`Add version v${n}`} sub={r.title}>
        <div className="grid gap-4">
          <Notice tone="cyan" title="A change is always a new version" icon={<Info size={18} />}>v{n - 1} is kept as it was and marked superseded. {withCustomer ? "The customer is deciding on it right now, so their link stops working and they are asked again on v" + n + ". " : "Its old approval links stop working. "}The new version goes to QA first.</Notice>
          <div className="rounded-xl bg-plate p-4">
            <p className="text-[13px] font-bold">Demo option</p>
            <p className="mt-1 text-sm text-mute">Adds v{n} now with a sample file. Summary: “{nextSummary(r)}”.</p>
            <Btn v="primary" className="mt-3" onClick={sample}>Add a sample v{n}</Btn>
          </div>
          {realOk && <div className="rounded-xl bg-plate p-4"><p className="text-[13px] font-bold">Use your own file</p><p className="mt-1 text-sm text-mute">Choose the corrected proof and say what changed.</p><Btn className="mt-3" onClick={() => { setOpen(false); setOwn(true); }}>Register a file</Btn></div>}
        </div>
      </Modal>
      <ProofModal r={r} open={own} onClose={() => setOwn(false)} />
    </>
  );
}
