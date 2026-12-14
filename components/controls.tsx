"use client";
// Custom form controls. No native <select>, date input or checkbox is shown to the user anywhere in the app.
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Minus, Plus, Search } from "lucide-react";
import { Children, Fragment, isValidElement, useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from "react";
import { cn } from "@/lib/format";

export const field = "w-full min-w-0 rounded-lg bg-sheet px-3 text-sm max-sm:text-base ring-1 ring-inset ring-line placeholder:text-mute/70 hover:ring-ink-mute focus:ring-2 focus:ring-cyan focus:outline-none";

// ───────── popover plumbing: fixed position (never clipped by a scrolling modal), flips up near the bottom ─────────
interface Pos { left: number; width: number; top?: number; bottom?: number; maxH: number }
function place(el: HTMLElement, minW: number, need: number): Pos {
  const r = el.getBoundingClientRect(); const below = innerHeight - r.bottom, above = r.top;
  const up = below < need && above > below; const width = Math.min(Math.max(r.width, minW), innerWidth - 16);
  return { left: Math.min(Math.max(8, r.left), innerWidth - width - 8), width, ...(up ? { bottom: innerHeight - r.top + 4 } : { top: r.bottom + 4 }), maxH: Math.min(need + 60, (up ? above : below) - 12) };
}
function usePopover(minW = 0, need = 280) {
  const [pos, setPos] = useState<Pos | null>(null);
  const trigger = useRef<HTMLButtonElement>(null); const panel = useRef<HTMLDivElement>(null); const top0 = useRef(0);
  const close = (refocus = true) => { setPos(null); if (refocus) trigger.current?.focus(); };
  const toggle = () => setPos((p) => { if (p || !trigger.current) return null; top0.current = trigger.current.getBoundingClientRect().top; return place(trigger.current, minW, need); });
  useEffect(() => {
    if (!pos) return;
    const out = (e: Event) => { const t = e.target as Node; if (!panel.current?.contains(t) && !trigger.current?.contains(t)) setPos(null); };
    // close only when the page really moved the trigger away from the panel (a focus or scroll-into-view nudge does not count)
    const scroll = (e: Event) => { if (!panel.current?.contains(e.target as Node) && Math.abs((trigger.current?.getBoundingClientRect().top ?? 0) - top0.current) > 1) setPos(null); };
    const shut = () => setPos(null);
    document.addEventListener("mousedown", out); addEventListener("resize", shut); addEventListener("scroll", scroll, true);
    return () => { document.removeEventListener("mousedown", out); removeEventListener("resize", shut); removeEventListener("scroll", scroll, true); };
  }, [pos]);
  return { pos, open: !!pos, trigger, panel, close, toggle };
}
const panelCls = "fixed z-[200] overflow-hidden rounded-xl bg-sheet shadow-[0_12px_40px_rgb(18_21_28/.22)] ring-1 ring-line animate-pop";
const triggerCls = (open: boolean, extra?: string) => cn(field, "flex h-10 items-center justify-between gap-2 text-left", open && "ring-2 ring-cyan", extra);

// ───────── dropdown (single choice; search box appears on long lists) ─────────
/** Lets a dropdown offer "Add a new …" when what you need is not in the list. needsText: only offered once something is typed (open lists like Material). */
export interface Create { label: string; onCreate: (typed: string) => void; needsText?: boolean }
export interface Opt { value: string; label: ReactNode; text?: string; hint?: ReactNode; icon?: ReactNode; disabled?: boolean }
const textOf = (o: Opt) => (o.text ?? (typeof o.label === "string" ? o.label : "")).toLowerCase();

export function Dropdown({ id, value, onChange, options, placeholder = "Select", searchable, disabled, className, create, ...aria }: {
  id?: string; value: string; onChange: (v: string) => void; options: Opt[]; placeholder?: string; searchable?: boolean; disabled?: boolean; className?: string; create?: Create; "aria-label"?: string;
}) {
  const uid = useId(); const { pos, open, trigger, panel, close, toggle } = usePopover(190);
  const [q, setQ] = useState(""); const [act, setAct] = useState(0); const type = useRef({ s: "", t: 0 });
  const search = create?.needsText ? true : searchable ?? (options.length > 8 || (!!create && options.length > 4));
  const list = q ? options.filter((o) => textOf(o).includes(q.toLowerCase())) : options;
  const typed = q.trim(); const canCreate = !!create && (!create.needsText || (!!typed && !options.some((o) => textOf(o) === typed.toLowerCase())));
  const rows = list.length + (canCreate ? 1 : 0); // the "Add a new …" row counts as the last row for the keyboard
  const doCreate = () => { if (!create) return; close(!!create.needsText); create.onCreate(typed); };
  const cur = options.find((o) => o.value === value);
  const start = () => { toggle(); setQ(""); setAct(Math.max(0, options.findIndex((o) => o.value === value && !o.disabled))); };
  const pick = (o?: Opt) => { if (!o || o.disabled) return; onChange(o.value); close(); };
  const move = (d: number) => { let i = act; for (let n = 0; n < rows; n++) { i = (i + d + rows) % rows; if (i >= list.length || !list[i].disabled) break; } setAct(i); };
  useEffect(() => { if (open) (search ? panel.current?.querySelector("input") : panel.current)?.focus(); }, [open, search, panel]);
  useEffect(() => { document.getElementById(`${uid}-${act}`)?.scrollIntoView({ block: "nearest" }); }, [act, uid, open]);
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); move(1); } else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
    else if (e.key === "Home") { e.preventDefault(); setAct(0); } else if (e.key === "End") { e.preventDefault(); setAct(Math.max(0, rows - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); if (act < list.length) pick(list[act]); else if (canCreate) doCreate(); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === "Tab") close(false);
    else if (!search && e.key.length === 1) { // type-ahead
      const t = type.current; const now = Date.now(); t.s = now - t.t > 600 ? e.key.toLowerCase() : t.s + e.key.toLowerCase(); t.t = now;
      const i = list.findIndex((o) => textOf(o).startsWith(t.s)); if (i >= 0) setAct(i);
    }
  };
  return (
    <>
      <button ref={trigger} id={id} type="button" disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-label={aria["aria-label"]}
        onClick={start} onKeyDown={(e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (!open) start(); } }}
        className={triggerCls(open, cn("disabled:opacity-50", className))}>
        <span className={cn("flex min-w-0 items-center gap-2 truncate", !cur && "text-mute/70")}>{cur?.icon}<span className="truncate">{cur ? cur.label : placeholder}</span></span>
        <ChevronDown size={16} className={cn("shrink-0 text-mute transition-transform", open && "rotate-180")} />
      </button>
      {pos && (
        <div ref={panel} tabIndex={-1} onKeyDown={key} style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom }} className={cn(panelCls, "outline-none")}>
          {search && (
            <div className="flex items-center gap-2 border-b border-line-2 px-3"><Search size={15} className="text-mute" />
              <input value={q} onChange={(e) => { setQ(e.target.value); setAct(0); }} placeholder="Search" aria-label="Search options" className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-mute/70" /></div>
          )}
          <ul role="listbox" aria-label={aria["aria-label"]} className="scroll-thin overflow-auto p-1" style={{ maxHeight: pos.maxH - (search ? 41 : 0) }}>
            {list.length === 0 && q && <li className="px-3 py-3 text-sm text-mute">Nothing matches “{q}”.</li>}
            {list.length === 0 && !q && !canCreate && <li className="px-3 py-3 text-sm text-mute">Nothing to choose from yet.</li>}
            {list.map((o, i) => (
              <li key={o.value} id={`${uid}-${i}`} role="option" aria-selected={o.value === value} aria-disabled={o.disabled}
                onMouseEnter={() => setAct(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(o)}
                className={cn("flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm", i === act && "bg-plate", o.disabled && "cursor-not-allowed opacity-45", o.value === value && "font-semibold")}>
                {o.icon}<span className="min-w-0 flex-1"><span className="block truncate">{o.label}</span>{o.hint && <span className="block truncate text-xs font-normal text-mute">{o.hint}</span>}</span>
                {o.value === value && <Check size={15} className="shrink-0 text-cyan" />}
              </li>
            ))}
            {canCreate && create && (
              <li id={`${uid}-${list.length}`} role="option" aria-selected={false} onMouseEnter={() => setAct(list.length)} onMouseDown={(e) => e.preventDefault()} onClick={doCreate}
                className={cn("flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold text-cyan", list.length > 0 && "mt-1 rounded-t-none border-t border-line-2", act === list.length && "bg-cyan-soft")}>
                <Plus size={15} className="shrink-0" />{typed ? <span className="min-w-0 truncate">Add “{typed}” as a new {create.label}</span> : <span>Add a new {create.label}</span>}
              </li>
            )}
          </ul>
        </div>
      )}
    </>
  );
}

