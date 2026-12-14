"use client";
import { Check, Copy, Fingerprint, TriangleAlert, CircleCheck, CircleX, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { field } from "./controls";
import { copyText, cn, initials } from "@/lib/format";
import { CUSTOMER_STATUS, PARTY_LABEL, STATUS_LABEL, STATUS_TONE, type Tone } from "@/lib/select";
import { useApp } from "@/lib/store";
import type { Party, Status, User } from "@/lib/types";

// ───────── buttons ─────────
type BtnVariant = "primary" | "approve" | "danger" | "secondary" | "ghost";
const V: Record<BtnVariant, string> = {
  primary: "bg-cyan text-white hover:bg-[#096d92] shadow-[0_1px_0_rgb(0_0_0/.15)]",
  approve: "bg-green text-white hover:bg-[#0e6d4e] shadow-[0_1px_0_rgb(0_0_0/.15)]",
  danger: "bg-sheet text-magenta ring-1 ring-inset ring-magenta/40 hover:bg-magenta-soft",
  secondary: "bg-sheet text-ink ring-1 ring-inset ring-line hover:bg-plate",
  ghost: "text-mute hover:bg-ink/5 hover:text-ink",
};
export const btn = (v: BtnVariant = "secondary", size: "sm" | "md" | "lg" = "md", extra = "") =>
  cn("inline-flex items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap transition-colors disabled:opacity-45 disabled:pointer-events-none",
    size === "sm" ? "h-8 px-3 text-[13px] [@media(pointer:coarse)]:h-10" : size === "lg" ? "h-12 px-6 text-[15px]" : "h-10 px-4 text-sm [@media(pointer:coarse)]:h-11", V[v], extra);
export function Btn({ v, size, className, ...p }: ComponentProps<"button"> & { v?: BtnVariant; size?: "sm" | "md" | "lg" }) {
  return <button type="button" {...p} className={btn(v, size, className)} />;
}
export function LinkBtn({ v, size, className, ...p }: ComponentProps<typeof Link> & { v?: BtnVariant; size?: "sm" | "md" | "lg" }) {
  return <Link {...p} className={btn(v, size, className)} />;
}

// ───────── chips ─────────
const T: Record<Tone, string> = {
  cyan: "bg-cyan-soft text-[#065f80]", yellow: "bg-yellow-soft text-yellow-ink", magenta: "bg-magenta-soft text-[#9c1558]",
  green: "bg-green-soft text-[#0b6045]", violet: "bg-violet-soft text-[#4536a8]", ink: "bg-ink/8 text-ink-3",
};
const DOT: Record<Tone, string> = { cyan: "bg-cyan", yellow: "bg-yellow", magenta: "bg-magenta", green: "bg-green", violet: "bg-violet", ink: "bg-mute" };
export function Chip({ tone = "ink", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold leading-none whitespace-nowrap", T[tone], className)}>
      <i className={cn("size-1.5 rounded-full", DOT[tone])} />{children}
    </span>
  );
}
export function StatusChip({ s }: { s: Status }) {
  const cust = useApp()?.user.role === "CUSTOMER";
  return cust ? <Chip tone={CUSTOMER_STATUS[s][1]}>{CUSTOMER_STATUS[s][0]}</Chip> : <Chip tone={STATUS_TONE[s]}>{STATUS_LABEL[s]}</Chip>;
}
export const PARTY_TONE: Record<Party, Tone> = { CUSTOMER: "yellow", SALES: "cyan", PREPRESS: "cyan", QA: "violet", PRODUCTION: "violet", NONE: "ink" };
export function PartyChip({ p }: { p: Party }) {
  const cust = useApp()?.user.role === "CUSTOMER";
  return <Chip tone={PARTY_TONE[p]}>{cust && p !== "CUSTOMER" && p !== "NONE" ? "The factory" : cust && p === "CUSTOMER" ? "You" : PARTY_LABEL[p]}</Chip>;
}

export function Avatar({ u, size = 28 }: { u: Pick<User, "name" | "hue">; size?: number }) {
  return (
    <span className="inline-grid shrink-0 place-items-center rounded-full font-bold" title={u.name}
      style={{ width: size, height: size, fontSize: size * 0.38, background: `hsl(${u.hue} 70% 90%)`, color: `hsl(${u.hue} 55% 26%)` }}>
      {initials(u.name)}
    </span>
  );
}

// ───────── layout atoms ─────────
export const Panel = ({ className, ...p }: ComponentProps<"section">) => <section {...p} className={cn("rounded-xl bg-sheet ring-1 ring-line", className)} />;
export function PageHead({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[28px] leading-tight font-extrabold tracking-tight max-sm:text-2xl">{title}</h1>
        {sub && <p className="mt-1 max-w-[62ch] text-[15px] text-mute">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2"><h2 className="text-[17px] font-bold tracking-tight">{children}</h2>{aside}</div>;
}
export function Empty({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="grid place-items-center gap-2 px-6 py-14 text-center">
      <div className="mb-1 flex gap-1">{["bg-cyan", "bg-magenta", "bg-yellow", "bg-ink"].map((c) => <i key={c} className={cn("size-3", c)} />)}</div>
      <p className="font-bold">{title}</p>
      {body && <p className="max-w-[44ch] text-sm text-mute">{body}</p>}
      {action}
    </div>
  );
}
export function Notice({ tone = "yellow", title, children, icon }: { tone?: Tone; title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className={cn("flex gap-3 rounded-xl p-4 text-sm", T[tone])} role="note">
      <span className="mt-0.5 shrink-0">{icon ?? <TriangleAlert size={18} />}</span>
      <div><p className="font-bold">{title}</p>{children && <div className="mt-0.5 opacity-90">{children}</div>}</div>
    </div>
  );
}

// ───────── form fields ─────────
export { Select, Dropdown, MultiSelect, DatePicker, Checkbox, Switch, RadioCards, Stepper, isoDate } from "./controls";
export type { Create } from "./controls";
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold">{label}</label>
      {children(id)}
      {error ? <p className="text-[13px] font-medium text-magenta" role="alert">{error}</p> : hint && <p className="text-[13px] text-mute">{hint}</p>}
    </div>
  );
}
export const Input = ({ className, ...p }: ComponentProps<"input">) => <input {...p} className={cn(field, "h-10", className)} />;
export const Textarea = ({ className, ...p }: ComponentProps<"textarea">) => <textarea {...p} className={cn(field, "min-h-24 py-2.5", className)} />;

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { id: T; label: ReactNode; count?: number }[]; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-xl bg-ink/6 p-1">
      {options.map((o) => (
        <button key={o.id} role="tab" aria-selected={value === o.id} onClick={() => onChange(o.id)}
          className={cn("flex h-8 items-center gap-2 rounded-lg px-3 text-[13px] font-semibold transition-colors [@media(pointer:coarse)]:h-10", value === o.id ? "bg-sheet text-ink shadow-sm" : "text-mute hover:text-ink")}>
          {o.label}{o.count != null && <span className={cn("rounded-full px-1.5 text-[11px] leading-5", value === o.id ? "bg-ink text-white" : "bg-ink/10")}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

// ───────── modal (native <dialog>: focus trap, Esc, backdrop for free) ─────────
export function Modal({ open, onClose, title, sub, children, wide }: { open: boolean; onClose: () => void; title: string; sub?: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onMouseDown={(e) => e.target === ref.current && onClose()}
      className={cn("m-auto w-[calc(100%-2rem)] rounded-2xl bg-sheet p-0 text-ink shadow-2xl open:animate-pop max-sm:mb-0 max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none", wide ? "max-w-2xl" : "max-w-lg")}>
      {open && (
        <div className="max-h-[88dvh] overflow-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6 max-sm:max-h-[92dvh]">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div><h2 className="text-xl font-extrabold tracking-tight">{title}</h2>{sub && <p className="mt-1 text-sm text-mute">{sub}</p>}</div>
            <button aria-label="Close" onClick={onClose} className="-mr-2 -mt-1 grid size-9 shrink-0 place-items-center rounded-lg text-mute hover:bg-plate [@media(pointer:coarse)]:size-11"><X size={18} /></button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

// ───────── hash display ─────────
export function Hash({ value, label = "SHA-256", full, className }: { value: string; label?: string; full?: boolean; className?: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => { if (await copyText(value)) { setDone(true); setTimeout(() => setDone(false), 1400); } else toast("Copy was blocked by the browser. Select the text and copy it instead.", "err"); };
  return (
    <div className={cn("flex items-start gap-2 rounded-lg bg-plate px-2.5 py-2", className)}>
      <Fingerprint size={15} className="mt-0.5 shrink-0 text-mute" />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold text-mute">{label}</p>
        <p className={cn("font-mono text-[12px] leading-[1.45] text-ink-3", full ? "break-all" : "truncate")} title={value}>{full ? value : `${value.slice(0, 10)}…${value.slice(-8)}`}</p>
      </div>
      <button onClick={copy} aria-label={done ? `${label} copied` : `Copy ${label}`} className="grid size-7 shrink-0 place-items-center rounded-md text-mute hover:bg-ink/8 hover:text-ink [@media(pointer:coarse)]:size-10">{done ? <Check size={14} className="text-green" /> : <Copy size={14} />}</button>
    </div>
  );
}

// ───────── toast ─────────
interface T1 { id: number; msg: string; kind: "ok" | "err" }
const NO_TOASTS: T1[] = [];
let toasts: T1[] = []; const tsubs = new Set<() => void>(); let tid = 0;
export function toast(msg: string, kind: "ok" | "err" = "ok") {
  const t = { id: ++tid, msg, kind }; toasts = [...toasts, t]; tsubs.forEach((f) => f());
  setTimeout(() => { toasts = toasts.filter((x) => x.id !== t.id); tsubs.forEach((f) => f()); }, kind === "err" ? 7000 : 3800);
}
export function Toaster() {
  const list = useSyncExternalStore((cb) => { tsubs.add(cb); return () => tsubs.delete(cb); }, () => toasts, () => NO_TOASTS);
  return (
    <div className="pointer-events-none fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[100] grid w-[min(420px,calc(100%-2rem))] gap-2" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={cn("pointer-events-auto flex animate-rise items-start gap-3 rounded-xl p-4 text-sm font-medium text-white shadow-xl", t.kind === "ok" ? "bg-ink" : "bg-[#8d1650]")}>
          {t.kind === "ok" ? <CircleCheck size={18} className="mt-px shrink-0 text-[#5fe3b0]" /> : <CircleX size={18} className="mt-px shrink-0" />}
          <span>{t.msg}</span>
        </div>
      ))}
    </div>
  );
}
/** Surfaces an engine result. Blocked (rule refusals) are shown as errors but are also written to the audit trail. */
export function report(res: { ok: boolean; error?: string }, okMsg: string) {
  toast(res.ok ? okMsg : res.error ?? "Something went wrong.", res.ok ? "ok" : "err");
  return res.ok;
}
