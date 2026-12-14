const TZ = "Asia/Kolkata";
const dt = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
const dd = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" });
const dShort = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, day: "numeric", month: "short" });

export const fmtDateTime = (iso: string) => dt.format(new Date(iso)) + " IST";
export const fmtDate = (iso: string) => dd.format(new Date(iso));
export const fmtDay = (iso: string) => dShort.format(new Date(iso));

export function ago(iso: string, now = Date.now()) {
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return `${d}d ago`;
}
export function dur(ms: number) {
  const h = ms / 3600000;
  if (h < 1) return `${Math.max(1, Math.round(ms / 60000))} min`;
  if (h < 48) return `${h.toFixed(h < 10 ? 1 : 0)} h`;
  return `${(h / 24).toFixed(1)} d`;
}
export function dueIn(iso: string, now = Date.now()) {
  const d = Math.ceil((new Date(iso).getTime() - now) / 86400000);
  if (d < 0) return { text: `${-d}d overdue`, tone: "late" as const };
  if (d === 0) return { text: "Due today", tone: "soon" as const };
  if (d <= 2) return { text: `Due in ${d}d`, tone: "soon" as const };
  return { text: `Due ${fmtDay(iso)}`, tone: "ok" as const };
}
export const bytes = (n: number) =>
  n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`;
export const short = (h: string, n = 8) => `${h.slice(0, n)}…${h.slice(-4)}`;
export const initials = (name: string) => name.split(" ").map((s) => s[0]).slice(0, 2).join("");
export const cn = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");

export function downloadText(name: string, text: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  a.download = name; a.click(); URL.revokeObjectURL(a.href);
}

/** Copy with a fallback for browsers or iframes that block the async clipboard API. Returns whether it worked. */
export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall through to the legacy path */ }
  try {
    const t = document.createElement("textarea");
    t.value = text; t.setAttribute("readonly", ""); t.style.cssText = "position:fixed;opacity:0;top:0;left:0";
    document.body.appendChild(t); t.select();
    const ok = document.execCommand("copy"); t.remove(); return ok;
  } catch { return false; }
}