// Drop-in for the old <select>: same <option> children, same onChange(e.target.value).
function optsFrom(children: ReactNode): Opt[] {
  return Children.toArray(children).flatMap((c): Opt[] => {
    if (!isValidElement(c)) return [];
    const el = c as ReactElement<{ value?: string | number; children?: ReactNode; disabled?: boolean }>;
    if (el.type === Fragment) return optsFrom(el.props.children);
    if (el.type !== "option") return [];
    const label = el.props.children; const text = Children.toArray(label).join("");
    return [{ value: String(el.props.value ?? text), label, text, disabled: el.props.disabled }];
  });
}
export function Select({ children, value, onChange, ...p }: {
  children: ReactNode; value?: string | number; onChange?: (e: { target: { value: string } }) => void; id?: string; className?: string; disabled?: boolean; placeholder?: string; searchable?: boolean; create?: Create; "aria-label"?: string;
}) {
  return <Dropdown {...p} value={String(value ?? "")} onChange={(v) => onChange?.({ target: { value: v } })} options={optsFrom(children)} />;
}

// ───────── date picker ─────────
const pad = (n: number) => String(n).padStart(2, "0");
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return isoDate(d); };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function DatePicker({ id, value, onChange, min, max, placeholder = "Pick a date", quick = true, clearable, disabled, className }: {
  id?: string; value: string; onChange: (v: string) => void; min?: string; max?: string; placeholder?: string; quick?: boolean; clearable?: boolean; disabled?: boolean; className?: string;
}) {
  const { pos, open, trigger, panel, close, toggle } = usePopover(300, 420);
  const today = isoDate(new Date());
  const [view, setView] = useState(() => (value || today).slice(0, 7)); const [fd, setFd] = useState(value || today);
  const [y, m] = view.split("-").map(Number); const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7; const days = new Date(y, m, 0).getDate();
  const off = (s: string) => (min != null && s < min) || (max != null && s > max);
  const go = (n: number) => { const d = new Date(y, m - 1 + n, 1); setView(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`); };
  const choose = (s: string) => { if (off(s)) return; onChange(s); close(); };
  const start = () => { const v = value || today; setView(v.slice(0, 7)); setFd(v); toggle(); };
  const focus = (s: string) => { setFd(s); setView(s.slice(0, 7)); setTimeout(() => panel.current?.querySelector<HTMLElement>(`[data-d="${s}"]`)?.focus()); };
  const key = (e: React.KeyboardEvent) => {
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (e.key in step) { e.preventDefault(); focus(addDays(fd, step[e.key])); }
    else if (e.key === "PageUp" || e.key === "PageDown") { e.preventDefault(); const d = parse(fd); d.setMonth(d.getMonth() + (e.key === "PageUp" ? -1 : 1)); focus(isoDate(d)); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
  };
  useEffect(() => { if (open) panel.current?.querySelector<HTMLElement>(`[data-d="${fd}"]`)?.focus(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const nextMon = (() => { const d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); return isoDate(d); })();
  const picks = [["Today", today], ["Tomorrow", addDays(today, 1)], ["In 3 days", addDays(today, 3)], ["Next Monday", nextMon]] as const;
  const label = value ? parse(value).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "";
  return (
    <>
      <button ref={trigger} id={id} type="button" disabled={disabled} aria-haspopup="dialog" aria-expanded={open} onClick={start}
        className={triggerCls(open, cn("disabled:opacity-50", className))}>
        <span className={cn("truncate", !value && "text-mute/70")}>{label || placeholder}</span><CalendarDays size={16} className="shrink-0 text-mute" />
      </button>
      {pos && (
        <div ref={panel} role="dialog" aria-label="Choose a date" onKeyDown={key} style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxH }} className={cn(panelCls, "scroll-thin overflow-y-auto p-3")}>
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label="Previous month" onClick={() => go(-1)} className="grid size-8 place-items-center rounded-lg text-mute hover:bg-plate"><ChevronLeft size={17} /></button>
            <p className="text-sm font-bold" aria-live="polite">{MONTHS[m - 1]} {y}</p>
            <button type="button" aria-label="Next month" onClick={() => go(1)} className="grid size-8 place-items-center rounded-lg text-mute hover:bg-plate"><ChevronRight size={17} /></button>
          </div>
          <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-mute">{["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => <span key={d} className="py-1">{d}</span>)}</div>
          <div className="grid grid-cols-7 gap-y-0.5" role="grid">
            {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
            {Array.from({ length: days }, (_, i) => {
              const s = `${view}-${pad(i + 1)}`; const sel = s === value;
              return (
                <button key={s} type="button" data-d={s} tabIndex={s === fd ? 0 : -1} disabled={off(s)} aria-pressed={sel} aria-label={parse(s).toDateString()} onClick={() => choose(s)}
                  className={cn("tnum mx-auto grid size-9 place-items-center rounded-lg text-sm hover:bg-plate disabled:pointer-events-none disabled:opacity-30",
                    s === today && !sel && "font-bold text-cyan ring-1 ring-inset ring-cyan/50", sel && "bg-cyan font-bold text-white hover:bg-cyan")}>{i + 1}</button>
              );
            })}
          </div>
          {(quick || clearable) && (
            <div className="mt-2 flex flex-wrap gap-1.5 border-t border-line-2 pt-2.5">
              {quick && picks.map(([l, s]) => <button key={l} type="button" disabled={off(s)} onClick={() => choose(s)} className="h-7 rounded-full bg-plate px-2.5 text-xs font-semibold hover:bg-ink/10 disabled:opacity-35">{l}</button>)}
              {clearable && value && <button type="button" onClick={() => { onChange(""); close(); }} className="h-7 rounded-full px-2.5 text-xs font-semibold text-magenta hover:bg-magenta-soft">Clear</button>}
            </div>
          )}
        </div>
      )}
    </>
  );
}

// ───────── checkbox, switch, radio cards, stepper ─────────
export function Checkbox({ checked, onChange, children, hint, disabled, className, id }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; hint?: ReactNode; disabled?: boolean; className?: string; id?: string }) {
  return (
    <label className={cn("flex items-start gap-3 text-sm", disabled ? "opacity-50" : "cursor-pointer", className)}>
      <span className="relative mt-px size-[18px] shrink-0">
        <input id={id} type="checkbox" className="peer absolute inset-0 m-0 size-full cursor-pointer opacity-0 disabled:cursor-default" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span aria-hidden className="pointer-events-none grid size-full place-items-center rounded-[5px] bg-sheet ring-1 ring-inset ring-ink-mute transition-colors peer-checked:bg-cyan peer-checked:ring-cyan peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-cyan [&>svg]:opacity-0 peer-checked:[&>svg]:opacity-100">
          <Check size={13} strokeWidth={3.5} className="text-white" />
        </span>
      </span>
      <span className="min-w-0">{children}{hint && <span className="block text-[13px] text-mute">{hint}</span>}</span>
    </label>
  );
}

export function Switch({ checked, onChange, children, hint, disabled, id }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; hint?: ReactNode; disabled?: boolean; id?: string }) {
  return (
    <div className="flex items-start gap-3 text-sm">
      <button id={id} type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}
        className={cn("relative mt-px h-6 w-10 shrink-0 rounded-full transition-colors disabled:opacity-50", checked ? "bg-green" : "bg-ink-mute")}>
        <i className={cn("absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform", checked && "translate-x-4")} />
      </button>
      <span className="min-w-0 cursor-pointer" onClick={() => !disabled && onChange(!checked)}>{children}{hint && <span className="block text-[13px] text-mute">{hint}</span>}</span>
    </div>
  );
}

export function RadioCards<T extends string>({ value, onChange, options, label, cols = 2 }: { value: T; onChange: (v: T) => void; options: { id: T; label: ReactNode; desc?: ReactNode; icon?: ReactNode }[]; label: string; cols?: 2 | 3 }) {
  const go = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0; if (!d) return;
    e.preventDefault(); const n = options[(i + d + options.length) % options.length]; onChange(n.id);
    (e.currentTarget.parentElement?.children[(i + d + options.length) % options.length] as HTMLElement | undefined)?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} className={cn("grid gap-2", cols === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
      {options.map((o, i) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} tabIndex={value === o.id ? 0 : -1} onClick={() => onChange(o.id)} onKeyDown={(e) => go(e, i)}
          className={cn("flex items-start gap-3 rounded-xl p-3.5 text-left ring-1 ring-inset transition-colors", value === o.id ? "bg-cyan-soft ring-2 ring-cyan" : "bg-sheet ring-line hover:bg-plate")}>
          {o.icon && <span className="mt-0.5 text-cyan">{o.icon}</span>}
          <span className="min-w-0 flex-1"><b className="block text-sm">{o.label}</b>{o.desc && <span className="mt-0.5 block text-[13px] text-mute">{o.desc}</span>}</span>
          <span aria-hidden className={cn("mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full ring-1 ring-inset", value === o.id ? "bg-cyan ring-cyan" : "ring-ink-mute")}>{value === o.id && <i className="size-1.5 rounded-full bg-white" />}</span>
        </button>
      ))}
    </div>
  );
}

export function Stepper({ id, value, onChange, min = 0, max = 999, step = 1, unit, label, className }: { id?: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; unit?: string; label: string; className?: string }) {
  const set = (n: number) => onChange(Math.min(max, Math.max(min, Math.round(n * 100) / 100)));
  const b = "grid size-8 place-items-center rounded-md text-mute hover:bg-ink/8 hover:text-ink disabled:opacity-35";
  return (
    <div role="group" aria-label={label} className={cn(field, "flex h-10 items-center justify-between !px-1", className)}>
      <button type="button" aria-label={`Decrease ${label}`} className={b} disabled={value <= min} onClick={() => set(value - step)}><Minus size={15} /></button>
      <span className="flex items-baseline gap-1 text-sm font-semibold">
        <input id={id} inputMode="decimal" aria-label={label} value={value} onChange={(e) => { const n = parseFloat(e.target.value); set(Number.isFinite(n) ? n : min); }}
          onKeyDown={(e) => { if (e.key === "ArrowUp") { e.preventDefault(); set(value + step); } if (e.key === "ArrowDown") { e.preventDefault(); set(value - step); } }}
          className="tnum w-12 bg-transparent text-center outline-none" />{unit && <span className="font-normal text-mute">{unit}</span>}
      </span>
      <button type="button" aria-label={`Increase ${label}`} className={b} disabled={value >= max} onClick={() => set(value + step)}><Plus size={15} /></button>
    </div>
  );
}

// ───────── multi-select (tags in the field, checklist in the popover) ─────────
export function MultiSelect({ id, value, onChange, options, placeholder = "Choose", disabled, className, create, ...aria }: {
  id?: string; value: string[]; onChange: (v: string[]) => void; options: Opt[]; placeholder?: string; disabled?: boolean; className?: string; create?: Create; "aria-label"?: string;
}) {
  const uid = useId(); const { pos, open, trigger, panel, close, toggle } = usePopover(230, 340);
  const [q, setQ] = useState(""); const [act, setAct] = useState(0);
  const list = q ? options.filter((o) => textOf(o).includes(q.toLowerCase())) : options;
  const typed = q.trim(); const canCreate = !!create && (!create.needsText || (!!typed && !options.some((o) => textOf(o) === typed.toLowerCase())));
  const rows = list.length + (canCreate ? 1 : 0); const doCreate = () => { if (!create) return; close(); create.onCreate(typed); };
  const flip = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : options.map((o) => o.value).filter((x) => x === v || value.includes(x)));
  useEffect(() => { if (open) panel.current?.querySelector("input")?.focus(); }, [open, panel]);
  useEffect(() => { document.getElementById(`${uid}-${act}`)?.scrollIntoView({ block: "nearest" }); }, [act, uid]);
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setAct((a) => Math.min(Math.max(0, rows - 1), a + 1)); } else if (e.key === "ArrowUp") { e.preventDefault(); setAct((a) => Math.max(0, a - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); if (act < list.length) flip(list[act].value); else if (canCreate) doCreate(); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } else if (e.key === "Tab") close(false);
  };
  const chosen = options.filter((o) => value.includes(o.value));
  return (
    <>
      <button ref={trigger} id={id} type="button" disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-label={aria["aria-label"]} onClick={() => { toggle(); setQ(""); setAct(0); }}
        className={triggerCls(open, cn("h-auto min-h-10 py-1.5 disabled:opacity-50", className))}>
        <span className="flex min-w-0 flex-1 flex-wrap gap-1.5">
          {chosen.length === 0 && <span className="py-0.5 text-mute/70">{placeholder}</span>}
          {chosen.map((o) => <span key={o.value} className="inline-flex items-center rounded-md bg-cyan-soft px-2 py-0.5 text-[13px] font-semibold text-[#065f80]">{o.label}</span>)}
        </span>
        <ChevronDown size={16} className={cn("shrink-0 text-mute transition-transform", open && "rotate-180")} />
      </button>
      {pos && (
        <div ref={panel} onKeyDown={key} style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom }} className={panelCls}>
          <div className="flex items-center gap-2 border-b border-line-2 px-3"><Search size={15} className="text-mute" />
            <input value={q} onChange={(e) => { setQ(e.target.value); setAct(0); }} placeholder="Search" aria-label="Search options" className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-mute/70" /></div>
          <ul role="listbox" aria-multiselectable aria-label={aria["aria-label"]} className="scroll-thin overflow-auto p-1" style={{ maxHeight: pos.maxH - 41 }}>
            {list.length === 0 && q && <li className="px-3 py-3 text-sm text-mute">Nothing matches “{q}”.</li>}
            {list.map((o, i) => { const on = value.includes(o.value); return (
              <li key={o.value} id={`${uid}-${i}`} role="option" aria-selected={on} onMouseEnter={() => setAct(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => flip(o.value)}
                className={cn("flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm", i === act && "bg-plate")}>
                <span aria-hidden className={cn("grid size-[18px] shrink-0 place-items-center rounded-[5px] ring-1 ring-inset", on ? "bg-cyan ring-cyan" : "ring-ink-mute")}>{on && <Check size={13} strokeWidth={3.5} className="text-white" />}</span>
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
              </li>); })}
            {canCreate && create && (
              <li id={`${uid}-${list.length}`} role="option" aria-selected={false} onMouseEnter={() => setAct(list.length)} onMouseDown={(e) => e.preventDefault()} onClick={doCreate}
                className={cn("flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold text-cyan", list.length > 0 && "mt-1 rounded-t-none border-t border-line-2", act === list.length && "bg-cyan-soft")}>
                <Plus size={15} className="shrink-0" />{typed ? <span className="min-w-0 truncate">Add “{typed}” as a new {create.label}</span> : <span>Add a new {create.label}</span>}
              </li>
            )}
          </ul>
          <div className="flex items-center justify-between border-t border-line-2 px-3 py-2 text-xs text-mute"><span>{value.length} chosen</span><button type="button" onClick={() => close()} className="font-semibold text-cyan hover:underline">Done</button></div>
        </div>
      )}
    </>
  );
}

// ───────── chip toggles (pick several from a short list) ─────────
export function ChipToggles({ value, onChange, options, label }: { value: string[]; onChange: (v: string[]) => void; options: readonly string[]; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => { const on = value.includes(o); return (
        <button key={o} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}
          className={cn("inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold ring-1 ring-inset transition-colors", on ? "bg-magenta-soft text-[#9c1558] ring-magenta/60" : "bg-sheet text-ink-3 ring-line hover:bg-plate")}>
          {on && <Check size={14} strokeWidth={3} />}{o}
        </button>); })}
    </div>
  );
}
