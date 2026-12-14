"use client";
import { Check, CircleCheck, Lock } from "lucide-react";
import { liveVersion } from "@/lib/engine";
import type { StepState } from "@/lib/chain";
import { cn, dueIn, fmtDate } from "@/lib/format";
import { nextAction, PARTY_LABEL, STAGES, stageOf, versionsFor } from "@/lib/select";
import type { Request, Version } from "@/lib/types";

import { ProofArt } from "./ProofArt";
import { Chip, PARTY_TONE } from "./ui";
import { slaOf } from "@/lib/sla";
import { useApp } from "@/lib/store";

export function Thumb({ r, version, className }: { r: Request; version?: Version; className?: string }) {
  const app = useApp();
  const v = version ?? (app?.user.role === "CUSTOMER" ? versionsFor(app.user, r).at(-1) : liveVersion(r));
  return (
    <div className={cn("relative aspect-[776/470] overflow-hidden rounded-lg bg-white ring-1 ring-line", className)}>
      <ProofArt r={r} omit={v?.omit} marks={false} className={cn("h-full w-full", !v && "opacity-35 grayscale")} />
      {!v && <span className="absolute inset-0 grid place-items-center"><span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold whitespace-nowrap text-mute ring-1 ring-line">No proof yet</span></span>}
    </div>
  );
}

export function DueTag({ iso, done }: { iso: string; done?: boolean }) {
  if (done) return <span className="text-sm text-mute">Delivered</span>;
  const d = dueIn(iso);
  return <span className={cn("text-sm font-semibold", d.tone === "late" ? "text-magenta" : d.tone === "soon" ? "text-yellow-ink" : "text-mute")}>{d.text}</span>;
}

const RING = { cyan: "ring-cyan", yellow: "ring-yellow", violet: "ring-violet", magenta: "ring-magenta", green: "ring-green", ink: "ring-mute" } as const;

/** Where this order is on the journey from order to dispatch, and who has the next move. Same six stages as the side menu. */
export function PressLine({ r }: { r: Request }) {
  const you = useApp()?.user.role === "CUSTOMER";
  const eff = r.status === "ON_HOLD" && r.holdFrom ? r.holdFrom : r.status;
  const released = r.status === "PRODUCTION_RELEASED"; const delivered = released && r.fulfil === "DELIVERED";
  const cur = released ? STAGES.length - 1 : stageOf(eff);
  const na = nextAction(r); const dead = r.status === "CANCELLED" || r.status === "ON_HOLD";
  const ring = dead ? "ring-mute" : you ? (na.party === "CUSTOMER" ? "ring-yellow" : "ring-cyan") : RING[PARTY_TONE[na.party] === "ink" ? "cyan" : PARTY_TONE[na.party]];
  const sub = (i: number) => dead ? (r.status === "ON_HOLD" ? "On hold" : "Cancelled") : released && i === cur ? FUL[r.fulfil ?? "IN_PRODUCTION"][0] : you ? (na.party === "CUSTOMER" ? "Waiting for you" : "We are on it") : `with ${PARTY_LABEL[na.party].toLowerCase()}`;
  return (
    <ol className="grid grid-cols-6" aria-label="Progress from order to dispatch">
      {STAGES.map((s, i) => {
        const done = i < cur || (delivered && i === cur); const here = i === cur && !delivered;
        return (
          <li key={s.id} className="relative flex flex-col items-center text-center" aria-current={here ? "step" : undefined}>
            {i < STAGES.length - 1 && <span className={cn("absolute top-[13px] left-1/2 h-[3px] w-full", i < cur || delivered ? "bg-green" : "bg-line")} />}
            <span className={cn("relative z-10 grid size-7 place-items-center rounded-full text-[11px] font-bold", done ? "bg-green text-white" : here ? cn("bg-sheet ring-[5px]", ring) : "bg-sheet text-mute ring-2 ring-line")}>
              {done ? <Check size={15} strokeWidth={3} /> : s.n}
            </span>
            <span className={cn("mt-2 px-0.5 text-[13px] leading-tight font-semibold", here ? "text-ink" : done ? "text-ink-3" : "text-mute")}>{you ? s.you : s.label}</span>
            {here && <span className="mt-0.5 text-xs font-medium text-mute">{sub(i)}</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** Status of one proof version. A superseded version always reads as superseded, whatever its earlier outcome. */
export function VersionChip({ v }: { v: Version }) {
  const cust = useApp()?.user.role === "CUSTOMER";
  if (cust && !v.supersededBy && v.status === "AWAITING_CUSTOMER") return <Chip tone="yellow">Awaiting your decision</Chip>;
  if (v.supersededBy) return <Chip tone="ink"><Lock size={11} />Superseded</Chip>;
  const map = { QA_PENDING: ["violet", "In QA"], QA_FAILED: ["magenta", "Failed QA"], AWAITING_CUSTOMER: ["yellow", "Awaiting customer"], APPROVED: ["green", "Approved"], REJECTED: ["magenta", "Rejected"], CHANGES_REQUESTED: ["magenta", "Changes requested"] } as const;
  const [t, l] = map[v.status];
  return <Chip tone={t}>{l}</Chip>;
}

/** Working-hours SLA for the current step. Internal view only. */
export function SlaTag({ r }: { r: Request }) {
  const app = useApp();
  if (!app || app.user.role === "CUSTOMER") return null;
  const st = slaOf(r, app.db.sla);
  if (!st) return null;
  const left = st.target - st.used;
  return st.state === "breached" ? <Chip tone="magenta">SLA over by {Math.max(0.1, -left).toFixed(0)} h</Chip>
    : <Chip tone={st.state === "soon" ? "yellow" : "ink"}>SLA {Math.ceil(left)} h left</Chip>;
}

/** Who has approved, whose turn it is, who is waiting. Used on the proof page and order detail. */
export function ChainProgress({ steps, sequential, meId, className }: { steps: StepState[]; sequential: boolean; meId?: string; className?: string }) {
  const done = steps.filter((s) => s.state === "done").length;
  return (
    <div className={cn("rounded-lg bg-plate p-3 text-sm", className)}>
      <p className="font-bold">{done} of {steps.length} approvals · {sequential ? "one after another" : "all at once"}</p>
      <ol className="mt-2 grid gap-1.5" aria-label="Approval chain">
        {steps.map((s, i) => (
          <li key={s.userId} className="flex items-center gap-2">
            {s.state === "done" ? <CircleCheck size={16} className="shrink-0 text-green" /> : <i className={cn("ml-px size-3.5 shrink-0 rounded-full", s.state === "turn" ? "bg-yellow-soft ring-2 ring-yellow" : "ring-1 ring-ink-mute")} />}
            <span className="min-w-0 flex-1"><b>{s.label}</b> <span className="text-mute">{s.name}{meId === s.userId && " (you)"}</span></span>
            <span className="shrink-0 text-xs text-mute">{s.state === "done" ? `Approved ${fmtDate(s.at!)}` : s.state === "turn" ? (sequential ? "Their turn" : "Waiting") : `After ${steps[i - 1]?.label}`}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

const FUL: Record<string, [string, "cyan" | "yellow" | "green"]> = { IN_PRODUCTION: ["In production", "cyan"], DISPATCHED: ["Dispatched", "yellow"], DELIVERED: ["Delivered", "green"] };
export function FulfilChip({ r }: { r: Request }) {
  const f = r.status === "PRODUCTION_RELEASED" ? r.fulfil : undefined; return f ? <Chip tone={FUL[f][1]}>{FUL[f][0]}</Chip> : null;
}
export const FULFIL_OPTIONS = [{ value: "IN_PRODUCTION", label: "In production" }, { value: "DISPATCHED", label: "Dispatched" }, { value: "DELIVERED", label: "Delivered" }];
